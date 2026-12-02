<?php
declare(strict_types=1);
/*
 * Zugänge.
 *
 * 1. Team-Login im Browser (/team/): Sitzungs-Cookie mit Path=/team – auf
 *    den öffentlichen Seiten wird es nicht einmal mitgeschickt. Rollen:
 *      owner  alles, alle Events, Zugänge verwalten
 *      admin  alle Events, Events anlegen/bearbeiten
 *      crew   nur die Events, für die sie freigeschaltet ist
 * 2. Manager (Desktop-Programm): Bearer-Token. Auf dem Server liegt nur sein
 *    SHA-256 (in _data/config.php), der Manager hält den Klartext.
 */

const AU_COOKIE = 'sis_team';
const AU_PATH = '/team';

function au_cookie_secure(): bool
{
    return (bool) cfg('cookie_secure', true);
}

function au_login(string $username, string $password): ?array
{
    $acc = db_one('SELECT * FROM accounts WHERE username = ? COLLATE NOCASE', [trim($username)]);
    // Auch ohne Konto einen Hash prüfen – gleiche Antwortzeit verrät nichts.
    $hash = $acc['pw_hash'] ?? '$2y$10$/ABtKYWnqtISToUl.M.6POsW/.6mOsgJNiFiCRtVN76E2w3vfCGZO';
    $ok = password_verify($password, $hash);
    if (!$acc || !$acc['active'] || !$ok) return null;
    if (password_needs_rehash($acc['pw_hash'], PASSWORD_DEFAULT)) {
        db_run('UPDATE accounts SET pw_hash = ? WHERE id = ?', [password_hash($password, PASSWORD_DEFAULT), $acc['id']]);
    }
    return $acc;
}

function au_start_session(array $acc): void
{
    $tok = token(32);
    $max = 24 * 3600;
    db_insert('INSERT INTO sessions (account_id, token_hash, csrf, created_at, last_seen, expires_at) VALUES (?, ?, ?, ?, ?, ?)',
        [$acc['id'], hash('sha256', $tok), token(24), now_iso(), now_iso(), iso_plus($max)]);
    db_run('UPDATE accounts SET last_login = ? WHERE id = ?', [now_iso(), $acc['id']]);
    setcookie(AU_COOKIE, $tok, [
        'expires' => time() + $max, 'path' => AU_PATH, 'secure' => au_cookie_secure(),
        'httponly' => true, 'samesite' => 'Strict',
    ]);
}

/** Aktuelle Sitzung oder null. Setzt $GLOBALS['sis_session']. */
function au_current(): ?array
{
    if (array_key_exists('sis_account', $GLOBALS)) return $GLOBALS['sis_account'];
    $GLOBALS['sis_account'] = null;
    $tok = $_COOKIE[AU_COOKIE] ?? '';
    if (!$tok) return null;
    $s = db_one('SELECT * FROM sessions WHERE token_hash = ?', [hash('sha256', $tok)]);
    if (!$s) return null;
    $jetzt = time();
    if (strtotime($s['expires_at']) < $jetzt || $jetzt - strtotime($s['last_seen']) > 6 * 3600) {
        db_run('DELETE FROM sessions WHERE id = ?', [$s['id']]);
        return null;
    }
    $acc = db_one('SELECT * FROM accounts WHERE id = ? AND active = 1', [$s['account_id']]);
    if (!$acc) return null;
    if ($jetzt - strtotime($s['last_seen']) > 60) db_run('UPDATE sessions SET last_seen = ? WHERE id = ?', [now_iso(), $s['id']]);
    $GLOBALS['sis_session'] = $s;
    $GLOBALS['sis_account'] = $acc;
    return $acc;
}

function au_logout(): void
{
    if (!empty($GLOBALS['sis_session'])) db_run('DELETE FROM sessions WHERE id = ?', [$GLOBALS['sis_session']['id']]);
    setcookie(AU_COOKIE, '', ['expires' => time() - 3600, 'path' => AU_PATH, 'secure' => au_cookie_secure(), 'httponly' => true, 'samesite' => 'Strict']);
}

function au_require(): array
{
    $a = au_current();
    if (!$a) json_fail('unauthenticated', 'Bitte anmelden.', 401);
    return $a;
}

function au_csrf_token(): string
{
    return hmac_hex($GLOBALS['sis_session']['csrf'] ?? '', 'csrf');
}

function au_require_csrf(): void
{
    if (in_array(req_method(), ['GET', 'HEAD', 'OPTIONS'], true)) return;
    $sent = (string) ($_SERVER['HTTP_X_CSRF_TOKEN'] ?? '');
    if ($sent === '' || !hash_equals(au_csrf_token(), $sent)) json_fail('csrf', 'Sicherheits-Token ungültig. Seite neu laden.', 403);
}

function au_is($acc, string ...$rollen): bool
{
    return $acc && in_array($acc['role'], $rollen, true);
}

/** Darf dieses Konto dieses Event sehen? */
function au_can_event(array $acc, int $eventId): bool
{
    if (in_array($acc['role'], ['owner', 'admin'], true)) return true;
    return (bool) db_val('SELECT 1 FROM event_access WHERE event_id = ? AND account_id = ?', [$eventId, $acc['id']]);
}

function au_actor(array $acc): string
{
    return ($acc['display_name'] ?: $acc['username']) . ' (web)';
}

function au_create_account(string $username, string $password, string $display, string $role, bool $mustChange = true): int
{
    $u = trim($username);
    if (!preg_match('/^[a-zA-Z0-9._-]{3,40}$/', $u)) throw new InvalidArgumentException('Benutzername: 3–40 Zeichen, nur a–z 0–9 . _ -');
    if (mb_strlen($password) < 10) throw new InvalidArgumentException('Passwort: mindestens 10 Zeichen.');
    if (!in_array($role, ['owner', 'admin', 'crew'], true)) throw new InvalidArgumentException('Unbekannte Rolle.');
    if (db_val('SELECT 1 FROM accounts WHERE username = ? COLLATE NOCASE', [$u])) throw new InvalidArgumentException('Benutzername ist schon vergeben.');
    return db_insert('INSERT INTO accounts (username, display_name, pw_hash, role, active, must_change, created_at) VALUES (?, ?, ?, ?, 1, ?, ?)',
        [$u, $display ?: $u, password_hash($password, PASSWORD_DEFAULT), $role, $mustChange ? 1 : 0, now_iso()]);
}

function au_set_password(int $id, string $password, bool $mustChange = false): void
{
    if (mb_strlen($password) < 10) throw new InvalidArgumentException('Passwort: mindestens 10 Zeichen.');
    db_run('UPDATE accounts SET pw_hash = ?, must_change = ? WHERE id = ?', [password_hash($password, PASSWORD_DEFAULT), $mustChange ? 1 : 0, $id]);
    db_run('DELETE FROM sessions WHERE account_id = ?', [$id]);
}

/* ---------------------------------------------------------- Manager-Token */
function au_manager(): void
{
    $h = (string) ($_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '');
    // Manche Hoster reichen den Authorization-Header nicht durch – Ersatzheader.
    if ($h === '' && !empty($_SERVER['HTTP_X_SIS_TOKEN'])) $h = 'Bearer ' . $_SERVER['HTTP_X_SIS_TOKEN'];
    if (!preg_match('/^Bearer\s+(\S+)$/', $h, $m)) json_fail('unauthenticated', 'Manager-Schlüssel fehlt.', 401);
    $soll = (string) cfg('manager_token_hash', '');
    if ($soll === '' || !hash_equals($soll, hash('sha256', $m[1]))) {
        // Langsam machen gegen Durchprobieren
        usleep(300000);
        json_fail('unauthenticated', 'Manager-Schlüssel ungültig.', 401);
    }
}

/* ---------------------------------------------------------- Zwei-Faktor (TOTP, RFC 6238)
   Für Authenticator-Apps (Aegis, Google Authenticator, 2FAS …). Das Geheimnis
   liegt verschlüsselt in accounts.totp_enc. Zurücksetzen kann nur der Manager. */
const AU_AAD_TOTP = 'accounts.totp';

function au_b32_enc(string $raw): string
{
    $abc = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
    $bits = '';
    foreach (str_split($raw) as $c) $bits .= str_pad(decbin(ord($c)), 8, '0', STR_PAD_LEFT);
    $out = '';
    foreach (str_split($bits, 5) as $g) $out .= $abc[bindec(str_pad($g, 5, '0'))];
    return $out;
}

function au_b32_dec(string $b32): string
{
    $abc = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
    $bits = '';
    foreach (str_split(strtoupper(preg_replace('/[^A-Za-z2-7]/', '', $b32) ?? '')) as $c) $bits .= str_pad(decbin((int) strpos($abc, $c)), 5, '0', STR_PAD_LEFT);
    $out = '';
    foreach (str_split($bits, 8) as $g) if (strlen($g) === 8) $out .= chr(bindec($g));
    return $out;
}

function au_totp_code(string $geheimRaw, int $schritt): string
{
    $h = hash_hmac('sha1', pack('N2', 0, $schritt), $geheimRaw, true);
    $o = ord($h[19]) & 0xf;
    $n = ((ord($h[$o]) & 0x7f) << 24) | (ord($h[$o + 1]) << 16) | (ord($h[$o + 2]) << 8) | ord($h[$o + 3]);
    return str_pad((string) ($n % 1000000), 6, '0', STR_PAD_LEFT);
}

/** Code prüfen (±30 s Uhr-Abweichung erlaubt). */
function au_totp_ok(string $geheimRaw, string $code): bool
{
    $code = preg_replace('/\D/', '', $code) ?? '';
    if (strlen($code) !== 6) return false;
    $t = intdiv(time(), 30);
    foreach ([-1, 0, 1] as $d) if (hash_equals(au_totp_code($geheimRaw, $t + $d), $code)) return true;
    return false;
}

function au_totp_geheim(array $acc): ?string
{
    if (empty($acc['totp_enc'])) return null;
    return dec((string) $acc['totp_enc'], AU_AAD_TOTP . ':' . $acc['id']);
}
