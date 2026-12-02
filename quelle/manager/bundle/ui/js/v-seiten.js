/* Seiten: Startseite, /info (Präsentation), Rechtliches und eigene Seiten aus
   Bausteinen bauen. Kopf & Fuß, Name, Suchmaschinen. Vorschau rechts zeigt
   exakt das, was nach dem Veröffentlichen online steht. */
(function () {
  'use strict';
  var M = window.M, h = M.h, S = M.S, B = window.SisBlocks;
  var Z = { bereich: 'seiten', slug: '', offen: {}, mobil: false };
  var siteCss = null;

  function seiten() { return S.projekt.entwurf.seiten; }
  function seite() { return seiten().find(function (s) { return s.slug === Z.slug; }) || seiten()[0]; }
  function seitenName(s) { return s.slug === '' ? 'Startseite' : s.title || s.slug; }
  function sponsorenVorschau() {
    var sp = S.projekt.entwurf.sponsoren || {};
    var items = (sp.items || []).filter(function (x) { return x.active; });
    if (!items.length) return '';
    return '<aside class="sponsoren"><p class="sponsoren-titel">' + B.esc(sp.title || 'Unterstützt von') + '</p><div class="sponsoren-liste">' + items.map(function (s) {
      return '<span class="sponsor">' + (s.image ? '<img src="' + B.esc(s.image) + '" alt="">' : '<span>' + B.esc(s.name) + '</span>') + '</span>';
    }).join('') + '</div></aside>';
  }
  M.vorschauDokument = function (page, design, extra) {
    var e = S.projekt.entwurf;
    var don = e.sponsoren && e.sponsoren.donate && e.sponsoren.donate.url ? '<p class="spenden"><a class="btn btn-primary" href="#">' + B.esc(e.sponsoren.donate.text || 'Unterstützen') + '</a></p>' : '';
    // Mitgelieferte Grafiken (assets/art) aus dem lokalen Website-Code zeigen – auch vor dem Update der Website
    var artBase = S.info.fontBase.replace(/fonts\/$/, 'art/');
    return B.previewDocument({
      site: e.site, layout: e.layout, page: page, basis: M.basis() + '/', siteCss: siteCss,
      themeCss: SisTheme.toCss(design || e.design, S.info.katalog, { fontBase: S.info.fontBase, extra: extra != null ? extra : e.designExtra || '' }),
      sponsorenHtml: sponsorenVorschau(), spendenHtml: don,
    }).split('"/assets/art/').join('"' + artBase);
  };
  M.siteCssLaden = async function () { if (siteCss == null) siteCss = await M.k('app.siteCss'); return siteCss; };

  M.views.seiten = {
    render: async function (box) {
      await M.siteCssLaden();
      M.kopf('Seiten', 'Änderungen sind Entwürfe – live erst nach „Veröffentlichen“', [
        M.knopf('Online ansehen', function () { M.k('app.oeffnen', M.basis() + '/' + (Z.bereich === 'seiten' ? seite().slug : '')); }, 'leise', 'extern'),
      ]);
      box.className = 'voll';
      var links = h('div', { class: 'links' }), rechts = h('div', { class: 'rechts vorschau-flaeche' });
      box.appendChild(h('div', { class: 'werkbank breit-links' }, links, rechts));
      var frame = h('iframe', { sandbox: 'allow-same-origin', title: 'Vorschau' });
      var buehne = h('div', { class: 'vorschau-buehne' + (Z.mobil ? ' mobil' : '') }, frame);
      var vorschauTitel = h('span', { class: 'hinweis' });
      rechts.appendChild(h('div', { class: 'vorschau-leiste' }, h('b', null, 'Vorschau'), vorschauTitel, h('span', { style: { flex: 1 } }),
        M.feldSegment([['0', 'Desktop'], ['1', 'Handy']], Z.mobil ? '1' : '0', function (v) { Z.mobil = v === '1'; buehne.classList.toggle('mobil', Z.mobil); })));
      rechts.appendChild(buehne);

      var vt = null;
      function vorschau() {
        clearTimeout(vt);
        vt = setTimeout(function () {
          var s = seite();
          vorschauTitel.textContent = '/' + s.slug;
          var y = frame.contentWindow ? frame.contentWindow.scrollY : 0;
          frame.srcdoc = M.vorschauDokument(s);
          frame.onload = function () { try { frame.contentWindow.scrollTo(0, y); } catch (e) { /* egal */ } };
        }, 150);
      }
      function speichern(teil) {
        if (!teil || teil === 'seiten') M.entwurf('seiten', seiten());
        else M.entwurf(teil, S.projekt.entwurf[teil]);
        vorschau();
      }

      function zeichne() {
        M.leeren(links);
        links.appendChild(h('div', { style: { marginBottom: '14px' } }, M.feldSegment([['seiten', 'Seiten'], ['layout', 'Kopf & Fuß'], ['allgemein', 'Name & Suche'], ['recht', 'Rechtliches']], Z.bereich, function (v) { Z.bereich = v; zeichne(); })));
        if (Z.bereich === 'seiten') seitenEditor();
        if (Z.bereich === 'layout') layoutEditor();
        if (Z.bereich === 'allgemein') allgemein();
        if (Z.bereich === 'recht') recht();
        vorschau();
      }

      /* -------- Seiten & Bausteine */
      function seitenEditor() {
        var wahl = h('select', { onchange: function () { Z.slug = wahl.value; Z.offen = {}; zeichne(); } },
          seiten().map(function (s) { return h('option', { value: s.slug }, seitenName(s) + (s.published === false ? ' (versteckt)' : '') + '  /' + s.slug); }));
        wahl.value = seite().slug;
        links.appendChild(h('div', { class: 'zeile', style: { flexWrap: 'nowrap', marginBottom: '12px' } }, wahl, M.knopf('Neue Seite', neueSeite, 'klein', 'plus')));
        var s = seite();
        var offenFehlt = SisVorlagen.offenePlatzhalter(s.blocks);
        if (offenFehlt.length) links.appendChild(h('div', { class: 'hinweis-box gefahr', style: { marginBottom: '12px' } }, h('b', null, 'Noch auszufüllen: '), offenFehlt.join(', '), h('br'), 'Am einfachsten unter „Rechtliches“ eintragen und die Seiten neu erzeugen.'));

        var liste = h('div', { class: 'block-liste' });
        s.blocks.forEach(function (b, i) { liste.appendChild(blockEditor(s, b, i)); });
        if (!s.blocks.length) liste.appendChild(h('div', { class: 'leer' }, 'Leere Seite. Füge einen Baustein hinzu.'));
        links.appendChild(liste);
        links.appendChild(h('div', { class: 'zeile', style: { margin: '12px 0 18px' } }, M.knopf('Baustein hinzufügen', function () { bausteinWahl(s); }, 'primaer klein', 'plus')));

        // Startseite und Info: auf eine Vorlage (Standard oder uffjepasst-Stil) zurücksetzen
        if (s.slug === '' || s.slug === 'info') {
          links.appendChild(h('div', { class: 'zeile', style: { marginBottom: '12px' } },
            h('span', { class: 'hinweis' }, 'Vorlage:'),
            M.aktion('uffjepasst-Stil', function () { return vorlageEinsetzen(s, 'uffjepasst'); }, 'klein'),
            M.aktion('schlicht', function () { return vorlageEinsetzen(s, ''); }, 'klein leise')));
        }
        var einst = h('details', { class: 'karte', style: { padding: '12px 14px' } }, h('summary', { style: { cursor: 'pointer', fontWeight: 700 } }, 'Einstellungen dieser Seite'));
        s.meta = s.meta || {};
        einst.appendChild(h('div', { style: { marginTop: '12px' } },
          M.feld({ key: 'title', label: 'Titel (Browser-Tab)' }, s, function () { speichern(); }),
          M.feld({ key: 'description', label: 'Beschreibung für Suchmaschinen', art: 'textarea', opt: 'leer = allgemeine' }, s.meta, function () { speichern(); }),
          M.feld({ key: 'published', label: 'Online sichtbar', art: 'bool', hilfe: 'Aus = Seite ist nicht erreichbar (Standardseiten zeigen dann einen Platzhalter).' }, s, function () { speichern(); }),
          M.feld({ key: 'css', label: 'Eigenes CSS nur für diese Seite', art: 'textarea', code: true, opt: 'für Fortgeschrittene', platzhalter: '.blk-hero h1 { font-size: 5rem; }' }, s, function () { speichern(); }),
          s.slug !== '' ? M.knopf('Seite löschen', async function () {
            if (!await M.frage('Seite „' + seitenName(s) + '“ löschen?', s.kind === 'legal' ? 'Achtung: Impressum und Datenschutz sind Pflicht. Ohne eigene Seite zeigt die Website einen Platzhalter.' : 'Die Seite verschwindet beim nächsten Veröffentlichen von der Website.', 'Löschen', true)) return;
            S.projekt.entwurf.seiten = seiten().filter(function (x) { return x !== s; }); Z.slug = ''; speichern(); zeichne();
          }, 'gefahr klein', 'weg') : null));
        links.appendChild(einst);
      }
      async function vorlageEinsetzen(s, stil) {
        if (!await M.frage('„' + seitenName(s) + '“ neu aus Vorlage füllen?', 'Die Bausteine dieser Seite werden durch die Vorlage' + (stil ? ' im uffjepasst-Stil (Motiv, Sticker, Laufband, Zahlen)' : '') + ' ersetzt. Bis zum Veröffentlichen ist es nur ein Entwurf.', 'Ersetzen')) return;
        var neu = (await M.k('entwurf.standardseiten', S.projekt.id, s.slug, stil))[0];
        s.blocks = neu.blocks; Z.offen = {};
        speichern(); zeichne();
        M.toast(stil ? 'Vorlage eingesetzt. Passt am besten zum Design-Stil „uffjepasst“.' : 'Vorlage eingesetzt.');
      }
      function blockTitel(b) { return b.titel || b.text && String(b.text).slice(0, 60) || b.frage || ''; }
      function blockEditor(s, b, i) {
        var typ = B.TYPEN[b.typ] || { name: b.typ, felder: [] };
        var key = Z.slug + ':' + i;
        var offen = !!Z.offen[key];
        var el = h('div', { class: 'block' + (offen ? ' offen' : '') });
        var kopf = h('div', { class: 'block-kopf', onclick: function (e) { if (e.target.closest('button')) return; Z.offen[key] = !offen; zeichne(); } },
          h('span', { class: 'typ' }, typ.name), h('span', { class: 'titel' }, blockTitel(b)),
          i > 0 ? M.knopf('', function () { s.blocks.splice(i - 1, 0, s.blocks.splice(i, 1)[0]); Z.offen = {}; speichern(); zeichne(); }, 'leise klein', 'hoch') : null,
          i < s.blocks.length - 1 ? M.knopf('', function () { s.blocks.splice(i + 1, 0, s.blocks.splice(i, 1)[0]); Z.offen = {}; speichern(); zeichne(); }, 'leise klein', 'runter') : null,
          M.knopf('', function () { s.blocks.splice(i + 1, 0, JSON.parse(JSON.stringify(b))); Z.offen = {}; speichern(); zeichne(); }, 'leise klein', 'kopie'),
          M.knopf('', async function () { if (await M.frage('Baustein entfernen?', '„' + typ.name + (blockTitel(b) ? ': ' + blockTitel(b) : '') + '“', 'Entfernen', true)) { s.blocks.splice(i, 1); Z.offen = {}; speichern(); zeichne(); } }, 'leise klein', 'weg'));
        el.appendChild(kopf);
        if (offen) {
          var inhalt = h('div', { class: 'block-inhalt' });
          typ.felder.forEach(function (f) { inhalt.appendChild(M.feld(f, b, function () { speichern(); kopf.querySelector('.titel').textContent = blockTitel(b); })); });
          if (b.typ !== 'trenner' && b.typ !== 'html') {
            b.stil = b.stil || {};
            inhalt.appendChild(h('div', { class: 'feld-reihe' }, B.STIL.map(function (f) { return M.feld(f, b.stil, function () { speichern(); }); })));
          }
          if (b.typ === 'sponsoren' || b.typ === 'spenden') inhalt.appendChild(h('p', { class: 'hinweis' }, 'Inhalt kommt aus dem Bereich „Einnahmen“.'));
          el.appendChild(inhalt);
        }
        return el;
      }
      var STARTWERTE = {
        hero: { titel: 'Große Überschrift', text: 'Ein, zwei Sätze darunter.', knoepfe: [{ text: 'Mehr erfahren', link: '/info', art: 'primary' }] },
        text: { titel: 'Überschrift', text: 'Text …' },
        karten: { titel: 'Überschrift', items: [{ symbol: '✨', titel: 'Punkt eins', text: 'Kurz erklärt.' }, { symbol: '🔒', titel: 'Punkt zwei', text: 'Kurz erklärt.' }, { symbol: '🚨', titel: 'Punkt drei', text: 'Kurz erklärt.' }] },
        schritte: { titel: 'So geht’s', items: [{ titel: 'Erstens', text: '…' }, { titel: 'Zweitens', text: '…' }, { titel: 'Drittens', text: '…' }] },
        split: { titel: 'Überschrift', text: 'Text neben dem Bild.' },
        zitat: { text: 'Ein Satz, der hängen bleibt.', von: 'Name' },
        faq: { titel: 'Häufige Fragen', items: [{ frage: 'Frage?', antwort: 'Antwort.' }] },
        preise: { titel: 'Pakete', items: [{ name: 'Basis', betrag: '49 €', punkte: 'Leistung eins\nLeistung zwei', knopfText: 'Anfragen', knopfLink: '/kontakt' }] },
        cta: { titel: 'Lust bekommen?', text: 'Schreib uns.', knoepfe: [{ text: 'Kontakt', link: '/kontakt', art: 'primary' }], stil: { ton: 'akzent', ausr: 'mitte' } },
        code: { titel: 'Du bist auf einem Event?', text: 'Gib den Event-Code ein, der vor Ort aushängt.' },
        kontakt: { titel: 'Kontakt', text: 'So erreichst du uns.', email: S.projekt.entwurf.site.contact_email || '' },
        sponsoren: { titel: '' }, spenden: { titel: 'Unterstützen', text: 'Hilf uns, das kostenlos anzubieten.' },
        rechtstext: { titel: 'Überschrift', text: '## Abschnitt\nText …' },
      };
      async function bausteinWahl(s) {
        var k = await new Promise(function (resolve) {
          var d = h('dialog', { class: 'breit' });
          var zu = function (w) { d.close(); d.remove(); resolve(w); };
          d.appendChild(h('div', { class: 'd-kopf' }, h('h2', null, 'Baustein hinzufügen')));
          d.appendChild(h('div', { class: 'd-inhalt' }, h('div', { class: 'raster r3' }, Object.keys(B.TYPEN).map(function (typ) {
            var t = B.TYPEN[typ];
            return h('button', { type: 'button', class: 'kachel klickbar', style: { textAlign: 'left', font: 'inherit', color: 'inherit' }, onclick: function () { zu(typ); } }, h('b', null, t.name), h('span', { class: 'was' }, t.beschreibung));
          }))));
          d.appendChild(h('div', { class: 'd-fuss' }, M.knopf('Abbrechen', function () { zu(null); }, 'leise')));
          d.addEventListener('cancel', function (e) { e.preventDefault(); zu(null); });
          document.body.appendChild(d); d.showModal();
        });
        if (!k) return;
        s.blocks.push(Object.assign({ typ: k }, JSON.parse(JSON.stringify(STARTWERTE[k] || {}))));
        Z.offen = {}; Z.offen[Z.slug + ':' + (s.blocks.length - 1)] = true;
        speichern(); zeichne();
        setTimeout(function () { var l = links.querySelector('.block.offen'); if (l) l.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, 50);
      }
      async function neueSeite() {
        var w = await M.formDialog('Neue Seite', [
          { key: 'title', label: 'Titel', pflicht: true, platzhalter: 'z. B. Presse' },
          { key: 'slug', label: 'Adresse', opt: 'leer = aus dem Titel', platzhalter: 'presse', hilfe: M.basis().replace(/^https?:\/\//, '') + '/adresse' },
          { key: 'vorlage', label: 'Startinhalt', art: 'select', optionen: [['leer', 'Leer'], ['text', 'Überschrift + Text'], ['info', 'Kopie der Info-Seite']] },
        ], 'Anlegen');
        if (!w) return;
        var slug = (w.slug || w.title).toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);
        if (!slug || ['team', 'api', 'e', 'r', 's', 'go', 'assets', 'manager', 'theme', 'pcss', 'healthz'].indexOf(slug) >= 0) { M.toast('Diese Adresse ist nicht möglich.', 'warn'); return; }
        if (seiten().some(function (x) { return x.slug === slug; })) { M.toast('Diese Adresse gibt es schon.', 'warn'); return; }
        var blocks = w.vorlage === 'text' ? [{ typ: 'text', titel: w.title, text: '' }] : w.vorlage === 'info' ? JSON.parse(JSON.stringify((seiten().find(function (x) { return x.slug === 'info'; }) || { blocks: [] }).blocks)) : [];
        seiten().push({ slug: slug, title: w.title, kind: 'custom', blocks: blocks, css: '', meta: {}, published: true });
        Z.slug = slug; Z.offen = {}; Z.offen[slug + ':0'] = true;
        speichern(); zeichne();
        M.toast('Seite angelegt. Im Menü verlinken: „Kopf & Fuß“.');
      }

      /* -------- Kopf & Fuß */
      function layoutEditor() {
        var l = S.projekt.entwurf.layout;
        var k = h('div', { class: 'karte' }, h('h3', null, 'Kopfzeile'),
          M.feld({ key: 'logo', label: 'Logo', art: 'bild', kind: 'logo', maxPx: 800, hilfe: 'SVG oder PNG mit transparentem Hintergrund.' }, l, function () { speichern('layout'); }),
          M.feld({ key: 'zeigeName', label: 'Namen neben dem Logo zeigen', art: 'bool' }, l, function () { speichern('layout'); }),
          M.feld({ key: 'nav', label: 'Menü', art: 'liste', neuText: 'Menüpunkt', felder: [{ key: 'text', label: 'Text', art: 'text' }, { key: 'link', label: 'Link', art: 'link' }] }, l, function () { speichern('layout'); }));
        var f = h('div', { class: 'karte' }, h('h3', null, 'Fußzeile'),
          M.feld({ key: 'footerLinks', label: 'Links', art: 'liste', neuText: 'Link', felder: [{ key: 'text', label: 'Text', art: 'text' }, { key: 'link', label: 'Link', art: 'link' }] }, l, function () { speichern('layout'); }),
          M.feld({ key: 'footerText', label: 'Satz in der Fußzeile', hilfe: 'Danach folgen automatisch © Jahr und Name.' }, l, function () { speichern('layout'); }));
        links.appendChild(k); links.appendChild(f);
        links.appendChild(h('p', { class: 'hinweis' }, 'Seiten-Adressen: ', seiten().map(function (s) { return '/' + s.slug; }).join('  ')));
      }

      /* -------- Name & Suche */
      function allgemein() {
        var e = S.projekt.entwurf;
        links.appendChild(h('div', { class: 'karte' }, h('h3', null, 'Website'),
          M.feld({ key: 'name', label: 'Name', hilfe: 'Erscheint im Kopf, im Browser-Tab und in Alarmen.' }, e.site, function () { speichern('site'); }),
          M.feld({ key: 'tagline', label: 'Kurzbeschreibung' }, e.site, function () { speichern('site'); }),
          M.feld({ key: 'contact_email', label: 'Kontakt-E-Mail', art: 'email' }, e.site, function () { speichern('site'); })));
        links.appendChild(h('div', { class: 'karte' }, h('h3', null, 'Suchmaschinen & Teilen'),
          M.feld({ key: 'description', label: 'Beschreibung', art: 'textarea', hilfe: 'So erscheint die Seite bei Google (ca. 150 Zeichen).' }, e.seo, function () { speichern('seo'); }),
          M.feld({ key: 'image', label: 'Vorschaubild beim Teilen', art: 'bild', kind: 'seo', maxPx: 1200, hilfe: '1200 × 630 px ist ideal.' }, Object.defineProperty({}, 'image', {
            get: function () { return e.seo.image ? { url: e.seo.image } : null; }, set: function (v) { e.seo.image = v ? v.url : ''; }, enumerable: true,
          }), function () { speichern('seo'); })));
      }

      /* -------- Rechtliches */
      function recht() {
        var e = S.projekt.entwurf;
        e.recht = e.recht || {}; e.recht.betreiber = e.recht.betreiber || {}; e.recht.hoster = e.recht.hoster || {};
        var r = e.recht;
        links.appendChild(h('div', { class: 'hinweis-box warn', style: { marginBottom: '14px' } }, 'Die Texte sind sorgfältige Vorlagen, ersetzen aber keine Rechtsberatung. Vor dem Start einmal prüfen lassen.'));
        links.appendChild(h('div', { class: 'karte' }, h('h3', null, 'Betreiber'),
          M.feld({ key: 'name', label: 'Name / Verein / Firma' }, r.betreiber, function () { speichern('recht'); }),
          M.feld({ key: 'anschrift', label: 'Anschrift', platzhalter: 'Straße Nr., PLZ Ort', hilfe: 'Muss ladungsfähig sein (kein Postfach).' }, r.betreiber, function () { speichern('recht'); }),
          h('div', { class: 'feld-reihe' }, M.feld({ key: 'email', label: 'E-Mail', art: 'email' }, r.betreiber, function () { speichern('recht'); }), M.feld({ key: 'telefon', label: 'Telefon', opt: 'optional' }, r.betreiber, function () { speichern('recht'); })),
          M.feld({ key: 'verantwortlich', label: 'Verantwortlich für Inhalte', opt: 'leer = Betreiber' }, r.betreiber, function () { speichern('recht'); }),
          M.feld({ key: 'ustid', label: 'USt-IdNr.', opt: 'falls vorhanden' }, r.betreiber, function () { speichern('recht'); })));
        links.appendChild(h('div', { class: 'karte' }, h('h3', null, 'Dienste'),
          h('div', { class: 'feld-reihe' }, M.feld({ key: 'name', label: 'Hoster', platzhalter: 'Hostinger International Ltd.' }, r.hoster, function () { speichern('recht'); }), M.feld({ key: 'anschrift', label: 'Anschrift des Hosters', platzhalter: '61 Lordou Vironos Street, 6023 Larnaca, Zypern' }, r.hoster, function () { speichern('recht'); })),
          M.feld({ key: 'sms', label: 'SMS-Anbieter', art: 'select', optionen: [['none', 'kein SMS-Versand'], ['twilio', 'Twilio'], ['seven', 'seven.io'], ['gateway', 'eigenes Android-Telefon'], ['http', 'anderer Anbieter']] }, r, function () { speichern('recht'); }),
          M.feld({ key: 'aufbewahrung', label: 'Löschfrist für Meldungen (Tage)', art: 'number', min: 1, max: 365, hilfe: 'Muss zur Einstellung unter Team & Alarm passen.' }, Object.assign(r, { aufbewahrung: r.aufbewahrung || 90 }), function () { speichern('recht'); })));
        links.appendChild(h('div', { class: 'karte' }, h('h3', null, 'Seiten neu erzeugen'),
          h('p', { class: 'hinweis' }, 'Ersetzt Impressum, Datenschutz, Kontakt, AGB und den Muster-AV-Vertrag (/avv) durch die Vorlage mit deinen Angaben. Eigene Änderungen an diesen Seiten gehen dabei verloren.'),
          M.aktion('Rechtsseiten neu erzeugen', async function () {
            if (!await M.frage('Rechtsseiten neu erzeugen?', 'Impressum, Datenschutz, Kontakt, AGB und AV-Vertrag werden überschrieben.', 'Neu erzeugen')) return;
            for (var slug of ['impressum', 'datenschutz', 'kontakt', 'agb', 'avv']) {
              var neu = (await M.k('entwurf.standardseiten', S.projekt.id, slug))[0];
              var i = seiten().findIndex(function (x) { return x.slug === slug; });
              if (i >= 0) seiten()[i].blocks = neu.blocks; else seiten().push(neu);
            }
            speichern(); Z.bereich = 'seiten'; Z.slug = 'impressum'; zeichne(); M.toast('Rechtsseiten erzeugt – bitte prüfen.');
          }, 'primaer')));
        Z.slug = 'datenschutz';
      }

      zeichne();
    },
  };
})();
