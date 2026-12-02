/* Seitenbaukasten: Bausteine (JSON) -> HTML für die Website.
   Läuft im Manager-Kern (beim Veröffentlichen) und in der Oberfläche (Vorschau).
   Erzeugt nur Klassen, keine style-Attribute – die strenge CSP der Website
   verwirft Inline-Stile. Seiten-eigene Feinheiten landen als Seiten-CSS. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SisBlocks = factory();
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
  }
  function sicherLink(u) {
    u = String(u || '').trim();
    if (!u) return '';
    if (/^(https?:|mailto:|tel:|\/|#)/i.test(u)) return u;
    if (/^[a-z0-9.-]+\.[a-z]{2,}(\/|$)/i.test(u)) return 'https://' + u;
    return '';
  }

  /* Mini-Markdown: Absätze, ## Überschriften, - Listen, 1. Listen, **fett**, *kursiv*, [Text](Link) */
  function inline(t) {
    var s = esc(t);
    s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, function (_, text, url) {
      var u = sicherLink(url.replace(/&amp;/g, '&'));
      if (!u) return text;
      var extern = /^https?:/i.test(u);
      return '<a href="' + esc(u) + '"' + (extern ? ' rel="noopener" target="_blank"' : '') + '>' + text + '</a>';
    });
    s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    s = s.replace(/(^|[\s(])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>');
    return s;
  }
  function markdown(text) {
    var zeilen = String(text || '').replace(/\r\n/g, '\n').split('\n');
    var out = [], absatz = [], liste = null;
    function schliesse() {
      if (absatz.length) { out.push('<p>' + absatz.map(inline).join('<br>') + '</p>'); absatz = []; }
      if (liste) { out.push('<' + liste.tag + '>' + liste.items.map(function (i) { return '<li>' + inline(i) + '</li>'; }).join('') + '</' + liste.tag + '>'); liste = null; }
    }
    zeilen.forEach(function (z) {
      var m;
      if (!z.trim()) { schliesse(); return; }
      if ((m = z.match(/^(#{2,4})\s+(.*)$/))) { schliesse(); var n = Math.min(4, m[1].length); out.push('<h' + n + '>' + inline(m[2]) + '</h' + n + '>'); return; }
      if ((m = z.match(/^\s*[-•]\s+(.*)$/))) { if (absatz.length) schliesse(); if (!liste || liste.tag !== 'ul') { schliesse(); liste = { tag: 'ul', items: [] }; } liste.items.push(m[1]); return; }
      if ((m = z.match(/^\s*\d+[.)]\s+(.*)$/))) { if (absatz.length) schliesse(); if (!liste || liste.tag !== 'ol') { schliesse(); liste = { tag: 'ol', items: [] }; } liste.items.push(m[1]); return; }
      if (liste) schliesse();
      absatz.push(z);
    });
    schliesse();
    return out.join('');
  }

  /* ---------------------------------------------------------- Bausteine */
  var STIL = [
    { key: 'ton', label: 'Hintergrund', art: 'select', optionen: [['keiner', 'normal'], ['flaeche', 'Fläche'], ['akzent', 'Akzentfarbe'], ['dunkel', 'umgekehrt']] },
    { key: 'ausr', label: 'Ausrichtung', art: 'select', optionen: [['links', 'links'], ['mitte', 'mittig']] },
  ];
  var KNOPF = { key: 'knoepfe', label: 'Knöpfe', art: 'liste', felder: [
    { key: 'text', label: 'Beschriftung', art: 'text' }, { key: 'link', label: 'Link', art: 'link' },
    { key: 'art', label: 'Art', art: 'select', optionen: [['primary', 'hervorgehoben'], ['normal', 'umrandet']] }] };

  var TYPEN = {
    hero: { name: 'Aufmacher', beschreibung: 'Große Überschrift oben auf der Seite', felder: [
      { key: 'eyebrow', label: 'Kleine Zeile darüber', art: 'text' },
      { key: 'titel', label: 'Überschrift', art: 'text' },
      { key: 'text', label: 'Text', art: 'markdown' },
      KNOPF,
      { key: 'codeFeld', label: 'Event-Code-Feld anzeigen', art: 'bool' },
      { key: 'bild', label: 'Bild darunter', art: 'bild' }] },
    text: { name: 'Text', beschreibung: 'Überschrift und Fließtext', felder: [
      { key: 'titel', label: 'Überschrift', art: 'text' }, { key: 'text', label: 'Text', art: 'markdown' }] },
    karten: { name: 'Karten', beschreibung: 'Mehrere Punkte nebeneinander', felder: [
      { key: 'titel', label: 'Überschrift', art: 'text' }, { key: 'text', label: 'Einleitung', art: 'markdown' },
      { key: 'items', label: 'Karten', art: 'liste', felder: [{ key: 'symbol', label: 'Symbol (Emoji)', art: 'text' }, { key: 'titel', label: 'Titel', art: 'text' }, { key: 'text', label: 'Text', art: 'markdown' }] }] },
    schritte: { name: 'Schritte', beschreibung: 'Nummerierter Ablauf', felder: [
      { key: 'titel', label: 'Überschrift', art: 'text' },
      { key: 'items', label: 'Schritte', art: 'liste', felder: [{ key: 'titel', label: 'Titel', art: 'text' }, { key: 'text', label: 'Text', art: 'markdown' }] }] },
    split: { name: 'Bild + Text', beschreibung: 'Bild auf einer Seite, Text auf der anderen', felder: [
      { key: 'titel', label: 'Überschrift', art: 'text' }, { key: 'text', label: 'Text', art: 'markdown' },
      { key: 'bild', label: 'Bild', art: 'bild' }, { key: 'bildRechts', label: 'Bild rechts', art: 'bool' }, KNOPF] },
    zitat: { name: 'Zitat', beschreibung: 'Ein Satz, groß', felder: [{ key: 'text', label: 'Zitat', art: 'textarea' }, { key: 'von', label: 'Von', art: 'text' }] },
    faq: { name: 'Fragen & Antworten', beschreibung: 'Aufklappbare Fragen', felder: [
      { key: 'titel', label: 'Überschrift', art: 'text' },
      { key: 'items', label: 'Fragen', art: 'liste', felder: [{ key: 'frage', label: 'Frage', art: 'text' }, { key: 'antwort', label: 'Antwort', art: 'markdown' }] }] },
    preise: { name: 'Preise / Pakete', beschreibung: 'Angebote nebeneinander', felder: [
      { key: 'titel', label: 'Überschrift', art: 'text' }, { key: 'text', label: 'Einleitung', art: 'markdown' },
      { key: 'items', label: 'Pakete', art: 'liste', felder: [
        { key: 'name', label: 'Name', art: 'text' }, { key: 'betrag', label: 'Preis', art: 'text' }, { key: 'hinweis', label: 'Unter dem Preis', art: 'text' },
        { key: 'punkte', label: 'Leistungen (eine pro Zeile)', art: 'textarea' }, { key: 'knopfText', label: 'Knopf', art: 'text' }, { key: 'knopfLink', label: 'Knopf-Link', art: 'link' },
        { key: 'hervor', label: 'Hervorheben', art: 'bool' }] }] },
    cta: { name: 'Aufruf', beschreibung: 'Kurzer Satz mit Knopf', felder: [
      { key: 'titel', label: 'Überschrift', art: 'text' }, { key: 'text', label: 'Text', art: 'markdown' }, KNOPF] },
    code: { name: 'Event-Code', beschreibung: 'Feld zum Eintippen des Event-Codes', felder: [
      { key: 'titel', label: 'Überschrift', art: 'text' }, { key: 'text', label: 'Text', art: 'markdown' }] },
    kontakt: { name: 'Kontakt', beschreibung: 'Wie man euch erreicht', felder: [
      { key: 'titel', label: 'Überschrift', art: 'text' }, { key: 'text', label: 'Text', art: 'markdown' },
      { key: 'email', label: 'E-Mail', art: 'text' }, { key: 'telefon', label: 'Telefon', art: 'text' }] },
    bild: { name: 'Bild', beschreibung: 'Ein Bild mit Unterschrift', felder: [
      { key: 'bild', label: 'Bild', art: 'bild' }, { key: 'alt', label: 'Beschreibung (für Screenreader)', art: 'text' },
      { key: 'unterschrift', label: 'Bildunterschrift', art: 'text' }] },
    sponsoren: { name: 'Sponsoren', beschreibung: 'Logos der Unterstützenden (Reiter Einnahmen)', felder: [{ key: 'titel', label: 'Überschrift', art: 'text' }] },
    spenden: { name: 'Spenden-Knopf', beschreibung: 'Knopf zum Unterstützen (Reiter Einnahmen)', felder: [{ key: 'titel', label: 'Überschrift', art: 'text' }, { key: 'text', label: 'Text', art: 'markdown' }] },
    rechtstext: { name: 'Rechtstext', beschreibung: 'Langer Text mit Zwischenüberschriften', felder: [
      { key: 'titel', label: 'Überschrift', art: 'text' }, { key: 'text', label: 'Text (## für Zwischenüberschriften)', art: 'markdown', gross: true }] },
    trenner: { name: 'Trennlinie', beschreibung: 'Dünne Linie', felder: [] },
    html: { name: 'Eigenes HTML', beschreibung: 'Für Fortgeschrittene. Skripte laufen auf der Website nicht.', felder: [{ key: 'html', label: 'HTML', art: 'textarea', gross: true }] },
  };

  function stilKlassen(b) {
    var s = b.stil || {};
    var k = [];
    if (s.ton && s.ton !== 'keiner') k.push('ton-' + s.ton);
    if (s.ausr === 'mitte') k.push('ausr-mitte');
    return k.length ? ' ' + k.join(' ') : '';
  }
  function knoepfe(liste) {
    liste = (liste || []).filter(function (k) { return k && k.text; });
    if (!liste.length) return '';
    return '<div class="aktionen">' + liste.map(function (k) {
      var u = sicherLink(k.link) || '#';
      return '<a class="btn' + (k.art === 'normal' ? '' : ' btn-primary') + '" href="' + esc(u) + '"' + (/^https?:/i.test(u) ? ' rel="noopener" target="_blank"' : '') + '>' + esc(k.text) + '</a>';
    }).join('') + '</div>';
  }
  function bildUrl(b) { return b && (b.url || b.src || (typeof b === 'string' ? b : '')); }
  function codeFeld() {
    return '<form class="code-form" action="/go" method="get"><label for="code">Event-Code</label><div class="code-row">'
      + '<input id="code" name="code" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="z. B. sommerfest" required>'
      + '<button type="submit" class="btn btn-primary">Weiter</button></div></form>';
  }
  function kopf(b, tag) { return b.titel ? '<' + (tag || 'h2') + '>' + esc(b.titel) + '</' + (tag || 'h2') + '>' : ''; }

  function renderBlock(b, i) {
    var t = b.typ, inner = '';
    var cls = 'blk blk-' + t + stilKlassen(b);
    switch (t) {
      case 'hero':
        inner = (b.eyebrow ? '<span class="eyebrow">' + esc(b.eyebrow) + '</span>' : '') + kopf(b, i === 0 ? 'h1' : 'h2')
          + (b.text ? '<div class="lead">' + markdown(b.text) + '</div>' : '') + knoepfe(b.knoepfe) + (b.codeFeld ? codeFeld() : '')
          + (bildUrl(b.bild) ? '<div class="hero-bild"><img src="' + esc(bildUrl(b.bild)) + '" alt="' + esc(b.bildAlt || '') + '"></div>' : '');
        break;
      case 'text':
        cls += ' blk-schmal';
        inner = kopf(b, i === 0 ? 'h1' : 'h2') + markdown(b.text);
        break;
      case 'karten':
        inner = kopf(b) + (b.text ? '<div class="lead">' + markdown(b.text) + '</div>' : '') + '<div class="raster">' + (b.items || []).map(function (k) {
          return '<div class="karte">' + (k.symbol ? '<span class="symbol" aria-hidden="true">' + esc(k.symbol) + '</span>' : '') + (k.titel ? '<h3>' + esc(k.titel) + '</h3>' : '') + markdown(k.text) + '</div>';
        }).join('') + '</div>';
        break;
      case 'schritte':
        inner = kopf(b) + '<div class="schritte">' + (b.items || []).map(function (k) {
          return '<div class="schritt">' + (k.titel ? '<h3>' + esc(k.titel) + '</h3>' : '') + markdown(k.text) + '</div>';
        }).join('') + '</div>';
        break;
      case 'split':
        inner = '<div class="split' + (b.bildRechts ? ' bild-rechts' : '') + '">'
          + '<div>' + (bildUrl(b.bild) ? '<img src="' + esc(bildUrl(b.bild)) + '" alt="' + esc(b.bildAlt || '') + '" loading="lazy">' : '') + '</div>'
          + '<div>' + kopf(b) + markdown(b.text) + knoepfe(b.knoepfe) + '</div></div>';
        break;
      case 'zitat':
        inner = '<blockquote class="zitat">' + esc(b.text) + '</blockquote>' + (b.von ? '<p class="zitat-von">' + esc(b.von) + '</p>' : '');
        break;
      case 'faq':
        cls += ' blk-schmal';
        inner = kopf(b) + '<div class="faq">' + (b.items || []).map(function (k) {
          return '<details><summary>' + esc(k.frage) + '</summary><div>' + markdown(k.antwort) + '</div></details>';
        }).join('') + '</div>';
        break;
      case 'preise':
        inner = kopf(b) + (b.text ? '<div class="lead">' + markdown(b.text) + '</div>' : '') + '<div class="preise">' + (b.items || []).map(function (k) {
          var punkte = String(k.punkte || '').split('\n').filter(function (x) { return x.trim(); });
          return '<div class="karte preis' + (k.hervor ? ' hervor' : '') + '"><h3>' + esc(k.name) + '</h3><p class="betrag">' + esc(k.betrag) + '</p>'
            + (k.hinweis ? '<p class="hinweis-klein">' + esc(k.hinweis) + '</p>' : '')
            + (punkte.length ? '<ul>' + punkte.map(function (p) { return '<li>' + inline(p.replace(/^[-•]\s*/, '')) + '</li>'; }).join('') + '</ul>' : '')
            + (k.knopfText ? '<a class="btn' + (k.hervor ? ' btn-primary' : '') + '" href="' + esc(sicherLink(k.knopfLink) || '#') + '">' + esc(k.knopfText) + '</a>' : '') + '</div>';
        }).join('') + '</div>';
        break;
      case 'cta':
        inner = kopf(b) + markdown(b.text) + knoepfe(b.knoepfe);
        break;
      case 'code':
        inner = kopf(b) + markdown(b.text) + codeFeld();
        break;
      case 'kontakt':
        cls += ' blk-schmal';
        inner = kopf(b) + markdown(b.text)
          + (b.email ? '<p><a class="btn btn-primary" href="mailto:' + esc(b.email) + '">' + esc(b.email) + '</a></p>' : '')
          + (b.telefon ? '<p><a href="tel:' + esc(String(b.telefon).replace(/[^+\d]/g, '')) + '">' + esc(b.telefon) + '</a></p>' : '');
        break;
      case 'bild':
        inner = bildUrl(b.bild) ? '<figure class="blk-figur"><img src="' + esc(bildUrl(b.bild)) + '" alt="' + esc(b.alt || '') + '" loading="lazy">' + (b.unterschrift ? '<figcaption class="hinweis-klein">' + esc(b.unterschrift) + '</figcaption>' : '') + '</figure>' : '';
        break;
      case 'sponsoren':
        inner = (b.titel ? '<h2>' + esc(b.titel) + '</h2>' : '') + '<!--sis:sponsoren-->';
        break;
      case 'spenden':
        inner = kopf(b) + markdown(b.text) + '<!--sis:spenden-->';
        break;
      case 'rechtstext':
        cls += ' blk-legal';
        inner = kopf(b, i === 0 ? 'h1' : 'h2') + '<div class="rechtstext">' + markdown(b.text) + '</div>';
        break;
      case 'trenner':
        return '<hr class="trenner">';
      case 'html':
        inner = String(b.html || '').replace(/<\s*script\b[\s\S]*?<\s*\/\s*script\s*>/gi, '');
        break;
      default:
        return '';
    }
    return '<section class="' + cls + '"><div class="blk-inner">' + inner + '</div></section>';
  }

  function renderPage(page) {
    var bl = (page && page.blocks) || [];
    return { html: bl.map(renderBlock).join('\n'), css: String((page && page.css) || '') };
  }

  /* ---------------------------------------------------------- Kopf & Fuß */
  // layout = { logo: {url}, logoHoehe, nav: [{text, link}], footerText, footerLinks: [{text, link}], zeigeName }
  function renderHeader(site, layout) {
    layout = layout || {};
    var logo = bildUrl(layout.logo);
    var marke = (logo ? '<img src="' + esc(logo) + '" alt="' + (layout.zeigeName === false ? esc(site.name) : '') + '">' : '')
      + (layout.zeigeName === false && logo ? '' : '<span>' + esc(site.name) + '</span>');
    var nav = (layout.nav || []).filter(function (n) { return n && n.text; }).map(function (n) {
      return '<a href="' + esc(sicherLink(n.link) || '#') + '">' + esc(n.text) + '</a>';
    }).join('');
    return '<header class="site-header"><div class="site-header-inner"><a class="brand" href="/">' + marke + '</a>'
      + (nav ? '<nav class="site-nav" aria-label="Hauptmenü">' + nav + '</nav>' : '') + '</div></header>';
  }
  function renderFooter(site, layout) {
    layout = layout || {};
    var links = (layout.footerLinks || []).filter(function (n) { return n && n.text; }).map(function (n) {
      return '<a href="' + esc(sicherLink(n.link) || '#') + '">' + esc(n.text) + '</a>';
    }).join('');
    return '<footer class="site-footer"><div class="site-footer-inner"><nav class="footer-nav" aria-label="Rechtliches">' + links + '</nav>'
      + '<p class="footer-note">' + esc(layout.footerText || 'Keine Cookies · Kein Tracking · Wir speichern keine IP-Adressen') + ' · © <!--sis:jahr--> ' + esc(site.name) + '</p></div></footer>';
  }

  /* Vollständiges Dokument für die Vorschau im Manager (entspricht pages.php) */
  function previewDocument(o) {
    // o = { site, layout, page, css: [urls], themeCss, siteCss, sponsorenHtml, spendenHtml }
    var r = renderPage(o.page);
    var body = (o.page && o.page.ohneKopf ? '' : renderHeader(o.site, o.layout)) + '<main id="inhalt">' + r.html + '</main>' + renderFooter(o.site, o.layout);
    body = body.replace(/<!--sis:sponsoren-->/g, o.sponsorenHtml || '').replace(/<!--sis:spenden-->/g, o.spendenHtml || '').replace(/<!--sis:jahr-->/g, String(new Date().getFullYear()));
    return '<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
      + (o.basis ? '<base href="' + esc(o.basis) + '">' : '')
      + '<style>' + (o.siteCss || '') + '</style><style>' + (o.themeCss || '') + '</style><style>' + (r.css || '') + '</style>'
      + '</head><body class="seite seite-' + esc((o.page && o.page.slug) || 'start') + '">' + body + '</body></html>';
  }

  return { TYPEN: TYPEN, STIL: STIL, renderBlock: renderBlock, renderPage: renderPage, renderHeader: renderHeader, renderFooter: renderFooter, previewDocument: previewDocument, markdown: markdown, esc: esc, sicherLink: sicherLink };
}));
