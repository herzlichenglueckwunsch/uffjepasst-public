<?php
declare(strict_types=1);
/*
 * SMS-Versand. Anbieter frei wählbar (im Manager unter Team & Alarm):
 *
 *   twilio  – Twilio REST-API
 *   http    – beliebiger SMS-Dienst mit einfacher HTTP-Schnittstelle
 *             (Vorlagen im Manager: seven.io, SMS Gateway für Android, …).
 *             Platzhalter in URL/Kopfzeilen/Inhalt: {to} {text} {secret}
 *
 * Kostenschutz: tägliches Limit für Sendeversuche (settings sms.daily_limit,
 * 0 = kein Limit). Push ist davon nie betroffen.
 */

function sms_cfg(): array
{
    return setting('sms');
}

function sms_enabled(): bool
{
    $c = sms_cfg();
    if ($c['provider'] === 'twilio') return $c['twilio']['sid'] && $c['twilio']['token'] && ($c['twilio']['from'] || $c['twilio']['msid']);
    if ($c['provider'] === 'http') return (bool) $c['http']['url'];
    return false;
}

function sms_http(string $method, string $url, array $headers, ?string $body, int $timeout = 12): array
{
    $ch = curl_init($url);
    curl_setopt_array($ch, [
        CURLOPT_CUSTOMREQUEST => $method,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => $timeout,
        CURLOPT_HTTPHEADER => $headers,
    ]);
    if ($body !== null && $method !== 'GET') curl_setopt($ch, CURLOPT_POSTFIELDS, $body);
    $out = curl_exec($ch);
    $code = (int) curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
    $err = curl_error($ch);
    curl_close($ch);
    return ['code' => $code, 'body' => is_string($out) ? $out : '', 'error' => $err];
}

function sms_twilio_base(): string
{
    // Nur in Tests per Konfigurationsdatei umbiegbar, nie über die Schnittstelle.
    return rtrim((string) cfg('twilio_api_base', 'https://api.twilio.com'), '/');
}

function sms_send_one(string $to, string $text): array
{
    $c = sms_cfg();
    if ($c['provider'] === 'twilio') {
        $t = $c['twilio'];
        $p = ['To' => $to, 'Body' => $text];
        if ($t['msid']) $p['MessagingServiceSid'] = $t['msid']; else $p['From'] = $t['from'];
        $r = sms_http('POST', sms_twilio_base() . '/2010-04-01/Accounts/' . rawurlencode($t['sid']) . '/Messages.json', [
            'Authorization: Basic ' . base64_encode($t['sid'] . ':' . setting_secret('sms.twilio.token')),
            'Content-Type: application/x-www-form-urlencoded',
        ], http_build_query($p));
        if ($r['code'] >= 200 && $r['code'] < 300) return ['ok' => true];
        $j = json_decode($r['body'], true);
        return ['ok' => false, 'error' => $r['error'] ?: (($j['message'] ?? '') ?: 'HTTP ' . $r['code'])];
    }
    if ($c['provider'] === 'http') {
        $h = $c['http'];
        $secret = setting_secret('sms.http.secret');
        $json = ($h['content_type'] ?? 'json') === 'json';
        // Platzhalter je nach Ort passend maskieren: in JSON als String-Inhalt,
        // in Formular und URL url-kodiert, in Kopfzeilen roh.
        $ersetze = fn(string $s, callable $mask): string =>
            strtr($s, ['{to}' => $mask($to), '{text}' => $mask($text), '{secret}' => $mask($secret)]);
        $jsonMask = fn($v) => substr((string) json_encode((string) $v, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES), 1, -1);
        $roh = fn($v) => (string) $v;
        $url = $ersetze((string) $h['url'], 'rawurlencode');
        $kopf = ['Content-Type: ' . ($json ? 'application/json' : 'application/x-www-form-urlencoded')];
        foreach (preg_split('/\r?\n/', (string) $h['headers']) as $zeile) {
            if (trim($zeile) !== '' && str_contains($zeile, ':')) $kopf[] = $ersetze(trim($zeile), $roh);
        }
        $body = $h['body'] !== '' ? $ersetze((string) $h['body'], $json ? $jsonMask : 'rawurlencode') : null;
        $r = sms_http(strtoupper($h['method'] ?: 'POST'), $url, $kopf, $body);
        if ($r['code'] >= 200 && $r['code'] < 300) return ['ok' => true];
        return ['ok' => false, 'error' => $r['error'] ?: 'HTTP ' . $r['code'] . ' ' . mb_substr($r['body'], 0, 160)];
    }
    return ['ok' => false, 'error' => 'SMS nicht eingerichtet'];
}

/* ---------------------------------------------------------- Tagesbudget */
function sms_budget(): array
{
    $limit = (int) (sms_cfg()['daily_limit'] ?? 0);
    $tag = gmdate('Y-m-d');
    $st = setting_raw('_sms_usage');
    $used = ($st && ($st['d'] ?? '') === $tag) ? (int) $st['n'] : 0;
    return ['limit' => $limit, 'used' => $used, 'remaining' => $limit > 0 ? max(0, $limit - $used) : null, 'unlimited' => $limit <= 0];
}

function sms_reserve(int $want): int
{
    $b = sms_budget();
    $erlaubt = $b['unlimited'] ? $want : min($want, (int) $b['remaining']);
    if ($erlaubt > 0) setting_raw_save('_sms_usage', ['d' => gmdate('Y-m-d'), 'n' => $b['used'] + $erlaubt]);
    return $erlaubt;
}

/**
 * Schickt an eine Liste von [name, phone]. Personen ohne Nummer verbrauchen
 * kein Budget. Rückgabe: sent, failed, noPhone, budgetSkipped.
 */
function sms_send_many(array $personen, string $text): array
{
    $mitNr = array_values(array_filter($personen, fn($p) => !empty($p['phone'])));
    $ohne = count($personen) - count($mitNr);
    if (!sms_enabled()) return ['sent' => 0, 'failed' => 0, 'noPhone' => $ohne, 'budgetSkipped' => 0, 'configured' => false];
    $erlaubt = sms_reserve(count($mitNr));
    $ziel = array_slice($mitNr, 0, $erlaubt);
    $sent = 0; $failed = 0; $fehler = [];
    foreach ($ziel as $p) {
        $r = sms_send_one($p['phone'], $text);
        if ($r['ok']) $sent++; else { $failed++; $fehler[] = $p['name'] . ': ' . $r['error']; }
    }
    if ($fehler) error_log('[sms] ' . implode(' | ', $fehler));
    $skip = count($mitNr) - count($ziel);
    if ($skip > 0) audit('system', 'sms.budget_exhausted', null, ['skipped' => $skip, 'limit' => sms_budget()['limit']]);
    return ['sent' => $sent, 'failed' => $failed, 'noPhone' => $ohne, 'budgetSkipped' => $skip, 'configured' => true, 'errors' => $fehler];
}

/** Zugangsdaten prüfen, ohne etwas zu verschicken (nur Twilio kann das). */
function sms_verify(): array
{
    $c = sms_cfg();
    if ($c['provider'] === 'twilio') {
        $t = $c['twilio'];
        if (!sms_enabled()) return ['ok' => false, 'error' => 'Twilio-Angaben unvollständig'];
        $r = sms_http('GET', sms_twilio_base() . '/2010-04-01/Accounts/' . rawurlencode($t['sid']) . '.json', [
            'Authorization: Basic ' . base64_encode($t['sid'] . ':' . setting_secret('sms.twilio.token')),
        ], null);
        if ($r['code'] === 401) return ['ok' => false, 'error' => 'Zugangsdaten abgelehnt (SID oder Auth-Token falsch)'];
        if ($r['code'] < 200 || $r['code'] >= 300) return ['ok' => false, 'error' => $r['error'] ?: 'HTTP ' . $r['code']];
        $j = json_decode($r['body'], true) ?: [];
        return ['ok' => true, 'account' => $j['friendly_name'] ?? $t['sid'], 'status' => $j['status'] ?? '',
            'hinweis' => (($j['type'] ?? '') === 'Trial') ? 'Trial-Konto: SMS gehen NUR an in Twilio bestätigte Nummern.' : null];
    }
    if ($c['provider'] === 'http') return ['ok' => true, 'hinweis' => 'Dieser Anbieter lässt sich nur mit einer echten Test-SMS prüfen.'];
    return ['ok' => false, 'error' => 'Kein SMS-Anbieter gewählt'];
}
