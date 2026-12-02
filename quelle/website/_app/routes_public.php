<?php
declare(strict_types=1);
// Öffentliche Seiten und Schnittstellen. Keine Cookies, keine IP-Speicherung.

/** @var string $pfad */
$m = req_method();

/* ---------------------------------------------------------- Formular-Token */
// Signierter Zeitstempel: zu schnell abgeschickt = Bot, zu alt = abgelaufen.
function pub_form_token(): string
{
    $t = time();
    return $t . '.' . hmac_hex((string) $t, 'formtoken');
}

function pub_check_token(string $tok): ?string
{
    [$t, $sig] = array_pad(explode('.', $tok, 2), 2, '');
    $ts = (int) $t;
    if (!$ts || !$sig || !hash_equals(hmac_hex((string) $ts, 'formtoken'), $sig)) return 'missing';
    $alter = time() - $ts;
    if ($alter < 0 || $alter > 6 * 3600) return 'expired';
    if ($alter < 2) return 'too_fast';
    return null;
}

function pub_event_or_404(string $slug, bool $json = true): array
{
    $ev = ev_by_slug($slug);
    if (!$ev || $ev['status'] === 'archived') {
        if ($json) json_fail('not_found', 'Dieses Event gibt es nicht (mehr).', 404);
        pg_not_found('Dieses Event gibt es nicht oder es ist beendet.');
    }
    return $ev;
}

/* ---------------------------------------------------------- Theme & Seiten-CSS */
if ($pfad === '/sitemap.xml') {
    // Nur öffentliche Infoseiten – Event-Seiten und Rechtliches gehören nicht in die Suche
    header('Content-Type: application/xml; charset=utf-8');
    $urls = ['/'];
    foreach (db_all("SELECT slug, kind, updated_at FROM pages WHERE published = 1 AND kind != 'legal' ORDER BY slug") as $p) {
        if ($p['slug'] !== '') $urls[] = '/' . $p['slug'];
    }
    if (!db_val("SELECT 1 FROM pages WHERE slug = 'info'")) $urls[] = '/info';
    echo '<?xml version="1.0" encoding="UTF-8"?>' . "\n" . '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">';
    foreach (array_unique($urls) as $u) echo '<url><loc>' . h(base_url() . $u) . '</loc></url>';
    echo '</urlset>';
    exit;
}

if ($pfad === '/theme.css') {
    header('Content-Type: text/css; charset=utf-8');
    header('Cache-Control: public, max-age=300');
    $d = setting('design');
    if (!empty($d['css'])) echo $d['css'];
    else readfile(SIS_ROOT . '/assets/css/theme-default.css');
    exit;
}
if (preg_match('#^/pcss/([a-z0-9_-]+)\.css$#', $pfad, $mm)) {
    $slug = $mm[1] === '_start' ? '' : $mm[1];
    $p = db_one('SELECT css FROM pages WHERE slug = ?', [$slug]);
    header('Content-Type: text/css; charset=utf-8');
    header('Cache-Control: public, max-age=300');
    echo $p['css'] ?? '';
    exit;
}

/* ---------------------------------------------------------- Event-Code */
if ($pfad === '/go') {
    $code = slugify((string) ($_GET['code'] ?? ''));
    $ev = $code ? ev_by_slug($code) : null;
    if ($ev && $ev['status'] !== 'archived') { header('Location: /e/' . $ev['slug'], true, 302); exit; }
    http_response_code(404);
    pg_render('<section class="blk blk-text"><div class="blk-inner"><h1>Code nicht gefunden</h1><p>Zu „' . h($code) . '“ gibt es gerade kein Event. Prüf die Schreibweise oder scanne den QR-Code vor Ort.</p><p><a class="btn" href="/">Zurück</a></p></div></section>', ['title' => 'Code nicht gefunden', 'robots' => 'noindex']);
}

/* ---------------------------------------------------------- Sponsor-Klick */
if (preg_match('#^/s/([A-Za-z0-9_-]{1,40})$#', $pfad, $mm)) {
    foreach ((array) (setting('sponsors')['items'] ?? []) as $s) {
        if (($s['id'] ?? '') === $mm[1] && !empty($s['link']) && preg_match('#^https?://#', (string) $s['link'])) {
            st_count('sponsor', $mm[1], 'click');
            header('Location: ' . $s['link'], true, 302);
            exit;
        }
    }
    pg_not_found();
}

/* ---------------------------------------------------------- Event-Seiten */
if (preg_match('#^/e/([a-z0-9-]+)$#', $pfad, $mm) && $m === 'GET') {
    $ev = pub_event_or_404($mm[1], false);
    $qr = isset($_GET['q']);
    st_event_view((int) $ev['id'], $qr);
    if ($qr) { header('Location: /e/' . $ev['slug'], true, 302); exit; }
    require SIS_APP . '/views/event.php';
    exit;
}

if (preg_match('#^/e/([a-z0-9-]+)/r/([A-Za-z0-9_-]+)$#', $pfad, $mm) && $m === 'GET') {
    $ev = pub_event_or_404($mm[1], false);
    require SIS_APP . '/views/reply.php';
    exit;
}

/* ---------------------------------------------------------- Event-API */
if (preg_match('#^/api/e/([a-z0-9-]+)$#', $pfad, $mm) && $m === 'GET') {
    $ev = pub_event_or_404($mm[1]);
    json_out(['ok' => true, 'event' => ev_public($ev), 'formToken' => pub_form_token()]);
}

if (preg_match('#^/api/e/([a-z0-9-]+)/report$#', $pfad, $mm) && $m === 'POST') {
    $ev = pub_event_or_404($mm[1]);
    rl_guard('report', 6, 600);
    rl_guard('report-event', 150, 600, 'event:' . $ev['id']);   // Flut-Bremse pro Event
    if ($ev['status'] !== 'active') json_fail('paused', 'Dieses Event nimmt gerade keine Meldungen an. Sprich bitte direkt jemanden vom Team an.', 409);
    // Honeypot: für Menschen unsichtbare Felder
    if (trim((string) ($_POST['website'] ?? '')) !== '' || trim((string) ($_POST['email_confirm'] ?? '')) !== '') {
        json_out(['ok' => true, 'ref' => public_ref()]);   // Bot bekommt ein falsches "ok"
    }
    $fehler = pub_check_token((string) ($_POST['formToken'] ?? ''));
    if ($fehler) json_fail('form_token', $fehler === 'too_fast' ? 'Bitte kurz warten und noch einmal senden.' : 'Das Formular ist abgelaufen. Bitte Seite neu laden.', 400, ['reason' => $fehler]);
    $fotos = [];
    $max = 12 * 1024 * 1024;
    if (!empty($_FILES['photos']['tmp_name']) && is_array($_FILES['photos']['tmp_name'])) {
        foreach ($_FILES['photos']['tmp_name'] as $i => $tmp) {
            if (($_FILES['photos']['error'][$i] ?? 1) === UPLOAD_ERR_OK && is_uploaded_file($tmp) && filesize($tmp) <= $max) $fotos[] = $tmp;
        }
    }
    try {
        $r = rp_create($ev, $_POST, $fotos);
    } catch (InvalidArgumentException $e) {
        json_fail('invalid', $e->getMessage());
    }
    wp_send(al_event_accounts((int) $ev['id']), [
        'title' => 'Neue Meldung · ' . $ev['name'],
        'body' => 'Ref ' . $r['ref'],
        'url' => '/team/e/' . $ev['slug'] . '#m-' . $r['id'],
        'tag' => 'meldung-' . $r['id'],
    ]);
    if (setting('notify')['on_report'] ?? false) al_mail_team($ev, 'Neue Meldung bei ' . $ev['name'], "Ref: {$r['ref']}\n\n" . base_url() . '/team/');
    json_out(['ok' => true, 'ref' => $r['ref'], 'photos' => $r['photos'], 'reply_url' => $r['reply_url']]);
}

if (preg_match('#^/api/e/([a-z0-9-]+)/emergency$#', $pfad, $mm) && $m === 'POST') {
    $ev = pub_event_or_404($mm[1]);
    rl_guard('notfall', 6, 300);
    rl_guard('notfall-event', 40, 300, 'event:' . $ev['id']);
    $s = ev_settings($ev);
    if (!$s['emergency'] || $ev['status'] !== 'active') json_fail('disabled', 'Der Notfall-Knopf ist hier gerade aus. Sprich bitte direkt jemanden vom Team an.', 409);
    $in = json_in(16384);
    $notiz = clean_text($in['message'] ?? '', 500);
    $ort = clean_text($in['location'] ?? '', 120) ?: null;
    $r = rp_create_emergency($ev, $notiz, $ort, (string) ($in['lang'] ?? 'de'));
    ignore_user_abort(true);
    $sum = al_fire($ev, $r['ref'], $r['id'], (string) $ort, $notiz);
    $erreicht = (int) $sum['sms']['sent'] + (int) $sum['push']['sent'];
    json_out(['ok' => true, 'ref' => $r['ref'], 'reached' => $erreicht, 'reply_url' => $r['reply_url']]);
}

/* ---------------------------------------------------------- Rückfrage-Faden */
if (preg_match('#^/api/r/([A-Za-z0-9_-]+)$#', $pfad, $mm)) {
    $r = rp_by_reply_token($mm[1]);
    if (!$r) { usleep(200000); json_fail('not_found', 'Dieser Link ist ungültig oder die Meldung wurde inzwischen gelöscht.', 404); }
    if ($m === 'POST') {
        rl_guard('antwort', 20, 600);
        $in = json_in(16384);
        try { rp_reporter_message($r, (string) ($in['message'] ?? '')); } catch (InvalidArgumentException $e) { json_fail('invalid', $e->getMessage()); }
        wp_send(al_event_accounts((int) $r['event_id']), [
            'title' => 'Antwort zu ' . $r['ref'], 'body' => $r['event_name'],
            'url' => '/team/e/' . $r['event_slug'] . '#m-' . $r['id'], 'tag' => 'antwort-' . $r['id'],
        ]);
    }
    $status = ['new' => 'eingegangen', 'in_progress' => 'in Bearbeitung', 'escalated' => 'in Bearbeitung', 'done' => 'erledigt'][$r['status']] ?? '';
    json_out(['ok' => true, 'ref' => $r['ref'], 'event' => $r['event_name'], 'status' => $status, 'status_code' => $r['status'],
        'kind' => $r['kind'], 'gesehen' => !empty($r['ack_at']), 'created_at' => $r['created_at'], 'messages' => rp_thread((int) $r['id'], false)]);
}

/* ---------------------------------------------------------- Seiten */
if ($m === 'GET' || $m === 'HEAD') {
    $slug = trim($pfad, '/');
    if ($slug === '' || preg_match('/^[a-z0-9-]{1,60}$/', $slug)) pg_show($slug);
}

if (str_starts_with($pfad, '/api/')) json_fail('not_found', '', 404);
pg_not_found();
