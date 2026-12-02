<?php
declare(strict_types=1);
/*
 * Events. Jedes Event hat seine eigene Meldeseite (/e/<kürzel>), seinen
 * eigenen QR-Code, sein eigenes Team und seine eigenen Meldungen. Beliebig
 * viele können gleichzeitig laufen.
 *
 * Status: active   – nimmt Meldungen an
 *         paused   – Seite erreichbar, Formular gesperrt (mit Hinweis)
 *         archived – nicht mehr erreichbar, Meldungen bleiben bis zur Löschfrist
 */

function ev_defaults(): array
{
    return [
        'intro' => 'Ist dir hier etwas passiert oder hast du etwas beobachtet? Sag uns Bescheid – anonym. Wir sehen nicht, wer du bist.',
        'team_hint' => '',
        'fields' => ['location' => true, 'location_free' => true, 'when' => true, 'person' => true, 'photo' => true],
        'locations' => ['Dancefloor', 'Bar', 'Toiletten', 'Eingang / Garderobe', 'Draußen / Raucherbereich', 'Woanders'],
        'emergency' => true,
        'emergency_label' => 'Ich brauche JETZT Hilfe',
        'emergency_hint' => 'Löst sofort einen Alarm beim Awareness-Team aus. Bitte nur bei akuten Situationen.',
        'thanks' => 'Danke. Deine Meldung ist angekommen.',
        'reply_link' => true,
        'max_photos' => 3,
        // Englische Fassung (leer = englischer Standardtext, Orte bleiben dann deutsch)
        'englisch' => true,
        'intro_en' => '', 'team_hint_en' => '', 'emergency_label_en' => '', 'emergency_hint_en' => '', 'thanks_en' => '',
        'locations_en' => [],
    ];
}

function ev_settings(array $ev): array
{
    $s = json_decode((string) ($ev['settings'] ?? '{}'), true) ?: [];
    $out = array_replace_recursive(ev_defaults(), $s);
    // Listen nicht elementweise mischen – sonst kämen gelöschte Standard-Orte zurück
    foreach (['locations', 'locations_en'] as $k) if (isset($s[$k]) && is_array($s[$k])) $out[$k] = array_values($s[$k]);
    return $out;
}

function ev_by_slug(string $slug): ?array
{
    return db_one('SELECT * FROM events WHERE slug = ?', [mb_strtolower($slug)]);
}

function ev_by_id(int $id): ?array
{
    return db_one('SELECT * FROM events WHERE id = ?', [$id]);
}

/** Für Manager und Team-Ansicht. */
function ev_view(array $ev, bool $mitZahlen = true): array
{
    $out = [
        'id' => (int) $ev['id'], 'slug' => $ev['slug'], 'name' => $ev['name'], 'venue' => $ev['venue'],
        'starts_at' => $ev['starts_at'], 'ends_at' => $ev['ends_at'], 'status' => $ev['status'],
        'settings' => ev_settings($ev), 'url' => base_url() . '/e/' . $ev['slug'],
        'created_at' => $ev['created_at'], 'updated_at' => $ev['updated_at'],
    ];
    if ($mitZahlen) {
        $z = db_one("SELECT COUNT(*) AS gesamt,
            SUM(CASE WHEN status IN ('new','in_progress','escalated') THEN 1 ELSE 0 END) AS offen,
            SUM(CASE WHEN status = 'new' THEN 1 ELSE 0 END) AS neu,
            SUM(CASE WHEN kind = 'emergency' AND status != 'done' THEN 1 ELSE 0 END) AS notfaelle,
            SUM(unread_reply) AS antworten
            FROM reports WHERE event_id = ?", [$ev['id']]);
        $out['zahlen'] = array_map('intval', $z ?: []);
        $out['team'] = (int) db_val('SELECT COUNT(*) FROM members WHERE event_id = ?', [$ev['id']]);
        $out['im_dienst'] = count(array_filter(al_members((int) $ev['id']), fn($m) => al_on_duty($m)));
    }
    return $out;
}

/** Anlegen oder ändern. $in = name, slug, venue, starts_at, ends_at, status, settings */
function ev_save(?int $id, array $in, string $actor): array
{
    $name = clean_text($in['name'] ?? '', 120);
    if ($name === '') throw new InvalidArgumentException('Name fehlt.');
    $slug = slugify((string) ($in['slug'] ?? '') ?: $name);
    if (!valid_slug($slug)) throw new InvalidArgumentException('Kürzel: 3–40 Zeichen, nur a–z, 0–9 und Bindestrich.');
    if (in_array($slug, ['team', 'api', 'info', 'admin', 'manager', 'assets', 'impressum', 'datenschutz', 'agb', 'kontakt'], true)) {
        throw new InvalidArgumentException('Dieses Kürzel ist reserviert.');
    }
    $doppelt = db_val('SELECT id FROM events WHERE slug = ? AND id != ?', [$slug, $id ?? 0]);
    if ($doppelt) throw new InvalidArgumentException('Das Kürzel "' . $slug . '" ist schon vergeben.');
    $status = (string) ($in['status'] ?? 'active');
    if (!in_array($status, ['active', 'paused', 'archived'], true)) $status = 'active';
    $settings = is_array($in['settings'] ?? null) ? $in['settings'] : [];
    // Nur bekannte Schlüssel übernehmen
    $s = ev_defaults();
    foreach ($settings as $k => $v) if (array_key_exists($k, $s)) $s[$k] = $v;
    $s['locations'] = array_values(array_filter(array_map(fn($l) => clean_text($l, 60), (array) $s['locations'])));
    $s['max_photos'] = max(0, min(6, (int) $s['max_photos']));
    foreach (['intro', 'team_hint', 'emergency_label', 'emergency_hint', 'thanks', 'intro_en', 'team_hint_en', 'emergency_label_en', 'emergency_hint_en', 'thanks_en'] as $k) $s[$k] = clean_text((string) $s[$k], 800);
    $s['locations_en'] = array_values(array_map(fn($l) => clean_text($l, 60), (array) $s['locations_en']));
    $s['englisch'] = (bool) $s['englisch'];
    foreach ($s['fields'] as $k => $v) $s['fields'][$k] = (bool) $v;
    $s['emergency'] = (bool) $s['emergency'];
    $s['reply_link'] = (bool) $s['reply_link'];

    $werte = [$slug, $name, clean_text($in['venue'] ?? '', 160), ($in['starts_at'] ?? null) ?: null, ($in['ends_at'] ?? null) ?: null,
        $status, json_encode($s, JSON_UNESCAPED_UNICODE), now_iso()];
    if ($id) {
        db_run('UPDATE events SET slug = ?, name = ?, venue = ?, starts_at = ?, ends_at = ?, status = ?, settings = ?, updated_at = ? WHERE id = ?', [...$werte, $id]);
        audit($actor, 'event.update', 'event:' . $id, ['slug' => $slug, 'status' => $status]);
    } else {
        $id = db_insert('INSERT INTO events (slug, name, venue, starts_at, ends_at, status, settings, updated_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', [...$werte, now_iso()]);
        audit($actor, 'event.create', 'event:' . $id, ['slug' => $slug]);
    }
    return ev_view(ev_by_id($id));
}

/** Öffentliche Sicht auf ein Event (Meldeseite) – nur das Nötigste. */
function ev_public(array $ev, string $lang = 'de'): array
{
    $s = ev_settings($ev);
    if ($lang === 'en' && !$s['englisch']) $lang = 'de';
    // Text in der gewünschten Sprache: eigene englische Fassung, sonst englischer Standard
    $std = i18n_event_en();
    $tx = function (string $k) use ($s, $lang, $std): string {
        if ($lang !== 'en') return (string) $s[$k];
        if (trim((string) ($s[$k . '_en'] ?? '')) !== '') return (string) $s[$k . '_en'];
        return $std[$k] ?? (string) $s[$k];
    };
    // Orte: Wert bleibt deutsch (wird so gespeichert), angezeigt wird ggf. die Übersetzung
    $orte = [];
    if ($s['fields']['location']) foreach (array_values($s['locations']) as $i => $l) {
        $orte[] = ['wert' => $l, 'text' => $lang === 'en' && !empty($s['locations_en'][$i]) ? $s['locations_en'][$i] : $l];
    }
    return [
        'slug' => $ev['slug'], 'name' => $ev['name'], 'venue' => $ev['venue'], 'status' => $ev['status'], 'lang' => $lang,
        'englisch' => (bool) $s['englisch'],
        'intro' => $tx('intro'), 'team_hint' => $tx('team_hint'), 'fields' => $s['fields'],
        'locations' => array_column($orte, 'text'), 'orte' => $orte,
        'emergency' => $s['emergency'] && $ev['status'] === 'active',
        'emergency_label' => $tx('emergency_label'), 'emergency_hint' => $tx('emergency_hint'),
        'thanks' => $tx('thanks'), 'reply_link' => $s['reply_link'],
        'max_photos' => $s['fields']['photo'] ? $s['max_photos'] : 0,
    ];
}

/* ---------------------------------------------------------- Team-Mitglieder */
function member_view(array $m): array
{
    return [
        'id' => (int) $m['id'], 'event_id' => (int) $m['event_id'], 'name' => $m['name'],
        'phone_hint' => $m['phone_hint'], 'has_phone' => (bool) $m['phone_enc'],
        'account_id' => $m['account_id'] ? (int) $m['account_id'] : null,
        'duty' => $m['duty'], 'shifts' => json_decode((string) $m['shifts'], true) ?: [],
        'on_duty' => al_on_duty($m),
    ];
}

function member_save(int $eventId, ?int $id, array $in, string $actor): array
{
    $felder = [];
    $werte = [];
    if (array_key_exists('name', $in) || !$id) {
        $name = clean_text($in['name'] ?? '', 80);
        if ($name === '') throw new InvalidArgumentException('Name fehlt.');
        $felder[] = 'name = ?'; $werte[] = $name;
    }
    if (array_key_exists('phone', $in)) {
        $raw = clean_text($in['phone'], 40);
        if ($raw === '') { $felder[] = 'phone_enc = NULL'; $felder[] = 'phone_hint = NULL'; }
        else {
            $p = normalize_phone($raw);
            if (!$p) throw new InvalidArgumentException('Telefonnummer bitte international angeben, z. B. +49 170 …');
            $felder[] = 'phone_enc = ?'; $werte[] = enc($p, AL_AAD_PHONE);
            $felder[] = 'phone_hint = ?'; $werte[] = '…' . substr($p, -4);
        }
    }
    if (array_key_exists('account_id', $in)) {
        $a = $in['account_id'] ? (int) $in['account_id'] : null;
        $felder[] = 'account_id = ?'; $werte[] = $a;
    }
    if (array_key_exists('duty', $in)) {
        $d = in_array($in['duty'], ['on', 'off', 'plan'], true) ? $in['duty'] : 'on';
        $felder[] = 'duty = ?'; $werte[] = $d;
    }
    if (array_key_exists('shifts', $in)) {
        $sh = [];
        foreach ((array) $in['shifts'] as $s) {
            $von = strtotime((string) ($s['from'] ?? '')); $bis = strtotime((string) ($s['to'] ?? ''));
            if ($von && $bis && $bis > $von) $sh[] = ['from' => gmdate('Y-m-d\TH:i:s\Z', $von), 'to' => gmdate('Y-m-d\TH:i:s\Z', $bis)];
        }
        $felder[] = 'shifts = ?'; $werte[] = json_encode($sh);
    }
    if ($id) {
        if ($felder) db_run('UPDATE members SET ' . implode(', ', $felder) . ' WHERE id = ? AND event_id = ?', [...$werte, $id, $eventId]);
    } else {
        $id = db_insert('INSERT INTO members (event_id, name, created_at) VALUES (?, ?, ?)', [$eventId, clean_text($in['name'] ?? '', 80), now_iso()]);
        if ($felder) db_run('UPDATE members SET ' . implode(', ', $felder) . ' WHERE id = ?', [...$werte, $id]);
    }
    audit($actor, 'member.save', 'event:' . $eventId, ['member' => $id, 'fields' => array_keys($in)]);
    $m = db_one('SELECT * FROM members WHERE id = ?', [$id]);
    return member_view($m);
}
