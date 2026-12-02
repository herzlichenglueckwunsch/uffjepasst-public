<?php
declare(strict_types=1);
/*
 * Notfall-Alarm pro Event – zwei unabhängige Kanäle, beide werden immer versucht:
 *   SMS   an alle Team-Mitglieder des Events, die gerade im Dienst sind
 *   Push  an deren Konten (installierte Team-App), sonst an alle Konten mit
 *         Zugriff auf das Event – ein Alarm soll nie ins Leere laufen.
 *
 * "Im Dienst":  duty = 'on'   -> ja
 *               duty = 'off'  -> nein
 *               duty = 'plan' -> wenn eine eingetragene Schicht gerade läuft
 * Ist niemand im Dienst und alarm.fallback_all an: alle außer 'off'.
 *
 * Eskalation: Quittiert niemand einen Notruf innerhalb von alarm.eskalation_min
 * Minuten (Status ändern, antworten oder "Ich kümmere mich"), geht ein zweiter
 * Alarm an das ganze Team des Events und alle Leitungs-Zugänge. Ohne Cron:
 * geprüft wird bei jedem Aufruf der Website (Team-App, Manager und die wartende
 * meldende Person fragen regelmäßig nach).
 */

const AL_AAD_PHONE = 'members.phone';

function al_on_duty(array $m, ?int $jetzt = null): bool
{
    $jetzt ??= time();
    if ($m['duty'] === 'on') return true;
    if ($m['duty'] === 'off') return false;
    foreach (json_decode((string) $m['shifts'], true) ?: [] as $s) {
        $von = strtotime((string) ($s['from'] ?? '')); $bis = strtotime((string) ($s['to'] ?? ''));
        if ($von && $bis && $von <= $jetzt && $jetzt <= $bis) return true;
    }
    return false;
}

function al_members(int $eventId): array
{
    return db_all('SELECT * FROM members WHERE event_id = ? ORDER BY sort, name COLLATE NOCASE', [$eventId]);
}

function al_targets(int $eventId, bool $eskalation = false): array
{
    $alle = al_members($eventId);
    $ziel = array_values(array_filter($alle, fn($m) => al_on_duty($m)));
    $fallback = false;
    if ($eskalation) {
        $auchAus = (bool) (setting('alarm')['eskalation_auch_aus'] ?? false);
        $ziel = array_values(array_filter($alle, fn($m) => $auchAus || $m['duty'] !== 'off'));
    } elseif (!$ziel && (setting('alarm')['fallback_all'] ?? true)) {
        $ziel = array_values(array_filter($alle, fn($m) => $m['duty'] !== 'off'));
        $fallback = true;
    }
    $personen = array_map(fn($m) => [
        'name' => $m['name'],
        'phone' => $m['phone_enc'] ? dec($m['phone_enc'], AL_AAD_PHONE) : null,
        'account_id' => $m['account_id'] ? (int) $m['account_id'] : null,
    ], $ziel);
    $konten = array_values(array_unique(array_filter(array_map(fn($p) => $p['account_id'], $personen))));
    return ['personen' => $personen, 'konten' => $konten, 'fallback' => $fallback];
}

/** Alle Konten, die dieses Event sehen dürfen (für Push, wenn niemand verknüpft ist). */
function al_event_accounts(int $eventId): array
{
    $ids = db_all("SELECT id FROM accounts WHERE active = 1 AND role IN ('owner','admin')");
    $crew = db_all('SELECT a.id FROM accounts a JOIN event_access x ON x.account_id = a.id WHERE a.active = 1 AND x.event_id = ?', [$eventId]);
    return array_values(array_unique(array_map(fn($r) => (int) $r['id'], array_merge($ids, $crew))));
}

/**
 * @param array $event  Zeile aus events
 */
function al_fire(array $event, string $ref, int $reportId, string $ort = '', string $auszug = '', bool $test = false, bool $eskalation = false): array
{
    $t = al_targets((int) $event['id'], $eskalation);
    $smsCfg = setting('sms');
    $kopf = ($test ? '[TEST] ' : '') . ($eskalation ? 'NIEMAND HAT REAGIERT – ' : '') . ($smsCfg['text'] ?: 'AWARENESS-ALARM');
    $teile = [$kopf, $event['name']];
    if ($ort) $teile[] = 'Ort: ' . $ort;
    if ($auszug) $teile[] = mb_substr($auszug, 0, 90);
    $teile[] = 'Ref ' . $ref;
    $teile[] = base_url() . '/team/';
    $smsText = mb_substr(implode(' | ', $teile), 0, 320);

    $pushZiel = $eskalation ? array_values(array_unique(array_merge($t['konten'], al_event_accounts((int) $event['id'])))) : ($t['konten'] ?: al_event_accounts((int) $event['id']));
    $push = wp_send($pushZiel, [
        'title' => ($test ? 'TEST-ALARM' : ($eskalation ? 'NOTFALL – NOCH OFFEN' : 'NOTFALL')) . ' · ' . $event['name'] . ($ort ? ' · ' . $ort : ''),
        'body' => $auszug ? mb_substr($auszug, 0, 160) : 'Jemand braucht sofort Hilfe. Ref ' . $ref,
        'url' => '/team/e/' . $event['slug'] . ($reportId ? '#m-' . $reportId : ''),
        'tag' => 'notfall-' . $reportId,
        'urgency' => 'high',
        'emergency' => true,
    ]);
    $sms = sms_send_many($t['personen'], $smsText);

    if (!$test) al_mail_team($event, 'NOTFALL bei ' . $event['name'], "Über den Notfall-Knopf wurde Hilfe angefordert.\nRef: $ref" . ($ort ? "\nOrt: $ort" : '') . "\n\n" . base_url() . '/team/');

    $sum = ['personen' => count($t['personen']), 'fallback' => $t['fallback'], 'sms' => $sms, 'push' => $push];
    unset($sum['sms']['errors']);
    audit('system', $test ? 'alarm.test' : ($eskalation ? 'alarm.eskalation' : 'alarm.fired'), 'event:' . $event['id'], ['ref' => $ref] + $sum);
    return $sum;
}

/** Unquittierte Notrufe nach Ablauf der Frist eskalieren (höchstens einmal je Notruf). */
function al_eskalation_tick(): int
{
    $min = (int) (setting('alarm')['eskalation_min'] ?? 3);
    if ($min <= 0) return 0;
    $grenze = gmdate('Y-m-d\TH:i:s\Z', time() - $min * 60);
    $offen = db_all("SELECT * FROM reports WHERE kind = 'emergency' AND ack_at IS NULL AND eskaliert_at IS NULL AND status != 'done' AND created_at <= ? ORDER BY id LIMIT 5", [$grenze]);
    $n = 0;
    foreach ($offen as $r) {
        // Erst markieren, dann senden: parallele Aufrufe eskalieren nicht doppelt
        if (db_run('UPDATE reports SET eskaliert_at = ? WHERE id = ? AND eskaliert_at IS NULL', [now_iso(), $r['id']]) !== 1) continue;
        $ev = ev_by_id((int) $r['event_id']);
        if (!$ev) continue;
        ignore_user_abort(true);
        al_fire($ev, $r['ref'], (int) $r['id'], (string) ($r['location'] ?? ''), '', false, true);
        $n++;
    }
    return $n;
}

/** Optionale Mail ans Team (nur Hinweis, nie Inhalte der Meldung). */
function al_mail_team(array $event, string $betreff, string $text): void
{
    $n = setting('notify');
    $an = preg_split('/[,;\s]+/', (string) ($n['emails'] ?? '')) ?: [];
    if (!array_filter($an)) return;
    $r = ml_send($an, $betreff, $text);
    if (!$r['ok']) error_log('[mail] ' . ($r['error'] ?? ''));
}
