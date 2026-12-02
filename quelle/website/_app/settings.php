<?php
declare(strict_types=1);
/*
 * Einstellungen als JSON pro Schlüssel. Der Manager schreibt sie über die
 * Manager-Schnittstelle; die Website liest sie. Geheime Felder (Zugangsdaten
 * für SMS-Dienste) werden verschlüsselt abgelegt und nie im Klartext
 * zurückgegeben.
 */

function settings_defaults(): array
{
    return [
        'site' => [
            'name' => 'uffjepasst',
            'tagline' => 'Anonym melden. Schnell Hilfe bekommen.',
            'contact_email' => '',
            'lang' => 'de',
        ],
        'design' => null,          // { "json": {...}, "css": "..." } – vom Manager erzeugt
        'layout' => null,          // { "header_html": "...", "footer_html": "..." }
        'icons' => null,           // { "svg": url, "png32": url, "apple": url, "i192": url, "i512": url }
        'seo' => ['description' => '', 'image' => ''],
        'sms' => [
            'provider' => 'none',  // none | twilio | http
            'twilio' => ['sid' => '', 'token' => '', 'from' => '', 'msid' => ''],
            'http' => ['url' => '', 'method' => 'POST', 'content_type' => 'json', 'headers' => '', 'body' => '', 'secret' => ''],
            'daily_limit' => 60,
            'text' => 'AWARENESS-ALARM',
        ],
        'alarm' => ['fallback_all' => true, 'eskalation_min' => 3, 'eskalation_auch_aus' => false],
        'notify' => [
            'emails' => '', 'on_report' => false, 'on_emergency' => true,
            // Versand über SMTP (z. B. smtp.hostinger.com:465) statt PHP mail() – landet seltener im Spam
            'smtp' => ['host' => '', 'port' => 465, 'secure' => 'ssl', 'user' => '', 'pass' => '', 'from' => ''],
        ],
        'retention' => ['days' => 90],
        'sponsors' => ['items' => [], 'donate' => ['text' => '', 'url' => '']],
        'analytics' => ['enabled' => true],
    ];
}

/** Welche Felder geheim sind: Pfad => true */
function settings_secret_paths(): array
{
    return ['sms.twilio.token' => true, 'sms.http.secret' => true, 'notify.smtp.pass' => true];
}

function setting(string $key)
{
    $cache = &$GLOBALS['sis_settings_cache'];
    if (!is_array($cache)) $cache = [];
    if (array_key_exists($key, $cache)) return $cache[$key];
    $def = settings_defaults()[$key] ?? null;
    $raw = db_val('SELECT v FROM settings WHERE k = ?', [$key]);
    $val = $raw === null ? $def : json_decode((string) $raw, true);
    if (is_array($def) && is_array($val) && !array_is_list($def)) $val = array_replace_recursive($def, $val);
    $cache[$key] = $val;
    return $val;
}

/**
 * Speichert einen Schlüssel. Geheime Felder: leerer String oder "••••" = alten
 * Wert behalten, sonst verschlüsselt ablegen.
 */
function setting_save(string $key, $value): void
{
    if (!array_key_exists($key, settings_defaults())) throw new InvalidArgumentException('Unbekannte Einstellung: ' . $key);
    if (is_array($value)) {
        $alt = json_decode((string) (db_val('SELECT v FROM settings WHERE k = ?', [$key]) ?? 'null'), true);
        foreach (settings_secret_paths() as $pfad => $_) {
            [$k0] = explode('.', $pfad, 2);
            if ($k0 !== $key) continue;
            $teile = array_slice(explode('.', $pfad), 1);
            $neu = arr_get($value, $teile);
            if ($neu === null) continue;
            if ($neu === '' || $neu === '••••') {
                $behalten = is_array($alt) ? arr_get($alt, $teile) : null;
                $value = arr_set($value, $teile, $behalten ?? '');
            } elseif (!str_starts_with((string) $neu, 'x1.')) {
                $value = arr_set($value, $teile, enc((string) $neu, 'settings.' . $pfad));
            }
        }
    }
    db_run('INSERT INTO settings (k, v, updated_at) VALUES (?, ?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v, updated_at = excluded.updated_at',
        [$key, json_encode($value, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES), now_iso()]);
    unset($GLOBALS['sis_settings_cache'][$key]);
}

/** Geheimen Wert im Klartext holen (nur serverintern, z. B. für den SMS-Versand). */
function setting_secret(string $pfad): string
{
    $teile = explode('.', $pfad);
    $v = arr_get(setting($teile[0]), array_slice($teile, 1));
    if (!$v) return '';
    return (string) (dec((string) $v, 'settings.' . $pfad, '') ?? '');
}

/** Für die Ausgabe an den Manager: Geheimnisse maskieren. */
function setting_public(string $key)
{
    $v = setting($key);
    if (!is_array($v)) return $v;
    foreach (settings_secret_paths() as $pfad => $_) {
        $teile = explode('.', $pfad);
        if ($teile[0] !== $key) continue;
        $rest = array_slice($teile, 1);
        $x = arr_get($v, $rest);
        $v = arr_set($v, $rest, $x ? '••••' : '');
    }
    return $v;
}

function arr_get($arr, array $pfad)
{
    foreach ($pfad as $p) {
        if (!is_array($arr) || !array_key_exists($p, $arr)) return null;
        $arr = $arr[$p];
    }
    return $arr;
}

function arr_set(array $arr, array $pfad, $wert): array
{
    $ref = &$arr;
    foreach ($pfad as $i => $p) {
        if ($i === count($pfad) - 1) { $ref[$p] = $wert; break; }
        if (!isset($ref[$p]) || !is_array($ref[$p])) $ref[$p] = [];
        $ref = &$ref[$p];
    }
    return $arr;
}
