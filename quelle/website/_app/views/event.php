<?php
declare(strict_types=1);
/** @var array $ev */
$lang = i18n_lang();
$pub = ev_public($ev, $lang);
$lang = $pub['lang'];
$t = i18n_texte($lang);
$site = setting('site');
$aktiv = $ev['status'] === 'active';
$f = $pub['fields'];
// Texte für report.js – als Datenattribut, weil die CSP keine Inline-Skripte erlaubt
$jsTexte = array_filter($t, fn($k) => str_starts_with($k, 'js_'), ARRAY_FILTER_USE_KEY);
$orteOptionen = function () use ($pub, $t): string {
    $o = '<option value="">' . h($t['keine_angabe']) . '</option>';
    foreach ($pub['orte'] as $l) $o .= '<option value="' . h($l['wert']) . '">' . h($l['text']) . '</option>';
    return $o;
};
$frei = ' <span class="optional">' . h($t['freiwillig']) . '</span>';
ob_start();
?>
<div class="event" data-slug="<?= h($ev['slug']) ?>" data-lang="<?= h($lang) ?>" data-t="<?= h(json_encode($jsTexte, JSON_UNESCAPED_UNICODE)) ?>">
  <header class="event-kopf">
    <a class="event-marke" href="/"><?= h($site['name']) ?></a>
    <?php if ($pub['englisch']): ?><a class="sprachwahl" href="?lang=<?= h($t['sprache_andere_code']) ?>" hreflang="<?= h($t['sprache_andere_code']) ?>" lang="<?= h($t['sprache_andere_code']) ?>"><?= h($t['sprache_andere']) ?></a><?php endif; ?>
    <h1 class="event-name"><?= h($ev['name']) ?></h1>
    <?php if ($ev['venue']): ?><p class="event-ort"><?= h($ev['venue']) ?></p><?php endif; ?>
  </header>

  <p class="event-intro"><?= nl2br(h($pub['intro'])) ?></p>
  <?php if ($pub['team_hint']): ?><p class="event-teamhinweis"><?= nl2br(h($pub['team_hint'])) ?></p><?php endif; ?>

  <?php if (!$aktiv): ?>
    <div class="karte karte-hinweis"><p><strong><?= h($t['pausiert']) ?></strong> <?= h($t['pausiert_mehr']) ?></p></div>
  <?php endif; ?>

  <?php if ($pub['emergency']): ?>
  <section class="karte notfall" id="notfallBox">
    <button type="button" class="btn-notfall" id="notfallBtn"><?= h($pub['emergency_label']) ?></button>
    <p class="hinweis-klein"><?= h($pub['emergency_hint']) ?></p>
  </section>

  <section class="karte notfall-frage" id="notfallFrage" hidden>
    <h2><?= h($t['notfall_frage']) ?></h2>
    <p class="hinweis-klein"><?= h($t['notfall_info']) ?></p>
    <label for="nfText"><?= h($t['notfall_was']) ?><?= $frei ?></label>
    <textarea id="nfText" rows="2" maxlength="500" placeholder="<?= h($t['notfall_was_ph']) ?>"></textarea>
    <?php if ($pub['orte']): ?>
    <label for="nfOrt"><?= h($t['notfall_wo']) ?><?= $frei ?></label>
    <select id="nfOrt"><?= $orteOptionen() ?></select>
    <?php endif; ?>
    <div class="reihe">
      <button type="button" class="btn" id="nfAbbruch"><?= h($t['abbrechen']) ?></button>
      <button type="button" class="btn-notfall" id="nfSenden"><?= h($t['notfall_senden']) ?></button>
    </div>
  </section>
  <?php endif; ?>

  <?php if ($aktiv): ?>
  <form class="karte meldeform" id="form" autocomplete="off" novalidate>
    <input type="hidden" name="formToken" id="formToken" value="">
    <input type="hidden" name="lang" value="<?= h($lang) ?>">
    <div class="hp" aria-hidden="true">
      <label for="website">Website</label><input type="text" id="website" name="website" tabindex="-1" autocomplete="off">
      <label for="email_confirm">E-Mail</label><input type="text" id="email_confirm" name="email_confirm" tabindex="-1" autocomplete="off">
    </div>

    <div class="feld">
      <label for="message"><?= h($t['was']) ?> <span class="pflicht" aria-hidden="true">*</span></label>
      <textarea id="message" name="message" rows="6" maxlength="8000" required aria-required="true" placeholder="<?= h($t['was_ph']) ?>"></textarea>
    </div>

    <?php if ($f['location'] && $pub['orte']): ?>
    <div class="feld">
      <label for="location"><?= h($t['wo']) ?></label>
      <select id="location" name="location"><?= $orteOptionen() ?></select>
    </div>
    <?php endif; ?>
    <?php if ($f['location_free']): ?>
    <div class="feld">
      <label for="location_free"><?= h($t['ort_genauer']) ?><?= $frei ?></label>
      <input type="text" id="location_free" name="location_free" maxlength="120" placeholder="<?= h($t['ort_genauer_ph']) ?>">
    </div>
    <?php endif; ?>
    <?php if ($f['when']): ?>
    <div class="feld">
      <label for="when"><?= h($t['wann']) ?><?= $frei ?></label>
      <input type="text" id="when" name="when" maxlength="200" placeholder="<?= h($t['wann_ph']) ?>">
    </div>
    <?php endif; ?>
    <?php if ($f['person']): ?>
    <div class="feld">
      <label for="person"><?= h($t['person']) ?><?= $frei ?></label>
      <textarea id="person" name="person" rows="3" maxlength="3000" placeholder="<?= h($t['person_ph']) ?>"></textarea>
    </div>
    <?php endif; ?>
    <?php if ($pub['max_photos'] > 0): ?>
    <div class="feld">
      <label for="photos"><?= h($t['foto']) ?> <span class="optional"><?= h($t['foto_bis']) ?> <?= (int) $pub['max_photos'] ?></span></label>
      <input type="file" id="photos" accept="image/*" multiple data-max="<?= (int) $pub['max_photos'] ?>" aria-describedby="fotoInfo">
      <p class="hinweis-klein" id="fotoInfo"><?= h($t['foto_info']) ?></p>
      <ul class="dateiliste" id="fotoliste" aria-live="polite"></ul>
    </div>
    <?php endif; ?>

    <p class="fehler" id="fehler" role="alert" hidden></p>
    <button type="submit" class="btn btn-primary btn-gross" id="senden"><?= h($t['absenden']) ?></button>
    <p class="hinweis-klein mitte"><?= h($t['datenschutz_kurz']) ?></p>
  </form>
  <?php endif; ?>

  <section class="karte karte-ok" id="fertig" hidden tabindex="-1" aria-live="polite">
    <h2 id="fertigTitel"><?= h($pub['thanks']) ?></h2>
    <p class="notruf-status" id="notrufStatus" hidden></p>
    <p class="hinweis-klein"><?= h($t['kennung']) ?></p>
    <p class="kennung" id="kennung"></p>
    <div id="rueckfrage" hidden>
      <p><strong><?= h($t['link_titel']) ?></strong> – <?= h($t['link_text']) ?></p>
      <p class="link-box"><a id="rueckfrageLink" href="#"></a></p>
      <button type="button" class="btn" id="linkKopieren"><?= h($t['link_kopieren']) ?></button>
    </div>
    <p id="nachreichen" hidden><a class="btn" id="nachreichenLink" href="#"><?= h($t['js_nachreichen']) ?></a></p>
    <button type="button" class="btn" id="nochmal"><?= h($t['nochmal']) ?></button>
  </section>

  <?= pg_sponsors_html('event') ?>

  <footer class="event-fuss">
    <a href="/datenschutz"><?= h($t['datenschutz']) ?></a> · <a href="/impressum"><?= h($t['impressum']) ?></a>
  </footer>
</div>
<?php
$html = (string) ob_get_clean();
pg_render($html, [
    'title' => $ev['name'], 'header' => false, 'footer' => false, 'robots' => 'noindex,nofollow', 'lang' => $lang,
    'body_class' => 'seite seite-event', 'scripts' => ['/assets/js/report.js?v=' . SIS_VERSION], 'platz' => 'event',
]);
