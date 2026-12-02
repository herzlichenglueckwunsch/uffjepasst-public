<?php
declare(strict_types=1);
/*
 * Manager-Schnittstelle (/api/m/...). Nur mit Manager-Schlüssel (Bearer).
 * Der Manager ist das Hauptwerkzeug: Events, Meldungen, Seiten, Design,
 * Medien, Statistik, Zugänge, SMS/Push – alles läuft hierüber.
 */

/** @var string $pfad */
au_manager();
$m = req_method();
$r = substr($pfad, strlen('/api/m'));
$ACTOR = 'manager';

function mgr_id(string $s): int { return (int) $s; }

/* ---------------------------------------------------------- System */
if ($r === '/ping') {
    $ext = [];
    foreach (['pdo_sqlite', 'sodium', 'openssl', 'gd', 'curl', 'mbstring'] as $e) $ext[$e] = extension_loaded($e);
    json_out([
        'ok' => true, 'version' => SIS_VERSION, 'php' => PHP_VERSION, 'extensions' => $ext,
        'webp' => function_exists('imagewebp'), 'push' => wp_enabled(), 'sms' => sms_enabled(),
        'schema' => (int) db_val("SELECT v FROM meta WHERE k = 'schema'"),
        'base_url' => base_url(), 'data_writable' => is_writable(SIS_DATA), 'media_writable' => is_writable(SIS_ROOT . '/assets/media'),
        'accounts' => (int) db_val('SELECT COUNT(*) FROM accounts'), 'events' => (int) db_val('SELECT COUNT(*) FROM events'),
        'vapid_public' => cfg('vapid_public'), 'crypto' => cr_verfahren(),
    ]);
}

if ($r === '/status') {
    json_out([
        'ok' => true, 'version' => SIS_VERSION,
        'zahlen' => [
            'events_aktiv' => (int) db_val("SELECT COUNT(*) FROM events WHERE status = 'active'"),
            'meldungen_offen' => (int) db_val("SELECT COUNT(*) FROM reports WHERE status != 'done'"),
            'notfaelle_offen' => (int) db_val("SELECT COUNT(*) FROM reports WHERE kind = 'emergency' AND status != 'done'"),
            'notfaelle_unquittiert' => (int) db_val("SELECT COUNT(*) FROM reports WHERE kind = 'emergency' AND status != 'done' AND ack_at IS NULL"),
            'antworten_ungelesen' => (int) db_val('SELECT COUNT(*) FROM reports WHERE unread_reply = 1'),
            'meldungen_gesamt' => (int) db_val('SELECT COUNT(*) FROM reports'),
            'push_geraete' => (int) db_val('SELECT COUNT(*) FROM push_subs'),
            'konten' => (int) db_val('SELECT COUNT(*) FROM accounts WHERE active = 1'),
        ],
        'sms' => ['aktiv' => sms_enabled(), 'anbieter' => setting('sms')['provider'], 'budget' => sms_budget()],
        'push' => wp_enabled(),
    ]);
}

if ($r === '/maintenance' && $m === 'POST') json_out(['ok' => true] + mt_tick(true));

if ($r === '/audit') {
    json_out(['ok' => true, 'entries' => db_all('SELECT * FROM audit ORDER BY id DESC LIMIT ?', [min(1000, (int) ($_GET['limit'] ?? 300))])]);
}

if ($r === '/backup') {
    // Datenbank-Kopie. Sensible Felder bleiben verschlüsselt – ohne den Schlüssel
    // (liegt im Manager und in _data/config.php) ist sie wertlos.
    $tmp = tempnam(sys_get_temp_dir(), 'sisbk');
    @unlink($tmp);
    db()->exec('VACUUM INTO ' . db()->quote($tmp));
    header('Content-Type: application/octet-stream');
    header('Content-Disposition: attachment; filename="sis-backup-' . gmdate('Y-m-d') . '.sqlite"');
    header('Content-Length: ' . filesize($tmp));
    readfile($tmp);
    @unlink($tmp);
    audit($ACTOR, 'backup.download');
    exit;
}

/* ---------------------------------------------------------- Einstellungen */
if (preg_match('#^/settings/([a-z_]+)$#', $r, $mm)) {
    $key = $mm[1];
    if (!array_key_exists($key, settings_defaults())) json_fail('unknown', 'Unbekannte Einstellung.', 404);
    if ($m === 'PUT') {
        setting_save($key, json_in(4 * 1024 * 1024)['value'] ?? null);
        audit($ACTOR, 'settings.' . $key);
    }
    json_out(['ok' => true, 'value' => setting_public($key)]);
}
if ($r === '/settings') {
    $out = [];
    foreach (array_keys(settings_defaults()) as $k) $out[$k] = setting_public($k);
    json_out(['ok' => true, 'settings' => $out]);
}

/* ---------------------------------------------------------- Seiten */
if ($r === '/pages' && $m === 'GET') {
    json_out(['ok' => true, 'pages' => array_map(fn($p) => $p + ['blocks' => json_decode($p['blocks'], true), 'meta' => json_decode($p['meta'], true)],
        db_all('SELECT slug, title, kind, blocks, meta, published, updated_at FROM pages ORDER BY kind, slug'))]);
}
if (preg_match('#^/pages/([a-z0-9_-]*)$#', $r, $mm)) {
    $slug = $mm[1] === '_start' ? '' : $mm[1];
    if ($slug !== '' && !preg_match('/^[a-z0-9-]{1,60}$/', $slug)) json_fail('invalid', 'Ungültige Adresse.');
    if ($m === 'PUT') {
        $in = json_in(4 * 1024 * 1024);
        db_run('INSERT INTO pages (slug, title, kind, html, css, blocks, meta, published, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(slug) DO UPDATE SET title = excluded.title, kind = excluded.kind, html = excluded.html, css = excluded.css,
                blocks = excluded.blocks, meta = excluded.meta, published = excluded.published, updated_at = excluded.updated_at', [
            $slug, clean_text($in['title'] ?? '', 120), in_array($in['kind'] ?? '', ['landing', 'info', 'legal', 'custom'], true) ? $in['kind'] : 'custom',
            (string) ($in['html'] ?? ''), (string) ($in['css'] ?? ''), json_encode($in['blocks'] ?? [], JSON_UNESCAPED_UNICODE),
            json_encode($in['meta'] ?? new stdClass(), JSON_UNESCAPED_UNICODE), empty($in['published']) ? 0 : 1, now_iso(),
        ]);
        audit($ACTOR, 'page.save', 'page:' . ($slug ?: 'start'));
        json_out(['ok' => true]);
    }
    if ($m === 'DELETE') {
        db_run('DELETE FROM pages WHERE slug = ?', [$slug]);
        audit($ACTOR, 'page.delete', 'page:' . $slug);
        json_out(['ok' => true]);
    }
    $p = db_one('SELECT * FROM pages WHERE slug = ?', [$slug]);
    if (!$p) json_fail('not_found', '', 404);
    $p['blocks'] = json_decode($p['blocks'], true); $p['meta'] = json_decode($p['meta'], true);
    json_out(['ok' => true, 'page' => $p]);
}

/* ---------------------------------------------------------- Medien */
if ($r === '/media' && $m === 'GET') json_out(['ok' => true, 'media' => db_all('SELECT * FROM media ORDER BY created_at DESC')]);
if ($r === '/media' && $m === 'POST') {
    $f = $_FILES['file'] ?? null;
    if (!$f || $f['error'] !== UPLOAD_ERR_OK || !is_uploaded_file($f['tmp_name'])) json_fail('invalid', 'Keine Datei empfangen.');
    if ($f['size'] > 8 * 1024 * 1024) json_fail('too_large', 'Datei zu groß (max. 8 MB).');
    $daten = (string) file_get_contents($f['tmp_name']);
    $mime = (new finfo(FILEINFO_MIME_TYPE))->buffer($daten) ?: '';
    $endung = ['image/png' => 'png', 'image/jpeg' => 'jpg', 'image/webp' => 'webp', 'image/gif' => 'gif', 'image/svg+xml' => 'svg', 'image/x-icon' => 'ico', 'image/vnd.microsoft.icon' => 'ico', 'text/xml' => 'svg', 'text/plain' => 'svg'][$mime] ?? null;
    if ($endung === 'svg') {
        if (!preg_match('/<svg[\s>]/i', $daten)) json_fail('invalid', 'Kein gültiges SVG.');
        $daten = med_sanitize_svg($daten);
        $mime = 'image/svg+xml';
    }
    // Schriften an den ersten Bytes erkennen (finfo kennt sie nicht überall)
    $schrift = ['wOF2' => 'woff2', 'wOFF' => 'woff', "\x00\x01\x00\x00" => 'ttf', 'true' => 'ttf', 'OTTO' => 'otf'][substr($daten, 0, 4)] ?? null;
    if ($schrift) {
        $endung = $schrift;
        $mime = ['woff2' => 'font/woff2', 'woff' => 'font/woff', 'ttf' => 'font/ttf', 'otf' => 'font/otf'][$schrift];
    }
    if (!$endung) json_fail('invalid', 'Nur Bilder (PNG, JPG, WebP, GIF, SVG, ICO) und Schriften (WOFF2, WOFF, TTF, OTF) erlaubt.');
    $wunsch = slugify(pathinfo((string) ($_POST['name'] ?? $f['name']), PATHINFO_FILENAME)) ?: 'bild';
    $id = bin2hex(random_bytes(6));
    $datei = substr($wunsch, 0, 40) . '-' . $id . '.' . $endung;
    if (!is_dir(SIS_ROOT . '/assets/media')) @mkdir(SIS_ROOT . '/assets/media', 0755, true);
    file_put_contents(SIS_ROOT . '/assets/media/' . $datei, $daten, LOCK_EX);
    db_run('INSERT INTO media (id, name, file, mime, bytes, kind, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [$id, clean_text($_POST['name'] ?? $f['name'], 120), $datei, $mime, strlen($daten), clean_text($_POST['kind'] ?? 'bild', 20), now_iso()]);
    audit($ACTOR, 'media.upload', 'media:' . $id, ['file' => $datei]);
    json_out(['ok' => true, 'id' => $id, 'url' => '/assets/media/' . $datei, 'mime' => $mime]);
}
if (preg_match('#^/media/([a-f0-9]{12})$#', $r, $mm) && $m === 'DELETE') {
    $x = db_one('SELECT * FROM media WHERE id = ?', [$mm[1]]);
    if ($x) { @unlink(SIS_ROOT . '/assets/media/' . basename($x['file'])); db_run('DELETE FROM media WHERE id = ?', [$mm[1]]); }
    json_out(['ok' => true]);
}

function med_sanitize_svg(string $svg): string
{
    // Alles Ausführbare raus: Skripte, Event-Handler, javascript:-Links, eingebettete Fremdobjekte
    $svg = preg_replace('#<\s*script\b[^>]*>.*?<\s*/\s*script\s*>#is', '', $svg) ?? '';
    $svg = preg_replace('#<\s*(foreignObject|iframe|embed|object)\b.*?(/>|<\s*/\s*\1\s*>)#is', '', $svg) ?? '';
    $svg = preg_replace('#\son[a-z]+\s*=\s*("[^"]*"|\'[^\']*\'|[^\s>]+)#i', '', $svg) ?? '';
    $svg = preg_replace('#(href|xlink:href)\s*=\s*("|\')\s*javascript:[^"\']*("|\')#i', '', $svg) ?? '';
    return $svg;
}

/* ---------------------------------------------------------- Events */
if ($r === '/events' && $m === 'GET') json_out(['ok' => true, 'events' => array_map('ev_view', db_all('SELECT * FROM events ORDER BY (status = \'archived\'), created_at DESC'))]);
if ($r === '/events' && $m === 'POST') json_out(['ok' => true, 'event' => ev_save(null, json_in(), $ACTOR)]);
if (preg_match('#^/events/(\d+)$#', $r, $mm)) {
    $id = mgr_id($mm[1]);
    if (!ev_by_id($id)) json_fail('not_found', '', 404);
    if ($m === 'PUT') json_out(['ok' => true, 'event' => ev_save($id, json_in(), $ACTOR)]);
    if ($m === 'DELETE') {
        // Wirklich löschen nur auf ausdrücklichen Wunsch (mit allen Meldungen), sonst archivieren
        if (($_GET['endgueltig'] ?? '') === '1') {
            foreach (db_all('SELECT id FROM reports WHERE event_id = ?', [$id]) as $x) rp_delete((int) $x['id']);
            db_run('DELETE FROM events WHERE id = ?', [$id]);
            audit($ACTOR, 'event.delete', 'event:' . $id);
        } else {
            db_run("UPDATE events SET status = 'archived', updated_at = ? WHERE id = ?", [now_iso(), $id]);
            audit($ACTOR, 'event.archive', 'event:' . $id);
        }
        json_out(['ok' => true]);
    }
    json_out(['ok' => true, 'event' => ev_view(ev_by_id($id))]);
}
if (preg_match('#^/events/(\d+)/members$#', $r, $mm)) {
    $id = mgr_id($mm[1]);
    if (!ev_by_id($id)) json_fail('not_found', '', 404);
    if ($m === 'POST') json_out(['ok' => true, 'member' => member_save($id, null, json_in(), $ACTOR)]);
    json_out(['ok' => true, 'members' => array_map('member_view', al_members($id))]);
}
if (preg_match('#^/members/(\d+)$#', $r, $mm)) {
    $mem = db_one('SELECT * FROM members WHERE id = ?', [mgr_id($mm[1])]);
    if (!$mem) json_fail('not_found', '', 404);
    if ($m === 'PUT') json_out(['ok' => true, 'member' => member_save((int) $mem['event_id'], (int) $mem['id'], json_in(), $ACTOR)]);
    if ($m === 'DELETE') { db_run('DELETE FROM members WHERE id = ?', [$mem['id']]); audit($ACTOR, 'member.delete', 'event:' . $mem['event_id']); json_out(['ok' => true]); }
    json_out(['ok' => true, 'member' => member_view($mem)]);
}
if (preg_match('#^/events/(\d+)/alarm-test$#', $r, $mm) && $m === 'POST') {
    $ev = ev_by_id(mgr_id($mm[1]));
    if (!$ev) json_fail('not_found', '', 404);
    json_out(['ok' => true, 'summary' => al_fire($ev, public_ref(), 0, 'TESTLAUF', 'Test aus dem Manager – keine echte Notlage.', true)]);
}

/* ---------------------------------------------------------- Meldungen */
if ($r === '/reports' && $m === 'GET') {
    $f = ['limit' => (int) ($_GET['limit'] ?? 300), 'status' => $_GET['status'] ?? '', 'kind' => $_GET['kind'] ?? '', 'offen' => !empty($_GET['offen'])];
    if (!empty($_GET['event'])) $f['event_ids'] = [(int) $_GET['event']];
    json_out(['ok' => true, 'reports' => rp_list($f)]);
}
if (preg_match('#^/reports/(\d+)$#', $r, $mm)) {
    $id = mgr_id($mm[1]);
    if ($m === 'DELETE') { rp_delete($id); audit($ACTOR, 'report.delete', 'report:' . $id); json_out(['ok' => true]); }
    if ($m === 'PUT') { rp_set_status($id, (string) (json_in()['status'] ?? ''), $ACTOR); }
    $d = rp_detail($id, $m === 'GET' && empty($_GET['ungelesen']));
    if (!$d) json_fail('not_found', '', 404);
    if ($m === 'GET' && $d['unread_reply'] && !empty($_GET['gelesen'])) db_run('UPDATE reports SET unread_reply = 0 WHERE id = ?', [$id]);
    json_out(['ok' => true, 'report' => $d]);
}
if (preg_match('#^/reports/(\d+)/(notes|reply|seen|quittieren)$#', $r, $mm) && $m === 'POST') {
    $id = mgr_id($mm[1]);
    if (!db_val('SELECT 1 FROM reports WHERE id = ?', [$id])) json_fail('not_found', '', 404);
    if ($mm[2] === 'notes') rp_add_note($id, (string) (json_in()['body'] ?? ''), null, 'Manager', $ACTOR);
    if ($mm[2] === 'reply') rp_team_reply($id, (string) (json_in()['body'] ?? ''), null, $ACTOR);
    if ($mm[2] === 'seen') db_run('UPDATE reports SET unread_reply = 0 WHERE id = ?', [$id]);
    if ($mm[2] === 'quittieren') { rp_quittieren($id, 'Manager'); audit($ACTOR, 'report.ack', 'report:' . $id); }
    json_out(['ok' => true, 'report' => rp_detail($id, false)]);
}
if (preg_match('#^/photos/(\d+)$#', $r, $mm)) {
    $p = rp_read_photo(mgr_id($mm[1]));
    if (!$p) json_fail('not_found', '', 404);
    header('Content-Type: ' . $p['mime']);
    header('Cache-Control: no-store, private');
    echo $p['data'];
    exit;
}
if ($r === '/export') {
    $ids = !empty($_GET['event']) ? [(int) $_GET['event']] : [];
    $daten = rp_export($ids);
    audit($ACTOR, 'export', null, ['n' => count($daten)]);
    if (($_GET['format'] ?? 'json') === 'csv') {
        header('Content-Type: text/csv; charset=utf-8');
        header('Content-Disposition: attachment; filename="meldungen-' . gmdate('Y-m-d') . '.csv"');
        $out = fopen('php://output', 'w');
        fwrite($out, "\xEF\xBB\xBF");
        $spalten = array_keys($daten[0] ?? ['ref' => '', 'event' => '', 'art' => '', 'status' => '', 'eingegangen' => '', 'ort' => '', 'meldung' => '', 'person' => '', 'wann' => '', 'fotos' => '', 'nachrichten' => '']);
        fputcsv($out, $spalten, ';');
        foreach ($daten as $z) fputcsv($out, array_map(fn($v) => is_string($v) && preg_match('/^[=+\-@\t\r]/', $v) ? "'" . $v : $v, $z), ';');
        exit;
    }
    json_out(['ok' => true, 'reports' => $daten]);
}

/* ---------------------------------------------------------- Statistik */
if ($r === '/stats') {
    $von = preg_match('/^\d{4}-\d{2}-\d{2}$/', (string) ($_GET['from'] ?? '')) ? $_GET['from'] : gmdate('Y-m-d', time() - 29 * 86400);
    $bis = preg_match('/^\d{4}-\d{2}-\d{2}$/', (string) ($_GET['to'] ?? '')) ? $_GET['to'] : gmdate('Y-m-d');
    json_out(['ok' => true, 'from' => $von, 'to' => $bis, 'rows' => st_query($von, $bis),
        'events' => array_map(fn($e) => ['id' => (int) $e['id'], 'name' => $e['name'], 'slug' => $e['slug']], db_all('SELECT id, name, slug FROM events'))]);
}

/* ---------------------------------------------------------- Zugänge */
if ($r === '/accounts' && $m === 'GET') {
    $rows = db_all('SELECT id, username, display_name, role, active, must_change, created_at, last_login, (totp_enc IS NOT NULL) AS totp FROM accounts ORDER BY username COLLATE NOCASE');
    foreach ($rows as &$a) {
        $a['events'] = array_map('intval', array_column(db_all('SELECT event_id FROM event_access WHERE account_id = ?', [$a['id']]), 'event_id'));
        $a['push_geraete'] = wp_count((int) $a['id']);
    }
    json_out(['ok' => true, 'accounts' => $rows]);
}
if ($r === '/accounts' && $m === 'POST') {
    $in = json_in();
    $id = au_create_account((string) ($in['username'] ?? ''), (string) ($in['password'] ?? ''), clean_text($in['display_name'] ?? '', 80), (string) ($in['role'] ?? 'crew'), !empty($in['must_change']));
    acc_set_events($id, (array) ($in['events'] ?? []));
    audit($ACTOR, 'account.create', 'account:' . $id, ['role' => $in['role'] ?? 'crew']);
    json_out(['ok' => true, 'id' => $id]);
}
if (preg_match('#^/accounts/(\d+)$#', $r, $mm)) {
    $id = mgr_id($mm[1]);
    $acc = db_one('SELECT * FROM accounts WHERE id = ?', [$id]);
    if (!$acc) json_fail('not_found', '', 404);
    if ($m === 'PUT') {
        $in = json_in();
        if (isset($in['display_name'])) db_run('UPDATE accounts SET display_name = ? WHERE id = ?', [clean_text($in['display_name'], 80), $id]);
        if (isset($in['role']) && in_array($in['role'], ['owner', 'admin', 'crew'], true)) db_run('UPDATE accounts SET role = ? WHERE id = ?', [$in['role'], $id]);
        if (isset($in['active'])) { db_run('UPDATE accounts SET active = ? WHERE id = ?', [$in['active'] ? 1 : 0, $id]); if (!$in['active']) db_run('DELETE FROM sessions WHERE account_id = ?', [$id]); }
        if (!empty($in['password'])) au_set_password($id, (string) $in['password'], !empty($in['must_change']));
        if (isset($in['events'])) acc_set_events($id, (array) $in['events']);
        if (!empty($in['totp_aus'])) db_run('UPDATE accounts SET totp_enc = NULL WHERE id = ?', [$id]);   // Handy verloren
        audit($ACTOR, 'account.update', 'account:' . $id, ['fields' => array_keys($in)]);
        json_out(['ok' => true]);
    }
    if ($m === 'DELETE') { db_run('DELETE FROM accounts WHERE id = ?', [$id]); audit($ACTOR, 'account.delete', 'account:' . $id); json_out(['ok' => true]); }
}

function acc_set_events(int $accountId, array $eventIds): void
{
    db_run('DELETE FROM event_access WHERE account_id = ?', [$accountId]);
    foreach (array_unique(array_map('intval', $eventIds)) as $e) if ($e > 0) db_run('INSERT OR IGNORE INTO event_access (event_id, account_id) VALUES (?, ?)', [$e, $accountId]);
}

/* ---------------------------------------------------------- Kanäle testen */
if ($r === '/sms/verify' && $m === 'POST') json_out(['ok' => true, 'result' => sms_verify()]);
if ($r === '/sms/test' && $m === 'POST') {
    $to = normalize_phone((string) (json_in()['to'] ?? ''));
    if (!$to) json_fail('invalid', 'Nummer bitte international angeben (+49 …).');
    $res = sms_send_one($to, '[TEST] ' . setting('site')['name'] . ': SMS-Versand funktioniert.');
    audit($ACTOR, 'sms.test', null, ['ok' => $res['ok']]);
    json_out(['ok' => true, 'result' => $res]);
}
if ($r === '/mail/test' && $m === 'POST') {
    $an = (string) (json_in()['to'] ?? '');
    $res = ml_send([$an], 'Test von ' . setting('site')['name'], "E-Mail-Versand funktioniert.\n\n" . base_url() . '/team/');
    audit($ACTOR, 'mail.test', null, ['ok' => $res['ok']]);
    json_out(['ok' => true, 'result' => $res]);
}

/* ---------------------------------------------------------- Stand (mehrere Manager)
   Jedes Veröffentlichen setzt eine neue Kennung. Ein Manager, der eine andere
   Kennung erwartet, weiß so, dass zwischendurch jemand anderes veröffentlicht hat. */
if ($r === '/stand') {
    if ($m === 'PUT') {
        $in = json_in();
        $neu = ['rev' => bin2hex(random_bytes(6)), 'am' => now_iso(), 'geraet' => clean_text($in['geraet'] ?? '', 60), 'teile' => array_slice(array_map('strval', (array) ($in['teile'] ?? [])), 0, 20)];
        setting_raw_save('_stand', $neu);
        json_out(['ok' => true, 'stand' => $neu]);
    }
    json_out(['ok' => true, 'stand' => setting_raw('_stand')]);
}

if ($r === '/push/test' && $m === 'POST') {
    $acc = (int) (json_in()['account_id'] ?? 0);
    json_out(['ok' => true, 'result' => wp_send($acc ? [$acc] : 'all', ['title' => 'Test-Push', 'body' => 'Wenn du das siehst, kommt Push an.', 'url' => '/team/', 'tag' => 'push-test'])]);
}

json_fail('not_found', 'Unbekannter Befehl: ' . $m . ' ' . $r, 404);
