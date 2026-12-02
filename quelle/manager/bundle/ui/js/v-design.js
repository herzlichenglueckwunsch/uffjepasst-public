/* Design: Stilvorlagen, Farben mit Kontrastprüfung, Schriften, Formen, Effekte,
   Favicon/App-Icon, Farben aus einer SVG übernehmen, eigenes CSS. */
(function () {
  'use strict';
  var M = window.M, h = M.h, S = M.S, T = window.SisTheme;
  var Z = { bereich: 'stil', seite: '', mobil: false };

  var FARBEN = [['bg', 'Hintergrund'], ['bg2', 'Karten / Flächen'], ['fg', 'Text'], ['muted', 'Gedämpfter Text'], ['line', 'Linien'], ['accent', 'Akzent (Knöpfe, Links)'], ['accentFg', 'Schrift auf Akzent'], ['accent2', 'Zweite Akzentfarbe'], ['danger', 'Notruf-Knopf'], ['dangerFg', 'Schrift auf Notruf'], ['ok', 'Erfolg']];

  M.views.design = {
    render: async function (box) {
      await M.siteCssLaden();
      M.kopf('Design', 'Gilt für Startseite, Info, Rechtliches, Event-Seiten und Team-Bereich');
      box.className = 'voll';
      var links = h('div', { class: 'links' }), rechts = h('div', { class: 'rechts vorschau-flaeche' });
      box.appendChild(h('div', { class: 'werkbank breit-links' }, links, rechts));
      var frame = h('iframe', { sandbox: 'allow-same-origin', title: 'Vorschau' });
      var buehne = h('div', { class: 'vorschau-buehne' + (Z.mobil ? ' mobil' : '') }, frame);
      var seitenWahl = h('select', { style: { width: 'auto' }, onchange: function () { Z.seite = seitenWahl.value; vorschau(); } },
        S.projekt.entwurf.seiten.map(function (s) { return h('option', { value: s.slug }, s.slug === '' ? 'Startseite' : s.title); }));
      seitenWahl.value = Z.seite;
      rechts.appendChild(h('div', { class: 'vorschau-leiste' }, h('b', null, 'Vorschau'), seitenWahl, h('span', { style: { flex: 1 } }),
        M.feldSegment([['0', 'Desktop'], ['1', 'Handy']], Z.mobil ? '1' : '0', function (v) { Z.mobil = v === '1'; buehne.classList.toggle('mobil', Z.mobil); })));
      rechts.appendChild(buehne);

      var d = S.projekt.entwurf.design = T.normalize(S.projekt.entwurf.design);
      var vt = null;
      function vorschau() {
        clearTimeout(vt);
        vt = setTimeout(function () {
          var s = S.projekt.entwurf.seiten.find(function (x) { return x.slug === Z.seite; }) || S.projekt.entwurf.seiten[0];
          [d.fonts.head, d.fonts.body, d.fonts.mono].forEach(M.schriftLaden);
          var y = frame.contentWindow ? frame.contentWindow.scrollY : 0;
          frame.srcdoc = M.vorschauDokument(s, d);
          frame.onload = function () { try { frame.contentWindow.scrollTo(0, y); } catch (e) { /* egal */ } };
        }, 120);
      }
      function geaendert(neuZeichnen) {
        M.entwurf('design', d);
        vorschau();
        if (neuZeichnen) zeichne();
        else aktualisiereKontrast();
      }

      var kontrastBox = null;
      function aktualisiereKontrast() {
        if (!kontrastBox) return;
        M.leeren(kontrastBox);
        T.contrastReport(d).forEach(function (r) {
          kontrastBox.appendChild(h('div', { class: 'z' }, h('span', { class: 'muster', style: { background: r.b, color: r.a } }, 'Aa'), r.was,
            h('span', { class: 'wert', style: { color: r.ok ? 'var(--accent)' : 'var(--danger)' } }, r.ratio.toFixed(1) + ' : 1 ' + (r.ok ? '✓' : '✗ min. ' + r.soll))));
        });
      }
      function besteSchrift(grund) { return T.contrast('#000000', grund) >= T.contrast('#ffffff', grund) ? '#000000' : '#ffffff'; }

      function zeichne() {
        M.leeren(links);
        kontrastBox = null;
        links.appendChild(h('div', { style: { marginBottom: '14px' } }, M.feldSegment([['stil', 'Stil'], ['farben', 'Farben'], ['schrift', 'Schrift'], ['layout', 'Layout'], ['form', 'Effekte'], ['icons', 'Icons'], ['css', 'CSS']], Z.bereich, function (v) { Z.bereich = v; zeichne(); })));
        var bereiche = { stil: stil, farben: farben, schrift: schrift, layout: layout, form: form, icons: icons, css: css };
        bereiche[Z.bereich]();
      }

      function stil() {
        var raster = h('div', { class: 'preset-raster' });
        Object.keys(T.PRESETS).forEach(function (k) {
          var p = T.PRESETS[k];
          raster.appendChild(h('button', { type: 'button', class: 'preset' + (d.preset === k ? ' aktiv' : ''), title: p.beschreibung, onclick: async function () {
            if (d.preset !== k && !await M.frage('Stil „' + p.name + '“ übernehmen?', 'Farben, Schriften, Formen und Effekte werden auf diesen Stil gesetzt. Deine Seiteninhalte bleiben.', 'Übernehmen')) return;
            d = S.projekt.entwurf.design = T.normalize({ preset: k });
            geaendert(true);
          } },
            h('div', { class: 'muster', style: { background: p.colors.bg, color: p.colors.fg, boxShadow: p.effects.shadow === 'versatz' ? 'inset 0 0 0 2px ' + p.colors.line : '' } },
              h('span', { class: 't', style: { fontFamily: M.familie(p.fonts.head), textTransform: p.fonts.headCase } }, 'Aa'),
              h('span', { class: 'k', style: { background: p.colors.accent, borderRadius: Math.min(p.shape.btnRadius, 7) + 'px', boxShadow: p.effects.shadow === 'versatz' ? '3px 3px 0 ' + p.effects.offsetColor : '' } })),
            h('div', { class: 'name' }, p.name)));
          M.schriftLaden(p.fonts.head);
        });
        links.appendChild(h('div', { class: 'karte' }, h('h3', null, 'Stilvorlagen'), h('p', { class: 'hinweis' }, (T.PRESETS[d.preset] || {}).beschreibung || ''), raster));
        links.appendChild(h('div', { class: 'karte' }, h('h3', null, 'Farben aus einer Grafik übernehmen'),
          h('p', { class: 'hinweis' }, 'SVG hochladen (z. B. dein Logo oder ein Plakat) – der Manager liest die Farben aus und schlägt eine Zuordnung vor.'),
          M.aktion('SVG wählen …', svgFarben, '', 'upload')));
        links.appendChild(h('div', { class: 'hinweis-box' }, 'Tipp: Bei allen Stilen sind die Kontraste geprüft (WCAG AA). Wenn du Farben änderst, zeigt „Farben“ sofort, ob alles lesbar bleibt.'));
      }

      async function svgFarben() {
        var dat = await M.k('datei.waehlen', { titel: 'Grafik wählen', filter: [{ name: 'SVG', extensions: ['svg'] }] });
        if (!dat.length) return;
        var s = SisFlyer.scan(dat[0].text, null);
        if (!s.ok || !s.farben.length) { M.toast('Keine Farben gefunden.', 'warn'); return; }
        var pal = s.farben.slice();
        var lum = function (c) { var r = T.hexToRgb(c) || [0, 0, 0]; return 0.2126 * r[0] + 0.7152 * r[1] + 0.0722 * r[2]; };
        var satt = function (c) { var r = T.hexToRgb(c) || [0, 0, 0]; return Math.max.apply(null, r) - Math.min.apply(null, r); };
        var nachLum = pal.slice().sort(function (a, b) { return lum(a) - lum(b); });
        var bunt = pal.slice().sort(function (a, b) { return satt(b) - satt(a); }).filter(function (c) { return satt(c) > 40; });
        var dunkel = T.isDark(d.colors.bg);
        var vorschlag = {
          bg: dunkel ? nachLum[0] : nachLum[nachLum.length - 1], fg: dunkel ? nachLum[nachLum.length - 1] : nachLum[0],
          accent: bunt[0] || d.colors.accent, accent2: bunt[1] || bunt[0] || d.colors.accent2,
        };
        var inhalt = h('div', null, h('div', { class: 'palette', style: { marginBottom: '14px' } }, pal.map(function (c) { return h('div', { class: 'farbe' }, h('span', { style: { width: '34px', height: '30px', borderRadius: '8px', background: c, border: '1px solid var(--line)' } }), c); })),
          h('div', { class: 'feld-reihe' }, ['bg', 'fg', 'accent', 'accent2'].map(function (k) {
            return M.feld({ key: k, label: { bg: 'Hintergrund', fg: 'Text', accent: 'Akzent', accent2: 'Akzent 2' }[k], art: 'select', optionen: pal.map(function (c) { return [c, c]; }) }, vorschlag);
          })));
        var ok = await M.dialog({ titel: 'Farben aus „' + dat[0].name + '“', inhalt: inhalt, knoepfe: [{ text: 'Abbrechen', art: 'leise', wert: false }, { text: 'Übernehmen', art: 'primaer', wert: true }] });
        if (!ok) return;
        Object.assign(d.colors, vorschlag);
        d.colors.bg2 = d.colors.bg;
        d.colors.accentFg = besteSchrift(d.colors.accent);
        d.colors.muted = mischen(d.colors.fg, d.colors.bg, 0.35);
        d.colors.line = mischen(d.colors.fg, d.colors.bg, 0.82);
        Z.bereich = 'farben';
        geaendert(true);
        M.toast('Farben übernommen – Kontraste unter „Farben“ prüfen.');
      }
      function mischen(a, b, t) {
        var x = T.hexToRgb(a), y = T.hexToRgb(b);
        if (!x || !y) return a;
        return '#' + x.map(function (v, i) { return ('0' + Math.round(v + (y[i] - v) * t).toString(16)).slice(-2); }).join('');
      }

      function farben() {
        var k = h('div', { class: 'karte' }, h('h3', null, 'Farben'));
        k.appendChild(h('div', { class: 'feld-reihe' }, FARBEN.map(function (f) { return M.feld({ key: f[0], label: f[1], art: 'color' }, d.colors, function () { geaendert(); }); })));
        var link = { link: d.colors.link || '' };
        k.appendChild(M.feld({ key: 'link', label: 'Eigene Linkfarbe', opt: 'leer = automatisch', art: 'text', platzhalter: '#…' }, link, function (kk, v) { if (!v || /^#[0-9a-f]{6}$/i.test(v)) { d.colors.link = v || undefined; geaendert(); } }));
        links.appendChild(k);
        kontrastBox = h('div', { class: 'kontrast-liste' });
        links.appendChild(h('div', { class: 'karte' }, h('div', { class: 'karte-kopf' }, h('h3', null, 'Lesbarkeit'), h('div', { class: 'rechts' }, M.knopf('Schriftfarben automatisch', function () {
          d.colors.accentFg = besteSchrift(d.colors.accent); d.colors.dangerFg = besteSchrift(d.colors.danger); geaendert(true);
        }, 'leise klein'))), kontrastBox, h('p', { class: 'hinweis', style: { marginTop: '10px' } }, 'Werte nach WCAG 2.1: Fließtext mindestens 4,5 : 1. Bei Rot ✗ ist es für manche Menschen schwer lesbar – gerade nachts, draußen, am Handy.')));
        aktualisiereKontrast();
      }

      function schrift() {
        var kat = S.info.katalog.schriften;
        // Eigene Schriften (Hausschriften + hochgeladene) zuerst
        var meins = function (x) { return x.eigen || /eigene Schrift/.test(x.lizenz || ''); };
        var opt = kat.filter(meins).map(function (s) { return [s.id, '★ ' + s.name + ' · eigene']; })
          .concat(kat.filter(function (x) { return !meins(x); }).map(function (s) { return [s.id, s.name + ' · ' + s.kategorie]; }));
        var muster = function (id, text) { M.schriftLaden(id); return h('div', { class: 'schrift-muster', style: { fontFamily: M.familie(id) } }, text); };
        var k = h('div', { class: 'karte' }, h('h3', null, 'Schriften'),
          M.feld({ key: 'head', label: 'Überschriften', art: 'select', optionen: opt }, d.fonts, function () { geaendert(true); }),
          muster(d.fonts.head, 'Etwas nicht okay? 8'),
          M.feld({ key: 'body', label: 'Fließtext', art: 'select', optionen: opt }, d.fonts, function () { geaendert(true); }),
          muster(d.fonts.body, 'Melde es anonym – das Team ist da.'),
          M.feld({ key: 'mono', label: 'Codes & Adressen', art: 'select', optionen: opt }, d.fonts, function () { geaendert(true); }),
          muster(d.fonts.mono, 'safespaceforall.de/e/sommerfest'));
        var info = kat.find(function (s) { return s.id === d.fonts.head; });
        if (info && info.hinweis) k.appendChild(h('p', { class: 'hinweis' }, info.hinweis));
        links.appendChild(k);
        links.appendChild(h('div', { class: 'karte' }, h('h3', null, 'Überschriften'),
          M.feld({ key: 'headWeight', label: 'Stärke', art: 'segment', optionen: [[400, 'normal'], [700, 'fett']] }, d.fonts, function (kk, v) { d.fonts.headWeight = Number(v); geaendert(); }),
          M.feld({ key: 'headCase', label: 'Schreibweise', art: 'segment', optionen: [['none', 'Normal'], ['uppercase', 'GROSS']] }, d.fonts, function () { geaendert(); }),
          M.feld({ key: 'headTracking', label: 'Laufweite', art: 'range', min: -0.06, max: 0.1, step: 0.005, einheit: ' em' }, d.fonts, function () { geaendert(); }),
          M.feld({ key: 'bodySize', label: 'Grundschriftgröße', art: 'range', min: 15, max: 21, einheit: ' px' }, d.fonts, function () { geaendert(); })));
        // Eigene Schriften verwalten
        var eigene = kat.filter(function (x) { return x.eigen; });
        var ek = h('div', { class: 'karte' }, h('div', { class: 'karte-kopf' }, h('h3', null, 'Eigene Schriften'), h('div', { class: 'rechts' }, M.aktion('Schrift hinzufügen …', schriftHinzu, 'klein', 'plus'))),
          h('p', { class: 'hinweis' }, 'WOFF2, WOFF, TTF oder OTF. Gilt für alle Projekte und für Flyer. Beim Veröffentlichen lädt der Manager benutzte Schriften auf die jeweilige Website.'));
        if (!eigene.length) ek.appendChild(h('p', { class: 'hinweis' }, 'Noch keine hinzugefügt.'));
        eigene.forEach(function (f) {
          M.schriftLaden(f.id);
          ek.appendChild(h('div', { class: 'zeile', style: { borderTop: '1px solid var(--line)', padding: '8px 0', flexWrap: 'nowrap' } },
            h('div', { style: { flex: 1, minWidth: 0 } }, h('div', { class: 'schrift-muster', style: { fontFamily: M.familie(f.id) } }, f.name + ' – Etwas nicht okay?'), h('small', { class: 'hinweis' }, (f.weights || []).map(function (w) { return w === 700 ? 'fett' : 'normal'; }).join(' + ') + ' · ' + f.format)),
            M.aktion('', async function () {
              if (!await M.frage('„' + f.name + '“ entfernen?', 'Seiten, die sie benutzen, fallen auf die Ersatzschrift zurück, bis du eine andere wählst.', 'Entfernen', true)) return;
              await M.k('schriften.entfernen', f.id); S.info = await M.k('app.info'); zeichne();
            }, 'leise klein', 'weg')));
        });
        links.appendChild(ek);
        links.appendChild(h('p', { class: 'hinweis' }, 'Alle Schriften liegen auf deinem Server (kein Google-Fonts-Abruf). Die eingebauten sind für kommerzielle Nutzung frei (SIL Open Font License), ★ = deine eigenen.'));
      }

      async function schriftHinzu() {
        var dat = await M.k('datei.waehlen', { titel: 'Schriftdatei wählen', filter: [{ name: 'Schriften', extensions: ['woff2', 'woff', 'ttf', 'otf'] }] });
        if (!dat.length) return;
        var vorschlag = dat[0].name.replace(/\.(woff2?|ttf|otf)$/i, '').replace(/[-_](regular|bold|normal|400|700)$/i, '').replace(/[-_]+/g, ' ');
        var fett = /bold|700|fett/i.test(dat[0].name);
        var w = await M.formDialog('Eigene Schrift', [
          { key: 'name', label: 'Name', wert: vorschlag, pflicht: true, hilfe: 'Gleicher Name wie eine schon hinzugefügte Schrift = weitere Stärke derselben Familie.' },
          { key: 'gewicht', label: 'Diese Datei ist', art: 'segment', wert: fett ? 700 : 400, optionen: [[400, 'normal'], [700, 'fett']] },
          { key: 'kategorie', label: 'Art', art: 'select', wert: 'hand', optionen: [['hand', 'Handschrift / Display'], ['sans', 'ohne Serifen'], ['serif', 'mit Serifen'], ['mono', 'Schreibmaschine']] },
        ], 'Hinzufügen', h('p', { class: 'hinweis' }, dat[0].name));
        if (!w) return;
        var r = await M.k('schriften.hinzufuegen', { pfad: dat[0].pfad, name: w.name, gewicht: w.gewicht, kategorie: w.kategorie });
        S.info = await M.k('app.info');
        M.toast('Schrift hinzugefügt – jetzt oben auswählbar.');
        zeichne();
        return r;
      }

      function layout() {
        var st = d.stil;
        var neu = function () { geaendert(true); };
        var still = function () { geaendert(); };
        // Hintergrund
        var hg = h('div', { class: 'karte' }, h('h3', null, 'Hintergrund'),
          M.feld({ key: 'hintergrund', label: 'Art', art: 'segment', optionen: [['einfarbig', 'einfarbig'], ['verlauf', 'Verlauf'], ['muster', 'Muster'], ['bild', 'Bild']] }, st, neu));
        if (st.hintergrund === 'verlauf') hg.appendChild(h('div', { class: 'feld-reihe' },
          M.feld({ key: 'farbe2', label: 'Zweite Farbe', art: 'color' }, Object.assign(st, { farbe2: st.farbe2 || d.colors.bg2 }), still),
          M.feld({ key: 'winkel', label: 'Richtung', art: 'range', min: 0, max: 360, step: 5, einheit: '°' }, st, still)));
        if (st.hintergrund === 'muster') hg.appendChild(h('div', null,
          M.feld({ key: 'muster', label: 'Muster', art: 'segment', optionen: [['punkte', 'Punkte'], ['raster', 'Raster'], ['streifen', 'Streifen'], ['wellen', 'Wellen']] }, st, still),
          M.feld({ key: 'musterStaerke', label: 'Deutlichkeit', art: 'range', min: 0.03, max: 0.35, step: 0.01 }, st, still)));
        if (st.hintergrund === 'bild') {
          var bildObj = { bild: st.bild ? { url: st.bild } : null };
          hg.appendChild(h('div', null,
            M.feld({ key: 'bild', label: 'Bild', art: 'bild', kind: 'hintergrund', maxPx: 2400, hilfe: 'Wird auf die Website hochgeladen. Ruhige Motive wirken am besten.' }, bildObj, function (k, v) { st.bild = v ? v.url : ''; still(); }),
            M.feld({ key: 'abdunkeln', label: 'Schleier in Hintergrundfarbe', art: 'range', min: 0, max: 0.95, step: 0.05, hilfe: 'Damit Text lesbar bleibt – lieber mehr als weniger.' }, st, still)));
        }
        links.appendChild(hg);
        // Kopf, Knöpfe, Überschriften
        links.appendChild(h('div', { class: 'karte' }, h('h3', null, 'Kopfzeile & Rahmen'),
          M.feld({ key: 'kopf', label: 'Kopfzeile', art: 'select', optionen: [['mitlaufend', 'bleibt beim Scrollen oben'], ['statisch', 'scrollt mit weg'], ['mittig', 'mittig, Menü darunter'], ['transparent', 'durchsichtig über dem Aufmacher']] }, st, still),
          M.feld({ key: 'deko', label: 'Verzierung', art: 'segment', optionen: [['keine', 'keine'], ['band', 'Absperrband'], ['linie', 'Linie oben']] }, st, still)));
        links.appendChild(h('div', { class: 'karte' }, h('h3', null, 'Text & Knöpfe'),
          M.feld({ key: 'akzent', label: 'Überschriften', art: 'segment', optionen: [['keiner', 'schlicht'], ['unterstrich', 'Strich'], ['balken', 'Balken'], ['hinterlegt', 'hinterlegt']] }, st, still),
          M.feld({ key: 'h1', label: 'Größe der Hauptüberschrift', art: 'segment', optionen: [['klein', 'klein'], ['normal', 'normal'], ['gross', 'groß'], ['riesig', 'riesig']] }, st, still),
          M.feld({ key: 'links', label: 'Links im Text', art: 'segment', optionen: [['unterstrichen', 'unterstrichen'], ['farbe', 'nur Farbe'], ['marker', 'Textmarker']] }, st, still),
          M.feld({ key: 'knoepfe', label: 'Knöpfe', art: 'segment', optionen: [['gefuellt', 'gefüllt'], ['umrandet', 'umrandet'], ['weich', 'weich']] }, st, still),
          M.feld({ key: 'knopfGross', label: 'Knöpfe in GROSSBUCHSTABEN', art: 'bool' }, st, still)));
        links.appendChild(h('div', { class: 'karte' }, h('h3', null, 'Aufteilung'),
          M.feld({ key: 'abstand', label: 'Abstände', art: 'segment', optionen: [['kompakt', 'kompakt'], ['normal', 'normal'], ['luftig', 'luftig']] }, st, still),
          M.feld({ key: 'karten', label: 'Karten', art: 'segment', optionen: [['standard', 'Fläche'], ['rahmen', 'nur Rahmen'], ['ohne', 'ohne']] }, st, still),
          M.feld({ key: 'einblenden', label: 'Bausteine beim Scrollen sanft einblenden', art: 'bool', hilfe: 'Ohne JavaScript; abgeschaltet, wenn im Gerät „Bewegung reduzieren“ an ist. Ältere Browser zeigen alles sofort.' }, st, still)));
        // Hell/Dunkel nach Gerät
        var opt = Object.keys(T.PRESETS).filter(function (k) { return T.isDark(T.PRESETS[k].colors.bg) !== T.isDark(d.colors.bg); }).map(function (k) { return [k, T.PRESETS[k].name]; });
        var mk = h('div', { class: 'karte' }, h('h3', null, 'Hell & dunkel'),
          M.feld({ key: 'modus', label: 'Farben', art: 'segment', optionen: [['fest', 'immer wie eingestellt'], ['auto', 'nach Gerät wechseln']] }, st, neu));
        if (st.modus === 'auto') {
          if (!opt.some(function (o) { return o[0] === st.zweit; })) st.zweit = opt.length ? opt[0][0] : '';
          mk.appendChild(M.feld({ key: 'zweit', label: (T.isDark(d.colors.bg) ? 'Helle' : 'Dunkle') + ' Variante (Farben aus Vorlage)', art: 'select', optionen: opt }, st, still));
          mk.appendChild(h('p', { class: 'hinweis' }, 'Wer am Handy den Dunkelmodus (bzw. hellen Modus) nutzt, sieht automatisch diese Farben. Vorschau: Windows-Einstellung „Farben“ umstellen.'));
        }
        links.appendChild(mk);
      }

      function form() {
        links.appendChild(h('div', { class: 'karte' }, h('h3', null, 'Formen'),
          M.feld({ key: 'radius', label: 'Rundung der Karten', art: 'range', min: 0, max: 32, einheit: ' px' }, d.shape, function () { geaendert(); }),
          M.feld({ key: 'radiusSm', label: 'Rundung der Felder', art: 'range', min: 0, max: 20, einheit: ' px' }, d.shape, function () { geaendert(); }),
          M.feld({ key: 'btnRadius', label: 'Rundung der Knöpfe', art: 'range', min: 0, max: 999, step: 1, einheit: ' px', hilfe: 'Ganz rechts = Pille' }, d.shape, function () { geaendert(); }),
          M.feld({ key: 'border', label: 'Rahmenstärke', art: 'range', min: 0, max: 4, step: 0.5, einheit: ' px' }, d.shape, function () { geaendert(); }),
          M.feld({ key: 'maxw', label: 'Maximale Breite', art: 'range', min: 800, max: 1400, step: 20, einheit: ' px' }, d.shape, function () { geaendert(); })));
        var e = d.effects;
        var k = h('div', { class: 'karte' }, h('h3', null, 'Effekte'),
          M.feld({ key: 'shadow', label: 'Schatten', art: 'segment', optionen: [['keiner', 'keiner'], ['weich', 'weich'], ['hart', 'hart'], ['versatz', 'Ebenen']] }, e, function () { geaendert(true); }));
        if (e.shadow === 'versatz') k.appendChild(h('div', null,
          M.feld({ key: 'offset', label: 'Versatz', art: 'range', min: 2, max: 14, einheit: ' px' }, e, function () { geaendert(); }),
          h('div', { class: 'feld-reihe' }, M.feld({ key: 'offsetColor', label: 'Ebene 1', art: 'color' }, e, function () { geaendert(); }), M.feld({ key: 'offsetColor2', label: 'Ebene 2', opt: 'optional', art: 'color' }, e, function () { geaendert(); }))));
        k.appendChild(M.feld({ key: 'grain', label: 'Körnung (Papier/Film)', art: 'range', min: 0, max: 0.2, step: 0.01 }, e, function () { geaendert(); }));
        k.appendChild(M.feld({ key: 'glow', label: 'Leuchten im Hintergrund', art: 'range', min: 0, max: 0.8, step: 0.01 }, e, function () { geaendert(); }));
        k.appendChild(M.feld({ key: 'glass', label: 'Milchglas-Karten', art: 'range', min: 0, max: 24, einheit: ' px' }, e, function () { geaendert(); }));
        k.appendChild(M.feld({ key: 'anim', label: 'Langsame Bewegung im Hintergrund', art: 'bool', hilfe: 'Wird bei „Bewegung reduzieren“ im Gerät automatisch abgeschaltet.' }, e, function () { geaendert(); }));
        links.appendChild(k);
      }

      function icons() {
        var ic = S.projekt.entwurf.icons || null;
        var basis = M.basis();
        var zeig = function (u) { return u ? (u.indexOf('/') === 0 ? basis + u : u) : ''; };
        var aktuell = ic ? zeig(ic.png32 || ic.svg) : 'assets/logo.svg';
        var k = h('div', { class: 'karte' }, h('h3', null, 'Favicon & App-Icon'),
          h('p', { class: 'hinweis' }, 'Erscheint im Browser-Tab, als Lesezeichen und auf dem Handy-Startbildschirm (auch für den Team-Bereich).'),
          h('div', { class: 'zeile', style: { margin: '10px 0 14px' } },
            ic ? [ic.svg ? h('img', { src: zeig(ic.svg), style: { width: '48px', height: '48px', borderRadius: '10px', background: 'var(--panel-3)' } }) : null,
              h('img', { src: zeig(ic.apple), style: { width: '48px', height: '48px', borderRadius: '10px' } }), h('img', { src: zeig(ic.png32), style: { width: '32px', height: '32px' } })]
              : h('span', { class: 'hinweis' }, 'Aktuell: Standard-Icon')),
          h('div', { class: 'zeile' },
            M.aktion('Eigenes Icon hochladen …', iconHochladen, 'primaer', 'upload'),
            M.knopf('Alternatives Icon', function () { S.projekt.entwurf.icons = { svg: '/assets/icons/alt/favicon.svg', png32: '/assets/icons/alt/favicon-32.png', apple: '/assets/icons/alt/apple-touch-icon.png', i192: '/assets/icons/alt/icon-192.png', i512: '/assets/icons/alt/icon-512.png' }; M.entwurf('icons', S.projekt.entwurf.icons, true); zeichne(); }, ''),
            ic ? M.knopf('Standard', function () { S.projekt.entwurf.icons = null; M.entwurf('icons', null, true); zeichne(); }, 'leise') : null));
        links.appendChild(k);
        links.appendChild(h('p', { class: 'hinweis' }, 'Am besten ein quadratisches SVG oder PNG ab 512 × 512 px. Der Manager erzeugt alle Größen (32, 180, 192, 512 px) selbst.'));
      }
      async function iconHochladen() {
        if (!M.online()) { M.toast('Erst die Website installieren – Icons liegen auf dem Server.', 'warn'); return; }
        var dat = await M.k('datei.waehlen', { titel: 'Icon wählen', filter: [{ name: 'Bilder', extensions: ['svg', 'png', 'jpg', 'jpeg', 'webp'] }] });
        if (!dat.length) return;
        var src = dat[0];
        var img = await M.bildLaden(src.dataUrl);
        var groessen = { png32: 32, apple: 180, i192: 192, i512: 512 };
        var out = {};
        if (src.mime === 'image/svg+xml') out.svg = (await M.k('medien.hochladen', S.projekt.id, { text: src.text, name: 'favicon.svg', kind: 'icon' })).url;
        for (var key of Object.keys(groessen)) {
          var n = groessen[key], c = document.createElement('canvas');
          c.width = c.height = n;
          var x = c.getContext('2d');
          if (key === 'apple') { x.fillStyle = d.colors.bg; x.fillRect(0, 0, n, n); } // iOS füllt Transparenz schwarz
          var w = img.naturalWidth || 512, hh = img.naturalHeight || 512, f = Math.min(n / w, n / hh) * (key === 'apple' ? 0.86 : 1);
          x.imageSmoothingQuality = 'high';
          x.drawImage(img, (n - w * f) / 2, (n - hh * f) / 2, w * f, hh * f);
          out[key] = (await M.k('medien.hochladen', S.projekt.id, { dataUrl: c.toDataURL('image/png'), name: 'icon-' + n + '.png', kind: 'icon' })).url;
        }
        if (!out.svg) out.svg = out.i512;
        S.projekt.entwurf.icons = out;
        M.entwurf('icons', out, true);
        zeichne();
        M.toast('Icons erzeugt. Nach „Veröffentlichen“ sind sie aktiv.');
      }

      function css() {
        var o = { designExtra: S.projekt.entwurf.designExtra || '' };
        links.appendChild(h('div', { class: 'karte' }, h('h3', null, 'Eigenes CSS'),
          h('p', { class: 'hinweis' }, 'Wird nach dem Design geladen und gilt auf allen Seiten. Für Feinheiten, die die Regler nicht können.'),
          M.feld({ key: 'designExtra', label: 'CSS', art: 'textarea', gross: true, code: true, platzhalter: '.site-header { border-bottom: 3px solid var(--accent); }\n.btn { letter-spacing: .02em; }' }, o, function (k, v) { S.projekt.entwurf.designExtra = v; M.entwurf('designExtra', v); vorschau(); })));
        links.appendChild(h('div', { class: 'karte' }, h('h3', null, 'Verfügbare Variablen'), h('pre', { class: 'mono hinweis', style: { whiteSpace: 'pre-wrap', margin: 0 } },
          '--bg --bg-2 --fg --muted --line --accent --accent-fg --accent-2\n--danger --danger-fg --ok --link\n--font-head --font-body --font-mono\n--radius --radius-sm --btn-radius --card-border --maxw\n--card-shadow --btn-shadow --fx-grain --fx-glow --fx-glass')));
      }

      zeichne();
      vorschau();
    },
  };
})();
