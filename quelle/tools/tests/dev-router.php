<?php
// Router für den eingebauten PHP-Server (nur lokale Tests).
// Ahmt die .htaccess nach: _app/_data gesperrt, echte Dateien direkt, sonst index.php.
$root = $_SERVER['DOCUMENT_ROOT'];
$pfad = rawurldecode((string) parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH));
if (preg_match('#^/_(app|data)(/|$)#', $pfad)) { http_response_code(403); echo 'Forbidden'; return true; }
if (preg_match('#^/assets/media/.+\.(php|phtml|phar)$#i', $pfad)) { http_response_code(403); echo 'Forbidden'; return true; }
if ($pfad !== '/' && is_file($root . $pfad)) return false;
require $root . '/index.php';
