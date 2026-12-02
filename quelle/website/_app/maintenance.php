<?php
declare(strict_types=1);
/*
 * Aufräumen ohne Cronjob: läuft höchstens einmal pro Stunde, angestoßen von
 * einem ganz normalen Seitenaufruf.
 *   - Meldungen älter als die Löschfrist (inkl. Fotos, Notizen, Nachrichten)
 *   - abgelaufene Sitzungen, alte Rate-Limit-Zähler
 *   - Audit-Log nach 2 Jahren, Statistik nach 3 Jahren
 */

function mt_tick(bool $erzwingen = false): ?array
{
    try {
        $letzter = setting_raw('_mt') ?? [];
        if (!$erzwingen && (time() - (int) ($letzter['t'] ?? 0)) < 3600) return null;
        setting_raw_save('_mt', ['t' => time()]);
        return mt_run();
    } catch (Throwable $e) {
        error_log('[wartung] ' . $e->getMessage());
        return null;
    }
}

function mt_run(): array
{
    $tage = (int) (setting('retention')['days'] ?? 90);
    $geloescht = 0;
    if ($tage > 0) {
        $grenze = gmdate('Y-m-d\TH:i:s\Z', time() - $tage * 86400);
        foreach (db_all('SELECT id FROM reports WHERE created_at < ?', [$grenze]) as $r) { rp_delete((int) $r['id']); $geloescht++; }
        if ($geloescht) audit('system', 'retention.purge', null, ['geloescht' => $geloescht, 'tage' => $tage]);
    }
    db_run('DELETE FROM sessions WHERE expires_at < ?', [now_iso()]);
    db_run('DELETE FROM ratelimit WHERE reset_at < ?', [time()]);
    db_run('DELETE FROM audit WHERE created_at < ?', [gmdate('Y-m-d\TH:i:s\Z', time() - 730 * 86400)]);
    db_run('DELETE FROM stats WHERE day < ?', [gmdate('Y-m-d', time() - 3 * 365 * 86400)]);
    db_run('DELETE FROM stats_unique WHERE day < ?', [gmdate('Y-m-d')]);
    // Verwaiste Fotodateien (z. B. nach abgebrochenem Upload) nach einem Tag weg
    $bekannt = array_flip(array_column(db_all('SELECT file FROM photos'), 'file'));
    foreach (glob(rp_photo_dir() . '/*.bin') ?: [] as $f) {
        if (!isset($bekannt[basename($f)]) && filemtime($f) < time() - 86400) @unlink($f);
    }
    return ['geloescht' => $geloescht];
}
