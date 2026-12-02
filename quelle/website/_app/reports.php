<?php
declare(strict_types=1);
/*
 * Meldungen.
 *
 * Rückfragen ohne E-Mail: Nach dem Absenden bekommt die meldende Person einen
 * privaten Link (/e/<kürzel>/r/<geheimnis>). Dort sieht sie Antworten des Teams
 * und kann selbst schreiben. Auf dem Server liegt nur der SHA-256 des
 * Geheimnisses – niemand kann aus der Datenbank auf den Link schließen. Das
 * ersetzt das E-Mail-Weiterleitungssystem aus Version 1: einfacher, ohne
 * Mailserver und noch anonymer.
 *
 * Fotos: werden mit GD komplett neu kodiert (dabei verschwinden EXIF/GPS),
 * verkleinert und verschlüsselt unter _data/photos/ abgelegt.
 */

const RP_AAD = ['message' => 'reports.message', 'person' => 'reports.person', 'when' => 'reports.when', 'note' => 'notes.body', 'msg' => 'messages.body'];
const RP_STATUS = ['new', 'in_progress', 'escalated', 'done'];

function rp_photo_dir(): string
{
    $d = getenv('SIS_TEST_PHOTOS') ?: (SIS_DATA . '/photos');
    if (!is_dir($d)) @mkdir($d, 0750, true);
    return $d;
}

/** Bild neu kodieren (ohne Metadaten) und verkleinern. null = kein Bild. */
function rp_process_photo(string $pfad): ?array
{
    $info = @getimagesize($pfad);
    if (!$info) return null;
    $img = match ($info['mime']) {
        'image/jpeg' => @imagecreatefromjpeg($pfad),
        'image/png' => @imagecreatefrompng($pfad),
        'image/webp' => function_exists('imagecreatefromwebp') ? @imagecreatefromwebp($pfad) : false,
        'image/gif' => @imagecreatefromgif($pfad),
        default => false,
    };
    if (!$img) return null;
    // Drehung aus EXIF übernehmen, bevor EXIF wegfällt
    if ($info['mime'] === 'image/jpeg' && function_exists('exif_read_data')) {
        $exif = @exif_read_data($pfad);
        $o = (int) ($exif['Orientation'] ?? 1);
        $winkel = [3 => 180, 6 => -90, 8 => 90][$o] ?? 0;
        if ($winkel) { $r = imagerotate($img, $winkel, 0); if ($r) { imagedestroy($img); $img = $r; } }
    }
    $w = imagesx($img); $h = imagesy($img);
    $max = 1600;
    if ($w > $max || $h > $max) {
        $f = min($max / $w, $max / $h);
        $nw = (int) round($w * $f); $nh = (int) round($h * $f);
        $neu = imagecreatetruecolor($nw, $nh);
        imagecopyresampled($neu, $img, 0, 0, 0, 0, $nw, $nh, $w, $h);
        imagedestroy($img); $img = $neu; $w = $nw; $h = $nh;
    }
    ob_start();
    if (function_exists('imagewebp')) { imagewebp($img, null, 76); $mime = 'image/webp'; }
    else { imagejpeg($img, null, 80); $mime = 'image/jpeg'; }
    $daten = (string) ob_get_clean();
    imagedestroy($img);
    return ['data' => $daten, 'mime' => $mime, 'w' => $w, 'h' => $h];
}

function rp_store_photo(int $reportId, array $p): void
{
    $datei = bin2hex(random_bytes(24)) . '.bin';
    file_put_contents(rp_photo_dir() . '/' . $datei, enc_bin($p['data'], 'photo:' . $datei), LOCK_EX);
    db_insert('INSERT INTO photos (report_id, file, w, h, bytes, created_at) VALUES (?, ?, ?, ?, ?, ?)',
        [$reportId, $datei, $p['w'], $p['h'], strlen($p['data']), now_iso()]);
}

function rp_read_photo(int $photoId): ?array
{
    $p = db_one('SELECT * FROM photos WHERE id = ?', [$photoId]);
    if (!$p || !preg_match('/^[a-f0-9]{48}\.bin$/', $p['file'])) return null;
    $blob = @file_get_contents(rp_photo_dir() . '/' . $p['file']);
    if ($blob === false) return null;
    $data = dec_bin($blob, 'photo:' . $p['file']);
    if ($data === null) return null;
    $mime = str_starts_with($data, 'RIFF') ? 'image/webp' : 'image/jpeg';
    return ['data' => $data, 'mime' => $mime, 'report_id' => (int) $p['report_id']];
}

function rp_delete(int $id): void
{
    foreach (db_all('SELECT file FROM photos WHERE report_id = ?', [$id]) as $p) {
        if (preg_match('/^[a-f0-9]{48}\.bin$/', $p['file'])) @unlink(rp_photo_dir() . '/' . $p['file']);
    }
    db_run('DELETE FROM reports WHERE id = ?', [$id]);
}

/** Neue Meldung. Gibt [id, ref, reply_url|null] zurück. */
function rp_create(array $ev, array $in, array $fotos): array
{
    $s = ev_settings($ev);
    $text = clean_text($in['message'] ?? '', 8000);
    if (mb_strlen($text) < 5) throw new InvalidArgumentException('Bitte schreib kurz, worum es geht.');
    $ort = null;
    if ($s['fields']['location']) {
        $wahl = clean_text($in['location'] ?? '', 60);
        if ($wahl !== '' && in_array($wahl, $s['locations'], true)) $ort = $wahl;
    }
    if (!$ort && $s['fields']['location_free']) $ort = clean_text($in['location_free'] ?? '', 120) ?: null;
    $person = $s['fields']['person'] ? clean_text($in['person'] ?? '', 3000) : '';
    $wann = $s['fields']['when'] ? clean_text($in['when'] ?? '', 200) : '';

    $replyTok = $s['reply_link'] ? token(24) : null;
    $ref = public_ref();
    $lang = ($in['lang'] ?? '') === 'en' ? 'en' : 'de';
    $id = db_insert('INSERT INTO reports (event_id, ref, kind, status, location, message_enc, person_enc, when_enc, reply_hash, created_at, updated_at, lang)
                     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', [
        $ev['id'], $ref, 'report', 'new', $ort,
        enc($text, RP_AAD['message']), $person ? enc($person, RP_AAD['person']) : null, $wann ? enc($wann, RP_AAD['when']) : null,
        $replyTok ? hash('sha256', $replyTok) : null, now_iso(), now_iso(), $lang,
    ]);
    $gespeichert = 0;
    foreach (array_slice($fotos, 0, (int) $s['max_photos'] * ($s['fields']['photo'] ? 1 : 0)) as $f) {
        $p = rp_process_photo($f);
        if ($p) { rp_store_photo($id, $p); $gespeichert++; }
    }
    st_count('event', (string) $ev['id'], 'report');
    return ['id' => $id, 'ref' => $ref, 'photos' => $gespeichert,
        'reply_url' => $replyTok ? base_url() . '/e/' . $ev['slug'] . '/r/' . $replyTok . ($lang === 'en' ? '?lang=en' : '') : null];
}

function rp_create_emergency(array $ev, string $notiz, ?string $ort, string $lang = 'de'): array
{
    $ref = public_ref();
    // Auch der Notruf bekommt einen privaten Link: Die Person sieht, wann das Team
    // reagiert hat, und kann z. B. ihren genauen Standort nachreichen.
    $tok = token(24);
    $lang = $lang === 'en' ? 'en' : 'de';
    $id = db_insert("INSERT INTO reports (event_id, ref, kind, status, location, message_enc, reply_hash, created_at, updated_at, lang) VALUES (?, ?, 'emergency', 'escalated', ?, ?, ?, ?, ?, ?)",
        [$ev['id'], $ref, $ort, enc($notiz ?: 'Notfall-Knopf gedrückt (ohne Text).', RP_AAD['message']), hash('sha256', $tok), now_iso(), now_iso(), $lang]);
    st_count('event', (string) $ev['id'], 'emergency');
    return ['id' => $id, 'ref' => $ref, 'reply_url' => base_url() . '/e/' . $ev['slug'] . '/r/' . $tok . ($lang === 'en' ? '?lang=en' : '')];
}

/** Notruf/Meldung als gesehen markieren – stoppt die Eskalation. */
function rp_quittieren(int $id, string $wer): void
{
    db_run('UPDATE reports SET ack_at = ?, ack_by = ?, updated_at = ? WHERE id = ? AND ack_at IS NULL', [now_iso(), mb_substr($wer, 0, 80), now_iso(), $id]);
}

/* ---------------------------------------------------------- Ansichten */
function rp_list(array $filter): array
{
    $wo = []; $p = [];
    if (!empty($filter['event_ids'])) {
        $ids = array_map('intval', (array) $filter['event_ids']);
        $wo[] = 'r.event_id IN (' . implode(',', array_fill(0, count($ids), '?')) . ')'; array_push($p, ...$ids);
    }
    if (!empty($filter['status']) && in_array($filter['status'], RP_STATUS, true)) { $wo[] = 'r.status = ?'; $p[] = $filter['status']; }
    if (!empty($filter['kind']) && in_array($filter['kind'], ['report', 'emergency'], true)) { $wo[] = 'r.kind = ?'; $p[] = $filter['kind']; }
    if (!empty($filter['offen'])) $wo[] = "(r.status != 'done' OR r.unread_reply = 1)";
    $limit = max(1, min(500, (int) ($filter['limit'] ?? 200)));
    $sql = "SELECT r.*, e.name AS event_name, e.slug AS event_slug,
              (SELECT COUNT(*) FROM photos x WHERE x.report_id = r.id) AS n_photos,
              (SELECT COUNT(*) FROM notes x WHERE x.report_id = r.id) AS n_notes,
              (SELECT COUNT(*) FROM messages x WHERE x.report_id = r.id) AS n_msgs
            FROM reports r JOIN events e ON e.id = r.event_id"
        . ($wo ? ' WHERE ' . implode(' AND ', $wo) : '')
        . " ORDER BY (r.kind = 'emergency' AND r.status != 'done') DESC, r.created_at DESC LIMIT $limit";
    return array_map('rp_row_view', db_all($sql, $p));
}

function rp_row_view(array $r): array
{
    $text = (string) dec($r['message_enc'], RP_AAD['message'], '[nicht lesbar]');
    return [
        'id' => (int) $r['id'], 'ref' => $r['ref'], 'kind' => $r['kind'], 'status' => $r['status'],
        'event_id' => (int) $r['event_id'], 'event_name' => $r['event_name'] ?? '', 'event_slug' => $r['event_slug'] ?? '',
        'location' => $r['location'], 'snippet' => mb_strlen($text) > 180 ? mb_substr($text, 0, 180) . '…' : $text,
        'has_reply_link' => (bool) $r['reply_hash'], 'unread_reply' => (bool) $r['unread_reply'], 'read' => (bool) $r['read_at'],
        'n_photos' => (int) ($r['n_photos'] ?? 0), 'n_notes' => (int) ($r['n_notes'] ?? 0), 'n_msgs' => (int) ($r['n_msgs'] ?? 0),
        'created_at' => $r['created_at'], 'updated_at' => $r['updated_at'],
        'ack_at' => $r['ack_at'] ?? null, 'ack_by' => $r['ack_by'] ?? null, 'eskaliert_at' => $r['eskaliert_at'] ?? null, 'lang' => $r['lang'] ?? 'de',
    ];
}

function rp_detail(int $id, bool $alsGelesen = true): ?array
{
    $r = db_one('SELECT r.*, e.name AS event_name, e.slug AS event_slug FROM reports r JOIN events e ON e.id = r.event_id WHERE r.id = ?', [$id]);
    if (!$r) return null;
    if ($alsGelesen && !$r['read_at']) db_run('UPDATE reports SET read_at = ? WHERE id = ?', [now_iso(), $id]);
    $v = rp_row_view($r + ['n_photos' => 0]);
    $v['message'] = dec($r['message_enc'], RP_AAD['message'], '[nicht lesbar]');
    $v['person'] = dec($r['person_enc'], RP_AAD['person'], '[nicht lesbar]');
    $v['when'] = dec($r['when_enc'], RP_AAD['when'], '[nicht lesbar]');
    $v['photos'] = array_map(fn($p) => ['id' => (int) $p['id'], 'w' => (int) $p['w'], 'h' => (int) $p['h']],
        db_all('SELECT id, w, h FROM photos WHERE report_id = ? ORDER BY id', [$id]));
    $v['messages'] = rp_thread($id, true);
    $v['notes'] = array_map(fn($n) => ['id' => (int) $n['id'], 'author' => $n['author'], 'created_at' => $n['created_at'],
        'body' => dec($n['body_enc'], RP_AAD['note'], '[nicht lesbar]')], db_all('SELECT * FROM notes WHERE report_id = ? ORDER BY id', [$id]));
    return $v;
}

function rp_thread(int $id, bool $fuerTeam): array
{
    return array_map(fn($m) => [
        'id' => (int) $m['id'], 'side' => $m['side'], 'created_at' => $m['created_at'],
        'author' => $m['side'] === 'team' ? ($fuerTeam ? ($m['display_name'] ?: 'Team') : 'Awareness-Team') : ($fuerTeam ? 'meldende Person' : 'du'),
        'body' => dec($m['body_enc'], RP_AAD['msg'], '[nicht lesbar]'),
    ], db_all('SELECT m.*, a.display_name FROM messages m LEFT JOIN accounts a ON a.id = m.account_id WHERE m.report_id = ? ORDER BY m.id', [$id]));
}

function rp_set_status(int $id, string $status, string $actor): void
{
    if (!in_array($status, RP_STATUS, true)) throw new InvalidArgumentException('Unbekannter Status.');
    db_run('UPDATE reports SET status = ?, updated_at = ? WHERE id = ?', [$status, now_iso(), $id]);
    if ($status !== 'new') rp_quittieren($id, $actor);
    audit($actor, 'report.status', 'report:' . $id, ['status' => $status]);
}

function rp_add_note(int $id, string $text, ?int $accountId, string $author, string $actor): void
{
    $t = clean_text($text, 6000);
    if ($t === '') throw new InvalidArgumentException('Notiz ist leer.');
    db_insert('INSERT INTO notes (report_id, account_id, author, body_enc, created_at) VALUES (?, ?, ?, ?, ?)', [$id, $accountId, $author, enc($t, RP_AAD['note']), now_iso()]);
    db_run('UPDATE reports SET updated_at = ? WHERE id = ?', [now_iso(), $id]);
    audit($actor, 'report.note', 'report:' . $id);
}

function rp_team_reply(int $id, string $text, ?int $accountId, string $actor): void
{
    $r = db_one('SELECT reply_hash FROM reports WHERE id = ?', [$id]);
    if (!$r) throw new InvalidArgumentException('Meldung nicht gefunden.');
    if (!$r['reply_hash']) throw new InvalidArgumentException('Zu dieser Meldung gibt es keinen Rückfrage-Link.');
    $t = clean_text($text, 6000);
    if ($t === '') throw new InvalidArgumentException('Nachricht ist leer.');
    db_insert("INSERT INTO messages (report_id, side, account_id, body_enc, created_at) VALUES (?, 'team', ?, ?, ?)", [$id, $accountId, enc($t, RP_AAD['msg']), now_iso()]);
    db_run('UPDATE reports SET unread_reply = 0, updated_at = ? WHERE id = ?', [now_iso(), $id]);
    rp_quittieren($id, $actor);
    audit($actor, 'report.reply', 'report:' . $id);
}

/** Meldende Person schreibt über ihren privaten Link. */
function rp_by_reply_token(string $tok): ?array
{
    if (!preg_match('/^[A-Za-z0-9_-]{20,60}$/', $tok)) return null;
    return db_one('SELECT r.*, e.slug AS event_slug, e.name AS event_name FROM reports r JOIN events e ON e.id = r.event_id WHERE r.reply_hash = ?', [hash('sha256', $tok)]);
}

function rp_reporter_message(array $r, string $text): void
{
    $t = clean_text($text, 4000);
    if (mb_strlen($t) < 1) throw new InvalidArgumentException('Nachricht ist leer.');
    db_insert("INSERT INTO messages (report_id, side, body_enc, created_at) VALUES (?, 'reporter', ?, ?)", [$r['id'], enc($t, RP_AAD['msg']), now_iso()]);
    db_run('UPDATE reports SET unread_reply = 1, updated_at = ? WHERE id = ?', [now_iso(), $r['id']]);
}

function rp_export(array $eventIds): array
{
    $rows = db_all('SELECT r.*, e.name AS event_name FROM reports r JOIN events e ON e.id = r.event_id'
        . ($eventIds ? ' WHERE r.event_id IN (' . implode(',', array_map('intval', $eventIds)) . ')' : '') . ' ORDER BY r.created_at');
    return array_map(fn($r) => [
        'ref' => $r['ref'], 'event' => $r['event_name'], 'art' => $r['kind'] === 'emergency' ? 'Notfall' : 'Meldung',
        'status' => $r['status'], 'eingegangen' => $r['created_at'], 'ort' => $r['location'],
        'meldung' => dec($r['message_enc'], RP_AAD['message'], '[nicht lesbar]'),
        'person' => dec($r['person_enc'], RP_AAD['person'], '') ?? '',
        'wann' => dec($r['when_enc'], RP_AAD['when'], '') ?? '',
        'fotos' => (int) db_val('SELECT COUNT(*) FROM photos WHERE report_id = ?', [$r['id']]),
        'nachrichten' => (int) db_val('SELECT COUNT(*) FROM messages WHERE report_id = ?', [$r['id']]),
    ], $rows);
}
