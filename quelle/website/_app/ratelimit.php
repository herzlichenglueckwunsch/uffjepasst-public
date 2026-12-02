<?php
declare(strict_types=1);
/*
 * Rate-Limit ohne IP-Speicherung.
 *
 * Bucket = HMAC(Stunden-Salz, IP). Das Salz wird stündlich neu gewürfelt und
 * das alte gelöscht – danach lässt sich aus keinem Bucket mehr eine IP
 * zurückrechnen, auch nicht mit dem Server-Schlüssel. Nebenwirkung: zur
 * vollen Stunde starten alle Zähler neu. Gewollt – lieber eine Meldung zu
 * viel durchlassen als eine echte blockieren.
 */

function rl_salt(): string
{
    $stunde = gmdate('YmdH');
    $s = setting_raw('_rl_salt');
    if (!$s || ($s['h'] ?? '') !== $stunde) {
        $s = ['h' => $stunde, 's' => bin2hex(random_bytes(32))];
        db_run('INSERT INTO settings (k, v, updated_at) VALUES (?, ?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v, updated_at = excluded.updated_at',
            ['_rl_salt', json_encode($s), now_iso()]);
        db_run('DELETE FROM ratelimit WHERE reset_at < ?', [time()]);
    }
    return $s['s'];
}

function rl_bucket(string $scope, ?string $key = null): string
{
    $key ??= client_ip();
    return $scope . ':' . hash_hmac('sha256', $key, rl_salt());
}

/** true = erlaubt. */
function rl_hit(string $scope, int $max, int $fensterSek, ?string $key = null): bool
{
    $b = rl_bucket($scope, $key);
    $jetzt = time();
    $r = db_one('SELECT n, reset_at FROM ratelimit WHERE bucket = ?', [$b]);
    if (!$r || $r['reset_at'] < $jetzt) {
        db_run('INSERT INTO ratelimit (bucket, n, reset_at) VALUES (?, 1, ?) ON CONFLICT(bucket) DO UPDATE SET n = 1, reset_at = excluded.reset_at', [$b, $jetzt + $fensterSek]);
        return true;
    }
    db_run('UPDATE ratelimit SET n = n + 1 WHERE bucket = ?', [$b]);
    return ((int) $r['n'] + 1) <= $max;
}

function rl_reset(string $scope, ?string $key = null): void
{
    db_run('DELETE FROM ratelimit WHERE bucket = ?', [rl_bucket($scope, $key)]);
}

function rl_guard(string $scope, int $max, int $fensterSek, ?string $key = null): void
{
    if (!rl_hit($scope, $max, $fensterSek, $key)) {
        header('Retry-After: ' . $fensterSek);
        json_fail('rate_limited', 'Zu viele Anfragen in kurzer Zeit. Bitte kurz warten.', 429);
    }
}

/** Interne Werte (mit "_" vorn), die nicht in settings_defaults stehen. */
function setting_raw(string $key): ?array
{
    $v = db_val('SELECT v FROM settings WHERE k = ?', [$key]);
    $d = $v === null ? null : json_decode((string) $v, true);
    return is_array($d) ? $d : null;
}

function setting_raw_save(string $key, array $value): void
{
    db_run('INSERT INTO settings (k, v, updated_at) VALUES (?, ?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v, updated_at = excluded.updated_at',
        [$key, json_encode($value), now_iso()]);
}
