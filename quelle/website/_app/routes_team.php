<?php
declare(strict_types=1);
/*
 * Team-Bereich im Browser (/team/). Installierbar als App (PWA), mit Push.
 * Für den Abend selbst gedacht: Meldungen sehen und bearbeiten, Dienst
 * an/aus, Alarm testen, QR-Code zeigen. Owner/Admin können zusätzlich Events
 * anlegen. Alles Gestalterische (Seiten, Design, Flyer) macht der Manager.
 */

/** @var string $pfad */
$m = req_method();
$r = substr($pfad, strlen('/team'));

/* ---------------------------------------------------------- Dateien */
if ($r === '/sw.js') {
    header('Content-Type: application/javascript; charset=utf-8');
    header('Cache-Control: no-cache');
    header('Service-Worker-Allowed: /team/');
    readfile(SIS_ROOT . '/assets/js/team-sw.js');
    exit;
}
if ($r === '/manifest.webmanifest') {
    $site = setting('site');
    $i = array_merge(['i192' => '/assets/icons/icon-192.png', 'i512' => '/assets/icons/icon-512.png'], array_filter((array) (setting('icons') ?: [])));
    header('Content-Type: application/manifest+json; charset=utf-8');
    header('Cache-Control: no-cache');
    echo json_encode([
        'name' => $site['name'] . ' · Team', 'short_name' => 'Awareness', 'id' => '/team/', 'start_url' => '/team/', 'scope' => '/team/',
        'display' => 'standalone', 'background_color' => '#111111', 'theme_color' => '#111111', 'lang' => 'de',
        'icons' => [
            ['src' => $i['i192'], 'sizes' => '192x192', 'type' => 'image/png', 'purpose' => 'any'],
            ['src' => $i['i512'], 'sizes' => '512x512', 'type' => 'image/png', 'purpose' => 'any maskable'],
        ],
    ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

/* ---------------------------------------------------------- Oberfläche */
if (!str_starts_with($r, '/api/')) {
    if ($m !== 'GET') json_fail('not_found', '', 404);
    require SIS_APP . '/views/team.php';
    exit;
}

/* ---------------------------------------------------------- Anmeldung */
$a = substr($r, 4); // nach /api

if ($a === '/login' && $m === 'POST') {
    $in = json_in(8192);
    $user = clean_text($in['username'] ?? '', 60);
    if (!rl_hit('login-u', 8, 900, mb_strtolower($user)) || !rl_hit('login-c', 20, 900)) {
        json_fail('rate_limited', 'Zu viele Versuche. Bitte 15 Minuten warten.', 429);
    }
    $acc = au_login($user, (string) ($in['password'] ?? ''));
    if (!$acc) { audit('?', 'login.failed', null, ['user' => mb_substr($user, 0, 40)]); json_fail('invalid', 'Benutzername oder Passwort stimmt nicht.', 401); }
    $geheim = au_totp_geheim($acc);
    if ($geheim !== null) {
        $code = (string) ($in['code'] ?? '');
        if ($code === '') json_fail('totp_required', 'Bitte den 6-stelligen Code aus deiner Authenticator-App eingeben.', 401, ['totp' => true]);
        if (!au_totp_ok($geheim, $code)) { audit(au_actor($acc), 'login.totp_failed'); json_fail('totp_invalid', 'Der Code stimmt nicht (oder ist abgelaufen).', 401, ['totp' => true]); }
    }
    rl_reset('login-u', mb_strtolower($user));
    au_start_session($acc);
    audit(au_actor($acc), 'login');
    json_out(['ok' => true, 'must_change' => (bool) $acc['must_change']]);
}

$acc = au_require();
au_require_csrf();
$ACTOR = au_actor($acc);
$istAdmin = au_is($acc, 'owner', 'admin');

if ($a === '/me') {
    json_out(['ok' => true, 'account' => ['id' => (int) $acc['id'], 'username' => $acc['username'], 'name' => $acc['display_name'], 'role' => $acc['role'], 'must_change' => (bool) $acc['must_change'], 'totp' => !empty($acc['totp_enc'])],
        'csrf' => au_csrf_token(), 'vapid' => cfg('vapid_public'), 'push_geraete' => wp_count((int) $acc['id']),
        'site' => setting('site')['name'], 'sms' => sms_enabled(), 'push' => wp_enabled(), 'base_url' => base_url()]);
}
if ($a === '/logout' && $m === 'POST') { au_logout(); json_out(['ok' => true]); }
// Zwei-Faktor einrichten: 1) neues Geheimnis holen, 2) mit Code aus der App bestätigen
if ($a === '/2fa/neu' && $m === 'POST') {
    $geheim = au_b32_enc(random_bytes(20));
    $site = setting('site')['name'];
    json_out(['ok' => true, 'geheim' => $geheim,
        'uri' => 'otpauth://totp/' . rawurlencode($site . ':' . $acc['username']) . '?secret=' . $geheim . '&issuer=' . rawurlencode($site) . '&digits=6&period=30']);
}
if ($a === '/2fa/an' && $m === 'POST') {
    $in = json_in();
    $raw = au_b32_dec((string) ($in['geheim'] ?? ''));
    if (strlen($raw) < 16) json_fail('invalid', 'Ungültiges Geheimnis.');
    if (!au_totp_ok($raw, (string) ($in['code'] ?? ''))) json_fail('invalid', 'Der Code stimmt nicht. Uhrzeit am Handy prüfen und neuen Code eingeben.');
    db_run('UPDATE accounts SET totp_enc = ? WHERE id = ?', [enc($raw, AU_AAD_TOTP . ':' . $acc['id']), $acc['id']]);
    audit($ACTOR, '2fa.on');
    json_out(['ok' => true]);
}
if ($a === '/2fa/aus' && $m === 'POST') {
    $in = json_in();
    $geheim = au_totp_geheim($acc);
    if ($geheim === null) json_out(['ok' => true]);
    if (!au_login($acc['username'], (string) ($in['password'] ?? '')) || !au_totp_ok($geheim, (string) ($in['code'] ?? ''))) json_fail('invalid', 'Passwort oder Code stimmt nicht.', 403);
    db_run('UPDATE accounts SET totp_enc = NULL WHERE id = ?', [$acc['id']]);
    audit($ACTOR, '2fa.off');
    json_out(['ok' => true]);
}
if ($a === '/password' && $m === 'POST') {
    $in = json_in();
    if (!au_login($acc['username'], (string) ($in['current'] ?? ''))) json_fail('invalid', 'Aktuelles Passwort stimmt nicht.', 403);
    au_set_password((int) $acc['id'], (string) ($in['next'] ?? ''));
    audit($ACTOR, 'password.change');
    au_logout();
    json_out(['ok' => true]);
}

/* ---------------------------------------------------------- Events */
function team_event(array $acc, int $id): array
{
    $ev = ev_by_id($id);
    if (!$ev || !au_can_event($acc, $id)) json_fail('not_found', 'Event nicht gefunden.', 404);
    return $ev;
}

if ($a === '/events' && $m === 'GET') {
    $rows = $istAdmin ? db_all("SELECT * FROM events WHERE status != 'archived' ORDER BY created_at DESC")
        : db_all("SELECT e.* FROM events e JOIN event_access x ON x.event_id = e.id WHERE x.account_id = ? AND e.status != 'archived' ORDER BY e.created_at DESC", [$acc['id']]);
    json_out(['ok' => true, 'events' => array_map('ev_view', $rows), 'darf_anlegen' => $istAdmin]);
}
if ($a === '/events' && $m === 'POST') {
    if (!$istAdmin) json_fail('forbidden', 'Nur Owner und Admins können Events anlegen.', 403);
    json_out(['ok' => true, 'event' => ev_save(null, json_in(), $ACTOR)]);
}
if (preg_match('#^/events/(\d+)$#', $a, $mm)) {
    $ev = team_event($acc, (int) $mm[1]);
    if ($m === 'PUT') {
        if (!$istAdmin) json_fail('forbidden', 'Nur Owner und Admins können Events ändern.', 403);
        $in = json_in();
        $cur = ev_view($ev, false);
        $neu = ['name' => $in['name'] ?? $cur['name'], 'slug' => $in['slug'] ?? $cur['slug'], 'venue' => $in['venue'] ?? $cur['venue'],
            'starts_at' => $in['starts_at'] ?? $cur['starts_at'], 'ends_at' => $in['ends_at'] ?? $cur['ends_at'],
            'status' => $in['status'] ?? $cur['status'], 'settings' => array_replace($cur['settings'], (array) ($in['settings'] ?? []))];
        json_out(['ok' => true, 'event' => ev_save((int) $ev['id'], $neu, $ACTOR)]);
    }
    json_out(['ok' => true, 'event' => ev_view($ev)]);
}
if (preg_match('#^/events/(\d+)/reports$#', $a, $mm)) {
    $ev = team_event($acc, (int) $mm[1]);
    json_out(['ok' => true, 'reports' => rp_list(['event_ids' => [(int) $ev['id']], 'status' => $_GET['status'] ?? '', 'offen' => !empty($_GET['offen'])])]);
}
if (preg_match('#^/events/(\d+)/members$#', $a, $mm)) {
    $ev = team_event($acc, (int) $mm[1]);
    if ($m === 'POST') {
        if (!$istAdmin) json_fail('forbidden', 'Nur Owner und Admins können Personen anlegen.', 403);
        json_out(['ok' => true, 'member' => member_save((int) $ev['id'], null, json_in(), $ACTOR)]);
    }
    json_out(['ok' => true, 'members' => array_map('member_view', al_members((int) $ev['id']))]);
}
if (preg_match('#^/members/(\d+)$#', $a, $mm) && $m === 'PUT') {
    $mem = db_one('SELECT * FROM members WHERE id = ?', [(int) $mm[1]]);
    if (!$mem) json_fail('not_found', '', 404);
    team_event($acc, (int) $mem['event_id']);
    $in = json_in();
    // Crew darf nur Dienst umschalten, Admins alles
    $erlaubt = $istAdmin ? $in : array_intersect_key($in, ['duty' => 1]);
    json_out(['ok' => true, 'member' => member_save((int) $mem['event_id'], (int) $mem['id'], $erlaubt, $ACTOR)]);
}
if (preg_match('#^/events/(\d+)/alarm-test$#', $a, $mm) && $m === 'POST') {
    $ev = team_event($acc, (int) $mm[1]);
    if (!$istAdmin) json_fail('forbidden', 'Nur Owner und Admins können den Test-Alarm auslösen.', 403);
    json_out(['ok' => true, 'summary' => al_fire($ev, public_ref(), 0, 'TESTLAUF', 'Test von ' . ($acc['display_name'] ?: $acc['username']) . ' – keine echte Notlage.', true)]);
}

/* ---------------------------------------------------------- Meldungen */
function team_report(array $acc, int $id): array
{
    $ev = db_one('SELECT event_id FROM reports WHERE id = ?', [$id]);
    if (!$ev || !au_can_event($acc, (int) $ev['event_id'])) json_fail('not_found', 'Meldung nicht gefunden.', 404);
    return $ev;
}
if (preg_match('#^/reports/(\d+)$#', $a, $mm)) {
    $id = (int) $mm[1];
    team_report($acc, $id);
    if ($m === 'PUT') rp_set_status($id, (string) (json_in()['status'] ?? ''), $ACTOR);
    if ($m === 'DELETE') {
        if (!$istAdmin) json_fail('forbidden', 'Nur Owner und Admins können Meldungen löschen.', 403);
        rp_delete($id); audit($ACTOR, 'report.delete', 'report:' . $id); json_out(['ok' => true]);
    }
    json_out(['ok' => true, 'report' => rp_detail($id)]);
}
if (preg_match('#^/reports/(\d+)/(notes|reply|seen|quittieren)$#', $a, $mm) && $m === 'POST') {
    $id = (int) $mm[1];
    team_report($acc, $id);
    $text = (string) (json_in()['body'] ?? '');
    if ($mm[2] === 'notes') rp_add_note($id, $text, (int) $acc['id'], $acc['display_name'] ?: $acc['username'], $ACTOR);
    if ($mm[2] === 'reply') rp_team_reply($id, $text, (int) $acc['id'], $ACTOR);
    if ($mm[2] === 'seen') db_run('UPDATE reports SET unread_reply = 0 WHERE id = ?', [$id]);
    if ($mm[2] === 'quittieren') { rp_quittieren($id, ($acc['display_name'] ?: $acc['username'])); audit($ACTOR, 'report.ack', 'report:' . $id); }
    json_out(['ok' => true, 'report' => rp_detail($id, false)]);
}
if (preg_match('#^/photos/(\d+)$#', $a, $mm)) {
    $p = rp_read_photo((int) $mm[1]);
    if (!$p) json_fail('not_found', '', 404);
    team_report($acc, $p['report_id']);
    header('Content-Type: ' . $p['mime']);
    header('Cache-Control: no-store, private');
    echo $p['data'];
    exit;
}

/* ---------------------------------------------------------- Push */
if ($a === '/push/subscribe' && $m === 'POST') {
    try { wp_save_sub((int) $acc['id'], (array) (json_in()['subscription'] ?? [])); } catch (InvalidArgumentException $e) { json_fail('invalid', $e->getMessage()); }
    audit($ACTOR, 'push.subscribe');
    json_out(['ok' => true, 'geraete' => wp_count((int) $acc['id'])]);
}
if ($a === '/push/unsubscribe' && $m === 'POST') {
    wp_remove_sub((string) (json_in()['endpoint'] ?? ''));
    json_out(['ok' => true, 'geraete' => wp_count((int) $acc['id'])]);
}
if ($a === '/push/test' && $m === 'POST') {
    json_out(['ok' => true] + wp_send([(int) $acc['id']], ['title' => 'Test-Push', 'body' => 'Wenn du das siehst, kommt Push auf diesem Gerät an.', 'url' => '/team/', 'tag' => 'push-test']));
}

json_fail('not_found', '', 404);
