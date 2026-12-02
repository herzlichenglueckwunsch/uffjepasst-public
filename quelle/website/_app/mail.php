<?php
declare(strict_types=1);
/*
 * E-Mail an das Team (nur Hinweise, nie Inhalte von Meldungen).
 *
 * Ist unter notify.smtp ein Server eingetragen (bei Hostinger: smtp.hostinger.com,
 * Port 465, SSL, Benutzer = Postfach-Adresse), geht die Mail über SMTP – das
 * landet deutlich seltener im Spam als PHP mail(). Ohne SMTP: mail().
 */

function ml_absender(array $c): string
{
    $host = (string) parse_url(base_url(), PHP_URL_HOST) ?: 'localhost';
    foreach ([$c['from'] ?? '', $c['user'] ?? ''] as $kandidat) {
        if (filter_var($kandidat, FILTER_VALIDATE_EMAIL)) return $kandidat;
    }
    return 'noreply@' . $host;
}

/** @param string[] $an */
function ml_send(array $an, string $betreff, string $text): array
{
    $an = array_values(array_filter(array_map('trim', $an), fn($a) => filter_var($a, FILTER_VALIDATE_EMAIL)));
    if (!$an) return ['ok' => false, 'error' => 'Keine gültige Empfänger-Adresse.'];
    $c = (array) (setting('notify')['smtp'] ?? []);
    $von = ml_absender($c);
    if (trim((string) ($c['host'] ?? '')) === '') {
        if (getenv('SIS_TEST_DB')) return ['ok' => true, 'weg' => 'mail (Test, nicht gesendet)'];
        $ok = @mail(implode(',', $an), '=?UTF-8?B?' . base64_encode($betreff) . '?=', $text,
            "From: $von\r\nContent-Type: text/plain; charset=utf-8\r\nAuto-Submitted: auto-generated");
        return ['ok' => $ok, 'weg' => 'mail', 'error' => $ok ? null : 'mail() hat abgelehnt'];
    }
    return ml_smtp($c, $von, $an, $betreff, $text);
}

function ml_smtp(array $c, string $von, array $an, string $betreff, string $text): array
{
    $secure = in_array($c['secure'] ?? 'ssl', ['ssl', 'starttls', 'none'], true) ? $c['secure'] : 'ssl';
    $port = (int) ($c['port'] ?? 0) ?: ($secure === 'ssl' ? 465 : 587);
    $host = (string) parse_url(base_url(), PHP_URL_HOST) ?: 'localhost';
    $ctx = stream_context_create(['ssl' => ['verify_peer' => true, 'verify_peer_name' => true]]);
    $fp = @stream_socket_client(($secure === 'ssl' ? 'ssl://' : 'tcp://') . $c['host'] . ':' . $port, $errno, $errstr, 10, STREAM_CLIENT_CONNECT, $ctx);
    if (!$fp) return ['ok' => false, 'error' => 'Keine Verbindung zum Mailserver: ' . $errstr];
    stream_set_timeout($fp, 15);
    $lies = function () use ($fp): string {
        $out = '';
        while (($z = fgets($fp, 1024)) !== false) {
            $out .= $z;
            if (strlen($z) < 4 || $z[3] === ' ') break;   // letzte Zeile einer Mehrzeilen-Antwort
        }
        return $out;
    };
    $sag = function (string $befehl, array $erwartet) use ($fp, $lies): string {
        if ($befehl !== '') fwrite($fp, $befehl . "\r\n");
        $antwort = $lies();
        if (!in_array((int) substr($antwort, 0, 3), $erwartet, true)) throw new RuntimeException(trim($antwort) ?: 'Server antwortet nicht');
        return $antwort;
    };
    try {
        $sag('', [220]);
        $sag('EHLO ' . $host, [250]);
        if ($secure === 'starttls') {
            $sag('STARTTLS', [220]);
            if (!stream_socket_enable_crypto($fp, true, STREAM_CRYPTO_METHOD_TLS_CLIENT)) throw new RuntimeException('Verschlüsselung (STARTTLS) fehlgeschlagen');
            $sag('EHLO ' . $host, [250]);
        }
        if (trim((string) ($c['user'] ?? '')) !== '') {
            $sag('AUTH LOGIN', [334]);
            $sag(base64_encode((string) $c['user']), [334]);
            $sag(base64_encode(setting_secret('notify.smtp.pass')), [235]);
        }
        $sag('MAIL FROM:<' . $von . '>', [250]);
        foreach ($an as $x) $sag('RCPT TO:<' . $x . '>', [250, 251]);
        $sag('DATA', [354]);
        $kopf = 'From: ' . $von . "\r\n"
            . 'To: ' . implode(', ', $an) . "\r\n"
            . 'Subject: =?UTF-8?B?' . base64_encode($betreff) . "?=\r\n"
            . 'Date: ' . date('r') . "\r\n"
            . 'Message-ID: <' . bin2hex(random_bytes(10)) . '@' . $host . ">\r\n"
            . "MIME-Version: 1.0\r\nContent-Type: text/plain; charset=utf-8\r\nContent-Transfer-Encoding: 8bit\r\nAuto-Submitted: auto-generated\r\n\r\n";
        // Zeilenenden normalisieren, Zeilen mit Punkt am Anfang verdoppeln (SMTP-Regel)
        $inhalt = preg_replace('/^\./m', '..', str_replace(["\r\n", "\n"], ["\n", "\r\n"], $text));
        $sag($kopf . $inhalt . "\r\n.", [250]);
        try { $sag('QUIT', [221]); } catch (Throwable $e) { /* manche Server legen einfach auf */ }
        fclose($fp);
        return ['ok' => true, 'weg' => 'smtp'];
    } catch (Throwable $e) {
        @fclose($fp);
        return ['ok' => false, 'error' => mb_substr($e->getMessage(), 0, 200)];
    }
}
