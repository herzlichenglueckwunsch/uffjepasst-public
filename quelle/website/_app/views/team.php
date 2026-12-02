<?php
declare(strict_types=1);
// Hülle für den Team-Bereich. Inhalt baut assets/js/team.js.
send_security_headers();
header('Content-Type: text/html; charset=utf-8');
header('Cache-Control: no-cache');
$site = setting('site');
$v = SIS_VERSION;
$i = array_merge(['apple' => '/assets/icons/apple-touch-icon.png'], array_filter((array) (setting('icons') ?: [])));
?><!doctype html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title><?= h($site['name']) ?> · Team</title>
<meta name="robots" content="noindex,nofollow">
<meta name="referrer" content="no-referrer">
<meta name="color-scheme" content="dark light">
<meta name="theme-color" content="#111111">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<meta name="apple-mobile-web-app-title" content="Awareness">
<link rel="manifest" href="/team/manifest.webmanifest">
<?= pg_icons_html() ?>
<link rel="stylesheet" href="/assets/css/site.css?v=<?= $v ?>">
<link rel="stylesheet" href="/theme.css?v=<?= pg_theme_version() ?>">
<link rel="stylesheet" href="/assets/css/team.css?v=<?= $v ?>">
</head>
<body class="team">
<div id="app" class="team-app" data-site="<?= h($site['name']) ?>">
  <div class="team-laden">Wird geladen …</div>
</div>
<div id="toast" class="toast" role="status" hidden></div>
<noscript><p class="karte">Der Team-Bereich braucht JavaScript.</p></noscript>
<script src="/assets/js/qrcode.js?v=<?= $v ?>" defer></script>
<script src="/assets/js/team.js?v=<?= $v ?>" defer></script>
</body>
</html>
