<?php
declare(strict_types=1);
/*
 * Öffentliche Seiten (Startseite, /info, Impressum, Datenschutz, Kontakt, AGB,
 * eigene Seiten). Der Manager baut die Seiten aus Bausteinen zu fertigem HTML
 * und lädt es hoch; hier wird es nur noch in das Layout gesetzt. Dadurch sieht
 * die Vorschau im Manager exakt so aus wie die echte Seite.
 *
 * Platzhalter, die erst hier gefüllt werden:
 *   <!--sis:sponsoren-->  Sponsoren-Leiste (gezählt, ohne Cookies)
 *   <!--sis:spenden-->    Spenden-/Unterstützen-Knopf
 *   <!--sis:jahr-->       aktuelles Jahr
 */

function pg_get(string $slug): ?array
{
    $p = db_one('SELECT * FROM pages WHERE slug = ? AND published = 1', [$slug]);
    if ($p) return $p;
    $f = pg_fallbacks();
    return $f[$slug] ?? null;
}

/** Ersatzseiten, solange im Manager noch nichts veröffentlicht wurde. */
function pg_fallbacks(): array
{
    $name = h(setting('site')['name']);
    $t = fn(string $slug, string $title, string $html, string $kind) => ['slug' => $slug, 'title' => $title, 'html' => $html, 'css' => '', 'kind' => $kind, 'meta' => '{}'];
    $codeForm = '<form class="code-form" action="/go" method="get"><label for="code">Event-Code</label><div class="code-row"><input id="code" name="code" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="z. B. sommerfest" required><button type="submit" class="btn btn-primary">Weiter</button></div></form>';
    $hinweis = '<p class="hinweis-klein">Diese Seite wird gerade eingerichtet.</p>';
    return [
        '' => $t('', $name, '<section class="blk blk-hero"><div class="blk-inner"><h1>' . $name . '</h1><p class="lead">' . h(setting('site')['tagline']) . '</p>' . $codeForm . '<p class="hinweis-klein">Du bist auf einer Veranstaltung? Scanne den QR-Code vor Ort oder gib den Event-Code ein.</p></div></section>', 'landing'),
        'info' => $t('info', 'Info', '<section class="blk blk-text"><div class="blk-inner"><h1>' . $name . '</h1><p>Anonyme Meldungen und schnelle Hilfe für Veranstaltungen.</p>' . $hinweis . '</div></section>', 'info'),
        'impressum' => $t('impressum', 'Impressum', '<section class="blk blk-text"><div class="blk-inner"><h1>Impressum</h1>' . $hinweis . '</div></section>', 'legal'),
        'datenschutz' => $t('datenschutz', 'Datenschutz', '<section class="blk blk-text"><div class="blk-inner"><h1>Datenschutz</h1>' . $hinweis . '</div></section>', 'legal'),
        'kontakt' => $t('kontakt', 'Kontakt', '<section class="blk blk-text"><div class="blk-inner"><h1>Kontakt</h1>' . $hinweis . '</div></section>', 'legal'),
        'agb' => $t('agb', 'AGB', '<section class="blk blk-text"><div class="blk-inner"><h1>AGB</h1>' . $hinweis . '</div></section>', 'legal'),
    ];
}

function pg_icons_html(): string
{
    $i = setting('icons') ?: [];
    $d = [
        'svg' => '/assets/icons/favicon.svg', 'png32' => '/assets/icons/favicon-32.png',
        'apple' => '/assets/icons/apple-touch-icon.png',
    ];
    $i = array_merge($d, array_filter((array) $i));
    return '<link rel="icon" href="' . h($i['svg']) . '" type="image/svg+xml">'
        . '<link rel="icon" href="' . h($i['png32']) . '" sizes="32x32" type="image/png">'
        . '<link rel="apple-touch-icon" href="' . h($i['apple']) . '">';
}

function pg_theme_version(): string
{
    $d = setting('design');
    return substr(hash('sha256', ($d['css'] ?? '') . SIS_VERSION), 0, 10);
}

function pg_header(): string
{
    $l = setting('layout');
    if (!empty($l['header_html'])) return (string) $l['header_html'];
    return '<header class="site-header"><div class="site-header-inner"><a class="brand" href="/">' . h(setting('site')['name']) . '</a>'
        . '<nav class="site-nav"><a href="/info">Info</a><a href="/team/">Team</a></nav></div></header>';
}

function pg_footer(): string
{
    $l = setting('layout');
    $html = !empty($l['footer_html']) ? (string) $l['footer_html']
        : '<footer class="site-footer"><div class="site-footer-inner"><nav class="footer-nav"><a href="/impressum">Impressum</a><a href="/datenschutz">Datenschutz</a><a href="/kontakt">Kontakt</a><a href="/agb">AGB</a></nav><p class="footer-note">Keine Cookies · Kein Tracking · Wir speichern keine IP-Adressen</p></div></footer>';
    return $html;
}

function pg_sponsors_html(string $platz): string
{
    $sp = setting('sponsors');
    $heute = gmdate('Y-m-d');
    $items = array_values(array_filter((array) ($sp['items'] ?? []), function ($s) use ($platz, $heute) {
        if (empty($s['active']) || empty($s['id'])) return false;
        if (!in_array($platz, (array) ($s['placements'] ?? []), true)) return false;
        if (!empty($s['from']) && $heute < $s['from']) return false;
        if (!empty($s['to']) && $heute > $s['to']) return false;
        return true;
    }));
    if (!$items) return '';
    $out = '<aside class="sponsoren" aria-label="Unterstützt von"><p class="sponsoren-titel">' . h($sp['title'] ?? 'Unterstützt von') . '</p><div class="sponsoren-liste">';
    foreach ($items as $s) {
        st_count('sponsor', (string) $s['id'], 'view');
        $bild = !empty($s['image']) ? '<img src="' . h($s['image']) . '" alt="' . h($s['name'] ?? '') . '" loading="lazy">' : '<span>' . h($s['name'] ?? '') . '</span>';
        $out .= !empty($s['link'])
            ? '<a class="sponsor" href="/s/' . rawurlencode((string) $s['id']) . '" rel="sponsored noopener" target="_blank">' . $bild . '</a>'
            : '<span class="sponsor">' . $bild . '</span>';
    }
    return $out . '</div></aside>';
}

function pg_donate_html(): string
{
    $d = setting('sponsors')['donate'] ?? [];
    if (empty($d['url']) || !preg_match('#^https://#', (string) $d['url'])) return '';
    return '<p class="spenden"><a class="btn btn-primary" href="' . h($d['url']) . '" rel="noopener" target="_blank">' . h($d['text'] ?: 'Unterstützen') . '</a></p>';
}

function pg_fill(string $html, string $platz): string
{
    return strtr($html, [
        '<!--sis:sponsoren-->' => pg_sponsors_html($platz),
        '<!--sis:spenden-->' => pg_donate_html(),
        '<!--sis:jahr-->' => gmdate('Y'),
    ]);
}

/** Komplettes HTML-Dokument ausgeben. $opts: title, slug, body_class, css(extra), scripts, robots */
function pg_render(string $content, array $opts = []): never
{
    send_security_headers();
    header('Content-Type: text/html; charset=utf-8');
    $site = setting('site');
    $seo = setting('seo');
    $titel = trim(($opts['title'] ?? '') !== '' ? $opts['title'] . ' · ' . $site['name'] : $site['name']);
    $v = SIS_VERSION;
    $tv = pg_theme_version();
    $extraCss = '';
    foreach ((array) ($opts['css'] ?? []) as $c) $extraCss .= '<link rel="stylesheet" href="' . h($c) . '">';
    $js = '';
    foreach ((array) ($opts['scripts'] ?? []) as $s) $js .= '<script src="' . h($s) . '" defer></script>';
    $robots = $opts['robots'] ?? 'index,follow';
    $desc = $opts['description'] ?? ($seo['description'] ?: $site['tagline']);
    $platz = $opts['platz'] ?? 'landing';
    echo '<!doctype html><html lang="' . h($opts['lang'] ?? ($site['lang'] ?? 'de')) . '"><head><meta charset="utf-8">'
        . '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">'
        . '<title>' . h($titel) . '</title><meta name="description" content="' . h($desc) . '">'
        . '<meta name="robots" content="' . h($robots) . '"><meta name="referrer" content="no-referrer">'
        . '<meta name="color-scheme" content="light dark">' . pg_icons_html()
        . (!empty($seo['image']) ? '<meta property="og:image" content="' . h($seo['image']) . '">' : '')
        . '<meta property="og:title" content="' . h($titel) . '">'
        . '<link rel="stylesheet" href="/assets/css/site.css?v=' . $v . '"><link rel="stylesheet" href="/theme.css?v=' . $tv . '">'
        . $extraCss . '</head><body class="' . h($opts['body_class'] ?? 'seite') . '">'
        . '<a class="skip" href="#inhalt">Zum Inhalt</a>'
        . (($opts['header'] ?? true) ? pg_fill(pg_header(), $platz) : '')
        . '<main id="inhalt">' . pg_fill($content, $platz) . '</main>'
        . (($opts['footer'] ?? true) ? pg_fill(pg_footer(), $platz) : '')
        . '<script src="/assets/js/site.js?v=' . $v . '" defer></script>' . $js
        . '</body></html>';
    exit;
}

function pg_show(string $slug): never
{
    $p = pg_get($slug);
    if (!$p) pg_not_found();
    st_page_view($slug === '' ? 'start' : $slug);
    $meta = json_decode((string) ($p['meta'] ?? '{}'), true) ?: [];
    $css = !empty($p['css']) ? ['/pcss/' . ($slug === '' ? '_start' : $slug) . '.css?v=' . substr(hash('sha256', $p['css']), 0, 10)] : [];
    $platz = $slug === '' ? 'landing' : ($slug === 'info' ? 'info' : 'seite');
    pg_render((string) $p['html'], [
        'title' => $slug === '' ? '' : ($p['title'] ?: ucfirst($slug)),
        'slug' => $slug, 'css' => $css, 'platz' => $platz,
        'description' => trim((string) ($meta['description'] ?? '')) ?: null,
        'body_class' => 'seite seite-' . ($slug === '' ? 'start' : $slug) . ' art-' . $p['kind'],
        'robots' => ($p['kind'] === 'legal') ? 'noindex,follow' : 'index,follow',
    ]);
}

function pg_not_found(string $text = 'Diese Seite gibt es nicht.'): never
{
    http_response_code(404);
    pg_render('<section class="blk blk-text"><div class="blk-inner"><h1>Nicht gefunden</h1><p>' . h($text) . '</p><p><a class="btn" href="/">Zur Startseite</a></p></div></section>', ['title' => 'Nicht gefunden', 'robots' => 'noindex']);
}
