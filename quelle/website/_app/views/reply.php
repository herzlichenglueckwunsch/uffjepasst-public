<?php
declare(strict_types=1);
/** @var array $ev */
$site = setting('site');
$lang = i18n_lang();
$t = i18n_texte($lang);
$jsTexte = array_filter($t, fn($k) => str_starts_with($k, 'r_') || str_starts_with($k, 'st_') || in_array($k, ['du', 'team'], true), ARRAY_FILTER_USE_KEY);
ob_start();
?>
<div class="event antwortseite" data-lang="<?= h($lang) ?>" data-t="<?= h(json_encode($jsTexte, JSON_UNESCAPED_UNICODE)) ?>">
  <header class="event-kopf">
    <a class="event-marke" href="/"><?= h($site['name']) ?></a>
    <h1 class="event-name"><?= h($t['r_titel']) ?></h1>
    <p class="event-ort"><?= h($ev['name']) ?></p>
  </header>
  <section class="karte" id="faden" data-token="">
    <p class="hinweis-klein" id="fadenStatus" aria-live="polite"><?= h($t['r_laedt']) ?></p>
    <div class="faden" id="nachrichten" aria-live="polite"></div>
    <form id="antwortForm" hidden>
      <label for="antwort"><?= h($t['r_nachricht']) ?></label>
      <textarea id="antwort" rows="3" maxlength="4000" placeholder="<?= h($t['r_ph']) ?>"></textarea>
      <p class="fehler" id="fehler" role="alert" hidden></p>
      <button type="submit" class="btn btn-primary" id="senden"><?= h($t['r_senden']) ?></button>
    </form>
  </section>
  <p class="hinweis-klein mitte"><?= h($t['r_privat']) ?></p>
  <footer class="event-fuss"><a href="/datenschutz"><?= h($t['datenschutz']) ?></a> · <a href="/impressum"><?= h($t['impressum']) ?></a></footer>
</div>
<?php
pg_render((string) ob_get_clean(), [
    'title' => $t['r_titel'], 'header' => false, 'footer' => false, 'robots' => 'noindex,nofollow', 'lang' => $lang,
    'body_class' => 'seite seite-event', 'scripts' => ['/assets/js/reply.js?v=' . SIS_VERSION], 'platz' => 'none',
]);
