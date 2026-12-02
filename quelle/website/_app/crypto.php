<?php
declare(strict_types=1);
/*
 * Verschlüsselung sensibler Felder (Meldungstexte, Telefonnummern, Fotos,
 * Push-Abos, Zugangsdaten für SMS-Dienste).
 *
 * Verfahren: XChaCha20-Poly1305 (libsodium), Format "x1." . base64(nonce24 . ct).
 *            Fehlt die PHP-Erweiterung sodium (bei manchen Hostern abgeschaltet),
 *            AES-256-GCM über OpenSSL, Format "x2." . base64(nonce12 . tag16 . ct).
 *            Beide Formate werden immer gelesen, sofern das Verfahren da ist.
 * AAD:       Kontext wie "reports.message" – ein Wert lässt sich so nicht
 *            unbemerkt in ein anderes Feld kopieren.
 * Schlüssel: enc_key aus _data/config.php (32 Byte). enc_key_old (optional) wird
 *            beim Entschlüsseln zusätzlich probiert (Schlüsselwechsel).
 */

const CR_KEYLEN = 32;

function cr_sodium(): bool
{
    return function_exists('sodium_crypto_aead_xchacha20poly1305_ietf_encrypt');
}

/** Welches Verfahren beim Verschlüsseln benutzt wird (für die Prüfung im Manager). */
function cr_verfahren(): string
{
    if (cr_sodium()) return 'sodium';
    return in_array('aes-256-gcm', openssl_get_cipher_methods(), true) ? 'openssl' : 'keins';
}

function cr_keys(): array
{
    static $keys = null;
    if ($keys !== null) return $keys;
    $keys = [];
    foreach (['enc_key', 'enc_key_old'] as $k) {
        $v = cfg($k);
        if (!$v) continue;
        $b = base64_decode((string) $v, true);
        if ($b !== false && strlen($b) === CR_KEYLEN) $keys[] = $b;
    }
    if (!$keys) throw new RuntimeException('Schlüssel fehlt (enc_key in _data/config.php)');
    return $keys;
}

/** Roh verschlüsseln: liefert [Kennung, Bytes]. */
function cr_seal(string $plain, string $aad): array
{
    $key = cr_keys()[0];
    if (cr_sodium()) {
        $nonce = random_bytes(24);
        return ['1', $nonce . sodium_crypto_aead_xchacha20poly1305_ietf_encrypt($plain, $aad, $nonce, $key)];
    }
    $nonce = random_bytes(12);
    $tag = '';
    $ct = openssl_encrypt($plain, 'aes-256-gcm', $key, OPENSSL_RAW_DATA, $nonce, $tag, $aad, 16);
    if ($ct === false) throw new RuntimeException('Verschlüsselung nicht möglich (weder sodium noch OpenSSL/AES-GCM).');
    return ['2', $nonce . $tag . $ct];
}

function cr_open(string $art, string $raw, string $aad): ?string
{
    foreach (cr_keys() as $key) {
        if ($art === '1') {
            if (!cr_sodium() || strlen($raw) < 40) return null;
            $p = sodium_crypto_aead_xchacha20poly1305_ietf_decrypt(substr($raw, 24), $aad, substr($raw, 0, 24), $key);
        } elseif ($art === '2') {
            if (strlen($raw) < 28) return null;
            $p = openssl_decrypt(substr($raw, 28), 'aes-256-gcm', $key, OPENSSL_RAW_DATA, substr($raw, 0, 12), substr($raw, 12, 16), $aad);
        } else return null;
        if ($p !== false) return $p;
    }
    return null;
}

function enc(?string $plain, string $aad = ''): ?string
{
    if ($plain === null || $plain === '') return null;
    [$art, $raw] = cr_seal($plain, $aad);
    return 'x' . $art . '.' . base64_encode($raw);
}

function dec(?string $stored, string $aad = '', ?string $fallback = null): ?string
{
    if ($stored === null || $stored === '') return null;
    if (!preg_match('/^x([12])\./', $stored, $m)) return $fallback;
    $raw = base64_decode(substr($stored, 3), true);
    if ($raw === false) return $fallback;
    return cr_open($m[1], $raw, $aad) ?? $fallback;
}

/** Binärdaten (Fotos): Magic-Bytes "SIS2" (sodium) bzw. "SIS3" (OpenSSL) vorn. */
function enc_bin(string $buf, string $aad): string
{
    [$art, $raw] = cr_seal($buf, $aad);
    return ($art === '1' ? 'SIS2' : 'SIS3') . $raw;
}

function dec_bin(string $blob, string $aad): ?string
{
    $kopf = substr($blob, 0, 4);
    if ($kopf !== 'SIS2' && $kopf !== 'SIS3') return null;
    return cr_open($kopf === 'SIS2' ? '1' : '2', substr($blob, 4), $aad);
}

function hmac_hex(string $value, string $context = ''): string
{
    return hash_hmac('sha256', $context . '|' . $value, (string) cfg('hmac_key', 'dev'));
}

function token(int $bytes = 32): string
{
    return rtrim(strtr(base64_encode(random_bytes($bytes)), '+/', '-_'), '=');
}

function b64u_enc(string $s): string
{
    return rtrim(strtr(base64_encode($s), '+/', '-_'), '=');
}

function b64u_dec(string $s): string
{
    return (string) base64_decode(strtr($s, '-_', '+/') . str_repeat('=', (4 - strlen($s) % 4) % 4));
}
