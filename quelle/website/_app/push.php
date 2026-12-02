<?php
declare(strict_types=1);
/*
 * Web Push ohne Fremdbibliothek und ohne Firebase.
 *
 * - Nutzlast-Verschlüsselung nach RFC 8291 (aes128gcm) mit OpenSSL (ECDH P-256,
 *   HKDF, AES-128-GCM) – alles in PHP eingebaut.
 * - Absender-Nachweis per VAPID (RFC 8292): ES256-signiertes JWT.
 * - Versand parallel per curl_multi.
 * Abos liegen verschlüsselt in push_subs; indiziert wird nur ein Hash des
 * Endpunkts. 404/410 vom Push-Dienst = Abo abgelaufen -> wird gelöscht.
 */

const WP_AAD = 'push_subs.sub';

function wp_enabled(): bool
{
    return (bool) cfg('vapid_public') && (bool) cfg('vapid_private_pem');
}

function wp_save_sub(int $accountId, array $sub): void
{
    $ep = (string) ($sub['endpoint'] ?? '');
    $p256 = (string) ($sub['keys']['p256dh'] ?? '');
    $auth = (string) ($sub['keys']['auth'] ?? '');
    if (!preg_match('#^https?://#', $ep) || strlen(b64u_dec($p256)) !== 65 || strlen(b64u_dec($auth)) !== 16) {
        throw new InvalidArgumentException('Ungültiges Push-Abo');
    }
    $json = json_encode(['endpoint' => $ep, 'keys' => ['p256dh' => $p256, 'auth' => $auth]]);
    db_run('INSERT INTO push_subs (account_id, endpoint_hash, sub_enc, created_at, fails) VALUES (?, ?, ?, ?, 0)
            ON CONFLICT(endpoint_hash) DO UPDATE SET account_id = excluded.account_id, sub_enc = excluded.sub_enc, fails = 0',
        [$accountId, hash('sha256', $ep), enc($json, WP_AAD), now_iso()]);
}

function wp_remove_sub(string $endpoint): void
{
    db_run('DELETE FROM push_subs WHERE endpoint_hash = ?', [hash('sha256', $endpoint)]);
}

function wp_count(int $accountId): int
{
    return (int) db_val('SELECT COUNT(*) FROM push_subs WHERE account_id = ?', [$accountId]);
}

function wp_pub_pem(string $raw65): string
{
    $der = hex2bin('3059301306072a8648ce3d020106082a8648ce3d030107034200') . $raw65;
    return "-----BEGIN PUBLIC KEY-----\n" . chunk_split(base64_encode($der), 64, "\n") . "-----END PUBLIC KEY-----\n";
}

/** RFC 8291: verschlüsselt die Nutzlast für genau dieses Abo. */
function wp_encrypt(string $payload, string $uaPubB64u, string $authB64u): string
{
    $uaPub = b64u_dec($uaPubB64u);
    $auth = b64u_dec($authB64u);
    $opt = ['curve_name' => 'prime256v1', 'private_key_type' => OPENSSL_KEYTYPE_EC];
    $eph = @openssl_pkey_new($opt);
    // Manche PHP-Builds finden keine openssl.cnf – dann die mitgelieferte nehmen
    if (!$eph) $eph = openssl_pkey_new($opt + ['config' => SIS_APP . '/openssl.cnf']);
    if (!$eph) throw new RuntimeException('EC-Schlüssel nicht erzeugbar: ' . openssl_error_string());
    $d = openssl_pkey_get_details($eph);
    $asPub = "\x04" . str_pad($d['ec']['x'], 32, "\0", STR_PAD_LEFT) . str_pad($d['ec']['y'], 32, "\0", STR_PAD_LEFT);
    $uaKey = openssl_pkey_get_public(wp_pub_pem($uaPub));
    if (!$uaKey) throw new RuntimeException('Abo-Schlüssel ungültig');
    $shared = openssl_pkey_derive($uaKey, $eph);
    if ($shared === false || strlen($shared) !== 32) throw new RuntimeException('ECDH fehlgeschlagen');
    $salt = random_bytes(16);
    $ikm = hash_hkdf('sha256', $shared, 32, "WebPush: info\0" . $uaPub . $asPub, $auth);
    $cek = hash_hkdf('sha256', $ikm, 16, "Content-Encoding: aes128gcm\0", $salt);
    $nonce = hash_hkdf('sha256', $ikm, 12, "Content-Encoding: nonce\0", $salt);
    $tag = '';
    $ct = openssl_encrypt($payload . "\x02", 'aes-128-gcm', $cek, OPENSSL_RAW_DATA, $nonce, $tag, '', 16);
    if ($ct === false) throw new RuntimeException('Verschlüsselung fehlgeschlagen');
    return $salt . pack('N', 4096) . chr(65) . $asPub . $ct . $tag;
}

/** DER-Signatur (SEQUENCE{r,s}) -> 64 Byte r||s für JWT/ES256. */
function wp_der_to_raw(string $der): string
{
    $pos = 2;
    if (ord($der[1]) & 0x80) $pos += ord($der[1]) & 0x7f;
    $teile = [];
    for ($i = 0; $i < 2; $i++) {
        if (ord($der[$pos]) !== 0x02) throw new RuntimeException('Signaturformat');
        $len = ord($der[$pos + 1]);
        $int = substr($der, $pos + 2, $len);
        $int = ltrim($int, "\0");
        $teile[] = str_pad($int, 32, "\0", STR_PAD_LEFT);
        $pos += 2 + $len;
    }
    return $teile[0] . $teile[1];
}

function wp_vapid_header(string $endpoint): string
{
    $u = parse_url($endpoint);
    $aud = $u['scheme'] . '://' . $u['host'] . (isset($u['port']) ? ':' . $u['port'] : '');
    $kopf = b64u_enc(json_encode(['typ' => 'JWT', 'alg' => 'ES256']));
    $daten = b64u_enc(json_encode(['aud' => $aud, 'exp' => time() + 12 * 3600, 'sub' => (string) cfg('vapid_subject', 'mailto:kontakt@example.org')]));
    $sig = '';
    if (!openssl_sign($kopf . '.' . $daten, $sig, (string) cfg('vapid_private_pem'), OPENSSL_ALGO_SHA256)) {
        throw new RuntimeException('VAPID-Signatur fehlgeschlagen');
    }
    return 'vapid t=' . $kopf . '.' . $daten . '.' . b64u_enc(wp_der_to_raw($sig)) . ', k=' . cfg('vapid_public');
}

/**
 * @param int[]|string $accountIds  Liste oder 'all'
 * @param array $payload  title, body, url, tag, urgency ('high'), emergency
 */
function wp_send($accountIds, array $payload): array
{
    if (!wp_enabled()) return ['sent' => 0, 'failed' => 0, 'skipped' => 'nicht eingerichtet'];
    if ($accountIds === 'all') $rows = db_all('SELECT * FROM push_subs');
    elseif (!$accountIds) return ['sent' => 0, 'failed' => 0];
    else {
        $ids = array_values(array_unique(array_map('intval', $accountIds)));
        $rows = db_all('SELECT * FROM push_subs WHERE account_id IN (' . implode(',', array_fill(0, count($ids), '?')) . ')', $ids);
    }
    if (!$rows) return ['sent' => 0, 'failed' => 0];

    $body = json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    $hoch = ($payload['urgency'] ?? '') === 'high';
    $mh = curl_multi_init();
    $jobs = [];
    foreach ($rows as $r) {
        $sub = json_decode((string) dec($r['sub_enc'], WP_AAD, ''), true);
        if (!$sub) continue;
        try {
            $data = wp_encrypt($body, $sub['keys']['p256dh'], $sub['keys']['auth']);
            $ch = curl_init($sub['endpoint']);
            curl_setopt_array($ch, [
                CURLOPT_POST => true,
                CURLOPT_POSTFIELDS => $data,
                CURLOPT_RETURNTRANSFER => true,
                CURLOPT_TIMEOUT => 10,
                CURLOPT_HTTPHEADER => [
                    'Authorization: ' . wp_vapid_header($sub['endpoint']),
                    'Content-Encoding: aes128gcm',
                    'Content-Type: application/octet-stream',
                    'TTL: ' . ($hoch ? 3600 : 86400),
                    'Urgency: ' . ($hoch ? 'high' : 'normal'),
                ],
            ]);
            curl_multi_add_handle($mh, $ch);
            $jobs[] = [$ch, $r];
        } catch (Throwable $e) {
            error_log('[push] ' . $e->getMessage());
        }
    }
    do {
        $st = curl_multi_exec($mh, $laufend);
        if ($laufend) curl_multi_select($mh, 1.0);
    } while ($laufend && $st === CURLM_OK);

    $sent = 0; $failed = 0;
    foreach ($jobs as [$ch, $r]) {
        $code = (int) curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
        if ($code >= 200 && $code < 300) {
            $sent++;
            db_run('UPDATE push_subs SET last_ok = ?, fails = 0 WHERE id = ?', [now_iso(), $r['id']]);
        } else {
            $failed++;
            if ($code === 404 || $code === 410) db_run('DELETE FROM push_subs WHERE id = ?', [$r['id']]);
            else db_run('UPDATE push_subs SET fails = fails + 1 WHERE id = ?', [$r['id']]);
        }
        curl_multi_remove_handle($mh, $ch);
        curl_close($ch);
    }
    curl_multi_close($mh);
    return ['sent' => $sent, 'failed' => $failed];
}
