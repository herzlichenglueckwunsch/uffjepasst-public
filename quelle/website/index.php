<?php
declare(strict_types=1);
// Einziger Einstiegspunkt. Alles, was keine echte Datei ist, landet hier (.htaccess).

require __DIR__ . '/_app/bootstrap.php';

$pfad = '/' . trim((string) parse_url((string) ($_SERVER['REQUEST_URI'] ?? '/'), PHP_URL_PATH), '/');
$pfad = rawurldecode($pfad);

if ($pfad === '/healthz') {
    // Mit ?tick=1 auch Wartung und Notruf-Eskalation anstoßen – für einen Cron-Job im hPanel
    if (isset($_GET['tick']) && sis_installed()) {
        try { mt_tick(); al_eskalation_tick(); } catch (Throwable $e) { error_log('[tick] ' . $e->getMessage()); }
    }
    header('Content-Type: text/plain');
    echo 'ok';
    exit;
}

if (!sis_installed()) {
    http_response_code(503);
    header('Content-Type: text/html; charset=utf-8');
    send_security_headers();
    echo '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Wird eingerichtet</title>'
        . '<link rel="stylesheet" href="/assets/css/site.css"><main id="inhalt"><section class="blk blk-text"><div class="blk-inner">'
        . '<h1>Diese Seite wird gerade eingerichtet.</h1><p>Bitte später noch einmal versuchen.</p></div></section></main>';
    exit;
}

try {
    mt_tick();
    // Unquittierte Notrufe eskalieren – darf die eigentliche Anfrage nie stören
    try { al_eskalation_tick(); } catch (Throwable $e) { error_log('[eskalation] ' . $e->getMessage()); }

    // Event auf eigener Subdomain? (z. B. sommerfest.safespaceforall.de, wenn die
    // Subdomain im Hosting auf denselben Ordner zeigt)
    $host = preg_replace('/:\d+$/', '', strtolower((string) ($_SERVER['HTTP_HOST'] ?? ''))) ?? '';
    $basisHost = strtolower((string) parse_url(base_url(), PHP_URL_HOST));
    if ($basisHost && $host !== $basisHost && str_ends_with($host, '.' . $basisHost) && $pfad === '/') {
        $sub = substr($host, 0, -strlen('.' . $basisHost));
        if ($sub !== 'www' && valid_slug($sub) && ev_by_slug($sub)) $pfad = '/e/' . $sub;
    }

    if (str_starts_with($pfad, '/api/m/') || $pfad === '/api/m') { require SIS_APP . '/routes_manager.php'; exit; }
    if ($pfad === '/team' || str_starts_with($pfad, '/team/')) { require SIS_APP . '/routes_team.php'; exit; }
    require SIS_APP . '/routes_public.php';
} catch (InvalidArgumentException $e) {
    json_fail('invalid', $e->getMessage(), 400);
} catch (Throwable $e) {
    error_log('[fehler] ' . $e->getMessage() . ' @ ' . $e->getFile() . ':' . $e->getLine());
    if (str_starts_with($pfad, '/api/') || str_starts_with($pfad, '/team/api/')) json_fail('server', 'Unerwarteter Fehler.', 500);
    http_response_code(500);
    echo 'Unerwarteter Fehler.';
}
