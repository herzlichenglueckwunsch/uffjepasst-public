<?php
declare(strict_types=1);
// Kleine Helfer, die überall gebraucht werden.

function now_iso(): string
{
    return gmdate('Y-m-d\TH:i:s\Z');
}

function iso_plus(int $sekunden): string
{
    return gmdate('Y-m-d\TH:i:s\Z', time() + $sekunden);
}

function h(?string $s): string
{
    return htmlspecialchars((string) $s, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

/** Text säubern: Zeilenenden vereinheitlichen, Steuerzeichen raus, kürzen. */
function clean_text($v, int $max = 4000): string
{
    if ($v === null || is_array($v)) return '';
    $s = str_replace("\r\n", "\n", (string) $v);
    $s = preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/u', '', $s) ?? '';
    $s = trim($s);
    return mb_strlen($s) > $max ? mb_substr($s, 0, $max) : $s;
}

function slugify(string $s): string
{
    $s = mb_strtolower(trim($s));
    $s = strtr($s, ['ä' => 'ae', 'ö' => 'oe', 'ü' => 'ue', 'ß' => 'ss']);
    $s = preg_replace('/[^a-z0-9]+/', '-', $s) ?? '';
    return trim($s, '-');
}

function valid_slug(string $s): bool
{
    return (bool) preg_match('/^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$/', $s);
}

/** Telefonnummer grob nach E.164 (+49...). null wenn unbrauchbar. */
function normalize_phone(?string $v): ?string
{
    $s = preg_replace('/[\s()\/.\-]/', '', (string) $v) ?? '';
    if (str_starts_with($s, '00')) $s = '+' . substr($s, 2);
    if (str_starts_with($s, '0') && strlen($s) > 6) $s = '+49' . substr($s, 1); // deutsche Kurzform
    if (!str_starts_with($s, '+')) return null;
    $d = preg_replace('/\D/', '', substr($s, 1)) ?? '';
    if (strlen($d) < 7 || strlen($d) > 15) return null;
    return '+' . $d;
}

/** Kurze, sprechbare Kennung: M-7K3QX2 */
function public_ref(): string
{
    $a = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    $s = '';
    for ($i = 0; $i < 6; $i++) $s .= $a[random_int(0, strlen($a) - 1)];
    return 'M-' . $s;
}

function json_out($data, int $status = 200): never
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function json_fail(string $error, string $message = '', int $status = 400, array $extra = []): never
{
    json_out(['ok' => false, 'error' => $error, 'message' => $message] + $extra, $status);
}

/** JSON-Body einlesen (begrenzt). */
function json_in(int $max = 1048576): array
{
    static $data = null;
    if ($data !== null) return $data;
    $raw = file_get_contents('php://input', false, null, 0, $max + 1) ?: '';
    if (strlen($raw) > $max) json_fail('too_large', 'Anfrage zu groß.', 413);
    $d = json_decode($raw, true);
    $data = is_array($d) ? $d : [];
    return $data;
}

function client_ip(): string
{
    // Wird NIE gespeichert – nur für flüchtige Rate-Limit-Buckets (siehe ratelimit.php).
    // Hinter Hostingers CDN sähe PHP sonst bei allen Gästen dieselbe Edge-Adresse und
    // würde ein ganzes Event nach 6 Meldungen sperren. Der Kopf ist fälschbar – dagegen
    // gibt es zusätzlich eine Obergrenze pro Event (routes_public.php).
    foreach (['HTTP_X_FORWARDED_FOR', 'HTTP_X_REAL_IP'] as $kopf) {
        $v = trim(explode(',', (string) ($_SERVER[$kopf] ?? ''))[0]);
        if ($v !== '' && filter_var($v, FILTER_VALIDATE_IP)) return $v;
    }
    return (string) ($_SERVER['REMOTE_ADDR'] ?? '0.0.0.0');
}

function req_method(): string
{
    return strtoupper((string) ($_SERVER['REQUEST_METHOD'] ?? 'GET'));
}

function send_security_headers(bool $fuerSeite = true): void
{
    header('X-Content-Type-Options: nosniff');
    header('Referrer-Policy: no-referrer');
    header('X-Frame-Options: DENY');
    header('Permissions-Policy: geolocation=(), camera=(), microphone=(), interest-cohort=()');
    header('Cross-Origin-Opener-Policy: same-origin');
    if ($fuerSeite) {
        header("Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; manifest-src 'self'; worker-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'");
    }
    if ((cfg('cookie_secure', true)) && str_starts_with(base_url(), 'https://')) {
        header('Strict-Transport-Security: max-age=31536000');
    }
}

/** UA grob einordnen – nur für Zähler, nichts wird pro Person gespeichert. */
function ua_class(): string
{
    $ua = (string) ($_SERVER['HTTP_USER_AGENT'] ?? '');
    if ($ua === '' || preg_match('/bot|crawl|spider|slurp|preview|monitor|curl|wget|python|httpclient|headless/i', $ua)) return 'bot';
    return preg_match('/Mobi|Android|iPhone|iPad/i', $ua) ? 'mobil' : 'desktop';
}
