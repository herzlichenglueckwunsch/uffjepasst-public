<?php
declare(strict_types=1);
/*
 * Statistik ohne Cookies, ohne IP-Speicherung, ohne Fremddienst.
 *
 * Es werden nur Tageszähler geführt (Aufrufe, Geräteklasse, Herkunftsseite).
 * Für "Besucher pro Tag" auf den Infoseiten entsteht pro Aufruf ein Hash aus
 * Tagessalz + IP + Browserkennung; das Salz wird täglich neu gewürfelt, die
 * Hashes des Vortags werden gelöscht. Auf den Meldeseiten der Events gibt es
 * KEINE Besucher-Hashes – dort nur reine Zähler (Aufrufe, QR-Scans,
 * Meldungen). Wer meldet, soll auch statistisch nicht wiedererkennbar sein.
 */

function st_enabled(): bool
{
    return (bool) (setting('analytics')['enabled'] ?? true);
}

function st_count(string $scope, string $key, string $metric, int $n = 1): void
{
    if (!st_enabled()) return;
    try {
        db_run('INSERT INTO stats (day, scope, k, metric, n) VALUES (?, ?, ?, ?, ?) ON CONFLICT(day, scope, k, metric) DO UPDATE SET n = n + excluded.n',
            [gmdate('Y-m-d'), $scope, $key, $metric, $n]);
    } catch (Throwable $e) {
        error_log('[stats] ' . $e->getMessage());
    }
}

function st_day_salt(): string
{
    $tag = gmdate('Y-m-d');
    $s = setting_raw('_st_salt');
    if (!$s || ($s['d'] ?? '') !== $tag) {
        $s = ['d' => $tag, 's' => bin2hex(random_bytes(32))];
        setting_raw_save('_st_salt', $s);
        db_run('DELETE FROM stats_unique WHERE day < ?', [$tag]);
    }
    return $s['s'];
}

/** Seitenaufruf auf einer öffentlichen Infoseite (Startseite, /info, Rechtliches …). */
function st_page_view(string $slug): void
{
    if (!st_enabled() || req_method() !== 'GET') return;
    $dev = ua_class();
    if ($dev === 'bot') return;
    st_count('page', $slug, 'view');
    st_count('page', $slug, 'dev:' . $dev);
    $ref = (string) ($_SERVER['HTTP_REFERER'] ?? '');
    $host = $ref ? (string) parse_url($ref, PHP_URL_HOST) : '';
    $eigen = (string) parse_url(base_url(), PHP_URL_HOST);
    if ($host && $host !== $eigen) st_count('page', $slug, 'ref:' . mb_substr(preg_replace('/^www\./', '', $host), 0, 80));
    // Besucher pro Tag: flüchtiger Hash, morgen gelöscht
    $h = hash_hmac('sha256', client_ip() . '|' . ($_SERVER['HTTP_USER_AGENT'] ?? ''), st_day_salt());
    $st = db()->prepare('INSERT OR IGNORE INTO stats_unique (day, scope, k, h) VALUES (?, ?, ?, ?)');
    $st->execute([gmdate('Y-m-d'), 'page', $slug, substr($h, 0, 32)]);
    if ($st->rowCount() === 1) st_count('page', $slug, 'visitor');
}

/** Aufruf einer Event-Meldeseite: nur Zähler, kein Besucher-Hash. */
function st_event_view(int $eventId, bool $qr): void
{
    if (!st_enabled() || req_method() !== 'GET' || ua_class() === 'bot') return;
    st_count('event', (string) $eventId, 'view');
    if ($qr) st_count('event', (string) $eventId, 'qr');
}

function st_query(string $von, string $bis): array
{
    $rows = db_all('SELECT day, scope, k, metric, n FROM stats WHERE day >= ? AND day <= ? ORDER BY day', [$von, $bis]);
    return $rows;
}
