<?php
declare(strict_types=1);
/*
 * safespaceforall / sicherissicher – Grundgerüst.
 *
 * Läuft auf jedem normalen PHP-Webspace (Hostinger & Co.): PHP 8.1+, SQLite,
 * keine Datenbank-Einrichtung, kein Composer, kein Cronjob nötig.
 *
 * Ordner:
 *   _app/    Programmcode (per .htaccess gesperrt)
 *   _data/   config.php (Schlüssel), sis.sqlite, Fotos (gesperrt)
 *   assets/  CSS, JS, Schriften, Icons, hochgeladene Medien
 */

define('SIS_ROOT', dirname(__DIR__));
define('SIS_APP', __DIR__);
define('SIS_DATA', SIS_ROOT . '/_data');
define('SIS_VERSION', '2.3.0');

error_reporting(E_ALL);
ini_set('display_errors', '0');
ini_set('log_errors', '1');

require SIS_APP . '/util.php';
require SIS_APP . '/crypto.php';
require SIS_APP . '/db.php';
require SIS_APP . '/settings.php';
require SIS_APP . '/auth.php';
require SIS_APP . '/ratelimit.php';
require SIS_APP . '/stats.php';
require SIS_APP . '/push.php';
require SIS_APP . '/sms.php';
require SIS_APP . '/alarm.php';
require SIS_APP . '/mail.php';
require SIS_APP . '/i18n.php';
require SIS_APP . '/events.php';
require SIS_APP . '/reports.php';
require SIS_APP . '/pages.php';
require SIS_APP . '/maintenance.php';

/** Konfiguration aus _data/config.php (vom Manager bei der Installation erzeugt). */
function cfg(?string $key = null, $default = null)
{
    static $cfg = null;
    if ($cfg === null) {
        $f = SIS_DATA . '/config.php';
        $cfg = is_file($f) ? (require $f) : [];
        if (!is_array($cfg)) $cfg = [];
        // Nur für automatische Tests: zweite Datei überschreibt Einzelwerte
        $t = getenv('SIS_TEST_CONFIG');
        if ($t && is_file($t)) $cfg = array_merge($cfg, require $t);
    }
    if ($key === null) return $cfg;
    return $cfg[$key] ?? $default;
}

function sis_installed(): bool
{
    return (bool) cfg('enc_key') && (bool) cfg('manager_token_hash');
}

function base_url(): string
{
    $b = rtrim((string) cfg('base_url', ''), '/');
    if ($b !== '') return $b;
    $https = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https');
    return ($https ? 'https' : 'http') . '://' . ($_SERVER['HTTP_HOST'] ?? 'localhost');
}
