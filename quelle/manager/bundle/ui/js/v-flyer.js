/* Flyer & QR: Vorlage wählen oder eigene SVG hochladen, Texte/Farben/Schriften/Logos
   einstellen, als PNG, SVG, PDF (auch für Canva) oder Druckbogen ausgeben. */
(function () {
  'use strict';
  var M = window.M, h = M.h, S = M.S, F = window.SisFlyer;
  var Z = { flyer: null, liste: [], vorlagen: [], events: [], zoom: 'passend' };
  var speicherTimer = null;

  function neuerFlyer(ev) {
    var v = F.VORLAGEN[0];
    return {
      id: '', name: ev ? ev.name : 'Neuer Flyer', eventId: ev ? ev.id : null, vorlage: v.id, format: 'a5', urlArt: 'pfad', eigeneUrl: '',
      texte: { titel: F.STANDARD_TEXTE.titel, untertitel: F.STANDARD_TEXTE.untertitel, text: F.STANDARD_TEXTE.text, event: ev ? ev.name : '', datum: ev && ev.starts_at ? M.datum(ev.starts_at, false) : '' },
      farben: null, schrift: null, titelGewicht: 700, qrForm: 'eckig', qrLogo: false, logos: [], farbTausch: {}, schriftTausch: {},
    };
  }
  function eventVon(fl) { return Z.events.find(function (e) { return e.id === fl.eventId; }) || null; }
  function adressen(fl) {
    var ev = eventVon(fl), basis = M.basis();
    if (fl.urlArt === 'eigen' && fl.eigeneUrl) return { qr: fl.eigeneUrl, anzeige: fl.eigeneUrl.replace(/^https?:\/\//, '').replace(/\/$/, '') };
    if (!ev) return { qr: basis + '/', anzeige: basis.replace(/^https?:\/\//, '') };
    if (fl.urlArt === 'sub') { var sub = basis.replace(/^(https?:\/\/)/, '$1' + ev.slug + '.'); return { qr: sub + '/?q=1', anzeige: sub.replace(/^https?:\/\//, '') }; }
    return { qr: basis + '/e/' + ev.slug + '?q=1', anzeige: basis.replace(/^https?:\/\//, '') + '/e/' + ev.slug };
  }
  function vorlageInfo(fl) {
    if (String(fl.vorlage).indexOf('eigen:') === 0) return { eigen: Z.vorlagen.find(function (v) { return 'eigen:' + v.id === fl.vorlage; }) };
    return { intern: F.VORLAGEN.find(function (v) { return v.id === fl.vorlage; }) || F.VORLAGEN[0] };
  }
  function schriftIds(fl) {
    var vi = vorlageInfo(fl);
    var basis = vi.intern ? vi.intern.schrift : { titel: 'inter', text: 'inter', mono: 'jetbrains-mono' };
    return Object.assign({}, basis, fl.schrift || {});
  }
  function farben(fl) {
    var vi = vorlageInfo(fl);
    return Object.assign({}, vi.intern ? vi.intern.farben : { text: '#111111', qrFg: '#000000', qrBg: '#ffffff' }, fl.farben || {});
  }
  function daten(fl) {
    var a = adressen(fl), s = schriftIds(fl);
    return Object.assign({}, fl.texte, {
      url: fl.texte.url != null && fl.texte.url !== '' ? fl.texte.url : a.anzeige, qrUrl: a.qr,
      farben: farben(fl), schrift: { titel: M.familie(s.titel), text: M.familie(s.text), mono: M.familie(s.mono) },
      titelGewicht: fl.titelGewicht, qrForm: fl.qrForm, qrLogo: fl.qrLogo && fl.logos[0] ? { href: fl.logos[0].href } : null,
      logos: (fl.logos || []).filter(function (l, i) { return !(fl.qrLogo && i === 0); }),
    });
  }
  function masse(fl) {
    var vi = vorlageInfo(fl);
    if (vi.eigen) return { w: vi.eigen.mm.w, h: vi.eigen.mm.h };
    return F.FORMATE[fl.format] || F.FORMATE.a5;
  }
  /* Fertiges SVG. fontCss = eingebettete Schriften für den Export */
  function svgVon(fl, fontCss, beschnitt) {
    var vi = vorlageInfo(fl), d = daten(fl);
    // daten() liefert schon fertige CSS-Schriftfamilien
    var umg = { mess: M.mess, fontCss: fontCss, beschnitt: vi.eigen ? 0 : beschnitt };
    if (vi.eigen) {
      var tausch = {};
      Object.keys(fl.farbTausch || {}).forEach(function (k) { if (fl.farbTausch[k] && fl.farbTausch[k] !== k) tausch[k] = fl.farbTausch[k]; });
      var st = {};
      Object.keys(fl.schriftTausch || {}).forEach(function (k) { if (fl.schriftTausch[k]) st[k] = M.familie(fl.schriftTausch[k]); });
      var svg = F.fuellen(vi.eigen, d, umg, { farbTausch: tausch, schriftTausch: st, fontCss: fontCss });
      return svg.replace(/\sdata-bbi="\d+"/g, '');
    }
    return F.render(vi.intern.id, fl.format, d, umg);
  }
  async function schriftenLaden(fl) {
    var s = schriftIds(fl);
    await Promise.all([M.schriftLaden(s.titel), M.schriftLaden(s.text), M.schriftLaden(s.mono)].concat(Object.values(fl.schriftTausch || {}).filter(Boolean).map(M.schriftLaden), vorlagenSchriften(fl).map(M.schriftLaden)));
  }
  function verwendeteSchriften(fl) {
    var s = schriftIds(fl);
    return [s.titel, s.text, s.mono].concat(Object.values(fl.schriftTausch || {}).filter(Boolean), vorlagenSchriften(fl));
  }
  /* Schriftnamen aus einer eigenen SVG, die es im Katalog gibt (z. B. „Kirilir“, „Space Mono“) */
  function vorlagenSchriften(fl) {
    var vi = vorlageInfo(fl);
    if (!vi.eigen) return [];
    var kat = S.info.katalog.schriften;
    return (vi.eigen.schriften || []).map(function (n) {
      var f = kat.find(function (x) { return x.name.toLowerCase() === String(n).toLowerCase() || x.id === String(n).toLowerCase().replace(/\s+/g, '-'); });
      return f ? f.id : null;
    }).filter(Boolean);
  }

  /* ------------------------------------------------ Eigene SVG-Vorlage erkennen */
  async function vorlageEinlesen() {
    var dateien = await M.k('datei.waehlen', { titel: 'SVG-Vorlage wählen', filter: [{ name: 'SVG', extensions: ['svg'] }] });
    if (!dateien.length) return;
    var text = dateien[0].text;
    // Jedes Element nummerieren, damit sich Maße im echten DOM nachschlagen lassen
    var doc = new DOMParser().parseFromString(text, 'image/svg+xml');
    if (doc.getElementsByTagName('parsererror').length) throw new Error('Die Datei ist kein lesbares SVG.');
    var alle = doc.getElementsByTagName('*');
    for (var i = 0; i < alle.length; i++) alle[i].setAttribute('data-bbi', String(i));
    var markiert = new XMLSerializer().serializeToString(doc);
    var halter = h('div', { style: { position: 'absolute', left: '-10000px', top: '0', width: '800px', visibility: 'hidden' } });
    halter.innerHTML = markiert.replace(/<script[\s\S]*?<\/script>/gi, '');
    document.body.appendChild(halter);
    var live = halter.querySelector('svg');
    if (live && !live.getAttribute('width')) live.setAttribute('width', '800');
    var bbox = function (el) {
      var n = el.getAttribute('data-bbi');
      var le = n != null ? halter.querySelector('[data-bbi="' + n + '"]') : null;
      if (!le || typeof le.getBBox !== 'function') return null;
      try {
        var b = le.getBBox();
        var m = live.getScreenCTM().inverse().multiply(le.getScreenCTM());
        var pts = [[b.x, b.y], [b.x + b.width, b.y], [b.x, b.y + b.height], [b.x + b.width, b.y + b.height]].map(function (p) {
          return [m.a * p[0] + m.c * p[1] + m.e, m.b * p[0] + m.d * p[1] + m.f];
        });
        var xs = pts.map(function (p) { return p[0]; }), ys = pts.map(function (p) { return p[1]; });
        return { x: Math.min.apply(null, xs), y: Math.min.apply(null, ys), w: Math.max.apply(null, xs) - Math.min.apply(null, xs), h: Math.max.apply(null, ys) - Math.min.apply(null, ys) };
      } catch (e) { return null; }
    };
    var s;
    var stilVon = function (el) {
      var le = halter.querySelector('[data-bbi="' + el.getAttribute('data-bbi') + '"]');
      if (!le) return null;
      var tsp = le.querySelector('tspan') || le;
      var cs = getComputedStyle(tsp);
      return { size: parseFloat(cs.fontSize) || 0, family: cs.fontFamily, weight: parseInt(cs.fontWeight, 10) || 400 };
    };
    try { s = F.scan(markiert, { bbox: bbox, stil: stilVon }); } finally { halter.remove(); }
    if (!s.ok) throw new Error(s.fehler);
    var namen = { qr: 'QR-Code', titel: 'Titel', untertitel: 'Untertitel', text: 'Text', url: 'Adresse', event: 'Eventname', datum: 'Datum', code: 'Event-Code', logo: 'Logo' };
    var name = { name: dateien[0].name.replace(/\.svg$/i, '') };
    var ok = await M.dialog({ titel: 'Vorlage erkannt', breit: true, inhalt: [
      M.feld({ key: 'name', label: 'Name der Vorlage' }, name),
      h('p', { class: 'hinweis' }, 'Größe: ' + s.mm.w + ' × ' + s.mm.h + ' mm' + (s.format ? ' (entspricht ' + F.FORMATE[s.format].name + ')' : '')),
      h('div', { class: 'erkannt' }, s.felder.length ? s.felder.map(function (f) {
        return h('div', { class: 'z' }, h('span', { class: 'badge ' + (/geraten/.test(f.wie) ? 'gelb' : 'gruen') }, namen[f.rolle] || f.rolle), h('span', { class: 'hinweis' }, f.wie + (f.bbox ? ' · ' + Math.round(f.bbox.w) + '×' + Math.round(f.bbox.h) : '')));
      }) : h('div', { class: 'hinweis-box warn' }, 'Keine Felder erkannt.')),
      s.hinweise.length ? h('div', { class: 'hinweis-box warn', style: { marginTop: '10px' } }, s.hinweise.map(function (x) { return h('div', null, x); })) : null,
      h('details', { style: { marginTop: '12px' } }, h('summary', null, 'So bereitest du eine SVG-Vorlage vor'),
        h('p', { class: 'hinweis' }, 'In Illustrator, Inkscape, Affinity oder Figma die Ebenen/Objekte so benennen: qr, titel, untertitel, text, url, event, datum, code, logo (logo2 …). Ein Quadrat „qr“ wird durch den QR-Code ersetzt, ein Rechteck „titel“ wird zum Textfeld. Alternativ in Texte {{titel}}, {{url}} usw. schreiben – Schrift und Farbe bleiben dann erhalten. Beim Export „Ebenen-/Objektnamen als ID“ einschalten.')),
    ], knoepfe: [{ text: 'Abbrechen', art: 'leise', wert: false }, { text: 'Als Vorlage speichern', art: 'primaer', wert: true }] });
    if (!ok) return;
    var meta = await M.k('vorlagen.speichern', { name: name.name || 'Eigene Vorlage', w: s.w, h: s.h, mm: s.mm, format: s.format, felder: s.felder, farben: s.farben, schriften: s.schriften, hinweise: s.hinweise }, s.svg);
    Z.vorlagen = await M.k('vorlagen.liste');
    Z.flyer.vorlage = 'eigen:' + meta.id;
    Z.flyer.farbTausch = {}; Z.flyer.schriftTausch = {};
    M.toast('Vorlage gespeichert – steht in allen Projekten zur Verfügung.');
  }

  /* ------------------------------------------------ Export */
  async function exportSvg(fl) {
    await schriftenLaden(fl);
    var css = await M.k('schriften.eingebettet', verwendeteSchriften(fl));
    return svgVon(fl, css);
  }
  async function alsPng(svg, breitePx, hoehePx) {
    var img = await M.bildLaden('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg));
    var c = document.createElement('canvas');
    c.width = breitePx; c.height = hoehePx;
    var ctx = c.getContext('2d');
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/png');
  }
  function druckHtml(svgs, seiteW, seiteH, raster) {
    // %%FONTS%% ersetzt der Kern durch den Pfad zu den Schriftdateien
    var fonts = SisTheme.fontFaces(S.info.katalog, verwendeteSchriften(Z.flyer), '%%FONTS%%');
    var html = '<!doctype html><html><head><meta charset="utf-8"><style>' + fonts + '@page{size:' + seiteW + 'mm ' + seiteH + 'mm;margin:0}html,body{margin:0;padding:0}'
      + '.seite{width:' + seiteW + 'mm;height:' + seiteH + 'mm;position:relative;overflow:hidden;page-break-after:always}'
      + '.stueck{position:absolute}.stueck svg{display:block;width:100%;height:100%}.marke{position:absolute;background:#999}</style></head><body>';
    svgs.forEach(function (svg) {
      html += '<div class="seite">';
      raster.forEach(function (r) {
        html += '<div class="stueck" style="left:' + r.x + 'mm;top:' + r.y + 'mm;width:' + r.w + 'mm;height:' + r.h + 'mm">' + svg + '</div>';
      });
      if (raster.length > 1) raster.forEach(function (r) {
        // Schnittmarken außen an den Ecken
        [[r.x, r.y], [r.x + r.w, r.y], [r.x, r.y + r.h], [r.x + r.w, r.y + r.h]].forEach(function (p) {
          html += '<div class="marke" style="left:' + (p[0] - 0.1) + 'mm;top:' + (p[1] - 3) + 'mm;width:0.2mm;height:2mm"></div><div class="marke" style="left:' + (p[0] - 3) + 'mm;top:' + (p[1] - 0.1) + 'mm;width:2mm;height:0.2mm"></div>';
        });
      });
      html += '</div>';
    });
    return html + '</body></html>';
  }

  /* ------------------------------------------------ Ansicht */
  M.views.flyer = {
    verlassen: function () { clearTimeout(speicherTimer); if (Z.flyer && Z.flyer.id) M.k('flyer.speichern', S.projekt.id, Z.flyer); },
    render: async function (box, opts) {
      M.kopf('Flyer & QR', 'Aushänge, Flyer, Sticker und Social-Bilder – für jedes Event');
      box.className = 'voll';
      Z.liste = await M.k('flyer.liste', S.projekt.id);
      Z.vorlagen = await M.k('vorlagen.liste');
      Z.events = [];
      if (M.online()) { try { Z.events = (await M.api('GET', '/events')).events.filter(function (e) { return e.status !== 'archived'; }); } catch (e) { /* offline weiter */ } }
      if (opts.eventId) {
        var ev = Z.events.find(function (e) { return e.id === opts.eventId; });
        Z.flyer = Z.liste.find(function (f) { return f.eventId === opts.eventId; }) || neuerFlyer(ev);
      } else if (!Z.flyer || (Z.flyer.id && !Z.liste.some(function (f) { return f.id === Z.flyer.id; }))) Z.flyer = Z.liste[0] || neuerFlyer(Z.events[0]);

      var links = h('div', { class: 'links' }), rechts = h('div', { class: 'rechts vorschau-flaeche' });
      box.appendChild(h('div', { class: 'werkbank breit-links' }, links, rechts));
      var buehne = h('div', { class: 'flyer-buehne' }), blatt = h('div', { class: 'blatt' });
      buehne.appendChild(blatt);
      var info = h('span', { class: 'hinweis mono info' });
      var qrWarnung = h('span', { class: 'badge gelb versteckt' });
      rechts.appendChild(h('div', { class: 'vorschau-leiste' }, info, qrWarnung,
        M.aktion('Nur QR-Code', exportQr, 'leise klein', 'flyer'),
        M.feldSegment([['passend', 'Ganz'], ['100', '100 %']], Z.zoom, function (v) { Z.zoom = v; zeichne(); })));
      rechts.appendChild(buehne);
      rechts.appendChild(h('div', { class: 'vorschau-leiste', style: { borderTop: '1px solid var(--line)', borderBottom: 0, flexWrap: 'wrap' } },
        M.aktion('PNG', exportPng, 'primaer', 'download'),
        M.aktion('PDF', exportPdf, '', 'download'),
        M.aktion('SVG', exportSvgDatei, '', 'download'),
        M.aktion('Druckbogen A4', exportBogen, '', 'drucken'),
        M.aktion('Drucken …', drucken, 'leise', 'drucken')));

      var zeichneTimer = null;
      function geaendert(sofort) {
        clearTimeout(zeichneTimer);
        zeichneTimer = setTimeout(zeichne, sofort ? 0 : 120);
        clearTimeout(speicherTimer);
        speicherTimer = setTimeout(async function () {
          var neu = !Z.flyer.id;
          var gespeichert = await M.k('flyer.speichern', S.projekt.id, Z.flyer);
          Z.flyer.id = gespeichert.id;
          if (neu) { Z.liste = await M.k('flyer.liste', S.projekt.id); formular(); }
        }, 700);
      }
      async function zeichne() {
        await schriftenLaden(Z.flyer);
        var m = masse(Z.flyer);
        try { blatt.innerHTML = svgVon(Z.flyer); } catch (e) { blatt.innerHTML = ''; blatt.appendChild(h('div', { class: 'hinweis-box gefahr', style: { lineHeight: 1.5 } }, e.message)); return; }
        var verfuegbar = { w: buehne.clientWidth - 56, h: buehne.clientHeight - 56 };
        var pxProMm = Z.zoom === '100' ? 96 / 25.4 : Math.min(verfuegbar.w / m.w, verfuegbar.h / m.h);
        blatt.style.width = Math.round(m.w * pxProMm) + 'px';
        blatt.style.height = Math.round(m.h * pxProMm) + 'px';
        var a = adressen(Z.flyer);
        info.textContent = m.w + ' × ' + m.h + ' mm  ·  QR → ' + a.qr;
        var c = farben(Z.flyer), q = F.qrPruefen(c.qrFg, c.qrBg);
        qrWarnung.classList.toggle('versteckt', q.ok);
        qrWarnung.textContent = q.hinweis || '';
      }
      new ResizeObserver(function () { if (S.tab === 'flyer') zeichne(); }).observe(buehne);

      /* -------- Formular links */
      function formular() {
        var fl = Z.flyer;
        M.leeren(links);
        // Gespeicherte Flyer
        var wahl = h('select', { onchange: function () {
          if (wahl.value === '__neu') { Z.flyer = neuerFlyer(Z.events[0]); } else Z.flyer = JSON.parse(JSON.stringify(Z.liste.find(function (f) { return f.id === wahl.value; })));
          formular(); zeichne();
        } }, Z.liste.map(function (f) { return h('option', { value: f.id }, f.name); }), h('option', { value: '__neu' }, '+ Neuer Flyer'));
        wahl.value = fl.id || '__neu';
        links.appendChild(h('div', { class: 'zeile', style: { marginBottom: '14px', flexWrap: 'nowrap' } }, wahl,
          M.knopf('', function () { var k = JSON.parse(JSON.stringify(fl)); k.id = ''; k.name += ' (Kopie)'; Z.flyer = k; geaendert(true); formular(); }, 'leise klein', 'kopie'),
          fl.id ? M.knopf('', async function () { if (!await M.frage('Flyer löschen?', '„' + fl.name + '“ wird aus der Liste entfernt.', 'Löschen', true)) return; await M.k('flyer.loeschen', S.projekt.id, fl.id); Z.liste = await M.k('flyer.liste', S.projekt.id); Z.flyer = Z.liste[0] || neuerFlyer(Z.events[0]); formular(); zeichne(); }, 'leise klein', 'weg') : null));
        links.appendChild(M.feld({ key: 'name', label: 'Name (nur für dich)' }, fl, function () { geaendert(); }));

        // Wohin führt der QR-Code?
        var ziel = h('div', { class: 'karte', style: { padding: '14px' } }, h('h3', null, 'QR-Code führt zu'));
        ziel.appendChild(M.feld({ key: 'eventId', label: 'Event', art: 'select', optionen: [['', '– Startseite (Code eingeben) –']].concat(Z.events.map(function (e) { return [String(e.id), e.name]; })) },
          { eventId: fl.eventId ? String(fl.eventId) : '' }, function (k, v) {
            fl.eventId = v ? Number(v) : null;
            var ev = eventVon(fl);
            if (ev) { fl.texte.event = ev.name; fl.texte.datum = ev.starts_at ? M.datum(ev.starts_at, false) : ''; if (fl.name === 'Neuer Flyer') fl.name = ev.name; }
            formular(); geaendert();
          }));
        if (!Z.events.length) ziel.appendChild(h('p', { class: 'hinweis' }, M.online() ? 'Noch keine Events – unter „Events“ anlegen.' : 'Website nicht verbunden – Events erscheinen nach der Installation.'));
        ziel.appendChild(M.feld({ key: 'urlArt', label: 'Adresse', art: 'segment', optionen: [['pfad', '/e/code'], ['sub', 'Subdomain'], ['eigen', 'Eigene']] }, fl, function () { formular(); geaendert(); }));
        if (fl.urlArt === 'sub') ziel.appendChild(h('p', { class: 'hinweis' }, 'Nur wählen, wenn die Subdomain im Hostinger-hPanel angelegt ist (zeigt auf public_html).'));
        if (fl.urlArt === 'eigen') ziel.appendChild(M.feld({ key: 'eigeneUrl', label: 'Eigene Adresse', art: 'url', platzhalter: 'https://…' }, fl, function () { geaendert(); }));
        ziel.appendChild(h('p', { class: 'hinweis', style: { margin: 0 } }, 'Scans werden ohne Cookies gezählt (Statistik → QR-Scans).'));
        links.appendChild(ziel);

        // Vorlage
        var vorlagenBox = h('div', { class: 'karte', style: { padding: '14px' } }, h('div', { class: 'karte-kopf' }, h('h3', null, 'Vorlage'), h('div', { class: 'rechts' }, M.aktion('SVG hochladen', async function () { await vorlageEinlesen(); formular(); geaendert(true); }, 'klein', 'upload'))));
        var raster = h('div', { class: 'vorlagen-raster' });
        F.VORLAGEN.forEach(function (v) {
          var mini = h('div', { class: 'mini' });
          try { mini.innerHTML = F.render(v.id, 'a5', Object.assign({}, daten(Object.assign({}, fl, { farben: null, schrift: null, vorlage: v.id })), { farben: v.farben, schrift: { titel: M.familie(v.schrift.titel), text: M.familie(v.schrift.text), mono: M.familie(v.schrift.mono) }, logos: [] }), { mess: M.mess }); } catch (e) { /* egal */ }
          raster.appendChild(h('button', { type: 'button', class: 'vorlage-kachel' + (fl.vorlage === v.id ? ' aktiv' : ''), title: v.beschreibung, onclick: function () { fl.vorlage = v.id; fl.farben = null; fl.schrift = null; formular(); geaendert(true); } }, mini, v.name));
        });
        Z.vorlagen.forEach(function (v) {
          var mini = h('div', { class: 'mini' }, h('span', { class: 'hinweis' }, 'SVG'));
          raster.appendChild(h('button', { type: 'button', class: 'vorlage-kachel' + (fl.vorlage === 'eigen:' + v.id ? ' aktiv' : ''), title: v.name, onclick: function () { fl.vorlage = 'eigen:' + v.id; fl.farbTausch = {}; fl.schriftTausch = {}; formular(); geaendert(true); } }, mini, v.name));
        });
        vorlagenBox.appendChild(raster);
        var vi = vorlageInfo(fl);
        if (vi.intern) {
          vorlagenBox.appendChild(h('p', { class: 'hinweis', style: { margin: '10px 0 0' } }, vi.intern.beschreibung));
          vorlagenBox.appendChild(h('div', { style: { marginTop: '12px' } }, M.feld({ key: 'format', label: 'Format', art: 'select', optionen: Object.keys(F.FORMATE).map(function (k) { return [k, F.FORMATE[k].name + ' · ' + F.FORMATE[k].w + '×' + F.FORMATE[k].h + ' mm']; }) }, fl, function () { geaendert(true); })));
        } else if (vi.eigen) {
          vorlagenBox.appendChild(h('div', { class: 'zeile', style: { marginTop: '10px' } }, h('span', { class: 'hinweis' }, vi.eigen.mm.w + ' × ' + vi.eigen.mm.h + ' mm · ' + vi.eigen.felder.length + ' Felder erkannt'),
            M.knopf('Vorlage entfernen', async function () {
              if (!await M.frage('Eigene Vorlage löschen?', 'Flyer, die sie benutzen, fallen auf „Klar“ zurück.', 'Löschen', true)) return;
              await M.k('vorlagen.loeschen', vi.eigen.id); Z.vorlagen = await M.k('vorlagen.liste'); fl.vorlage = 'klar'; formular(); geaendert(true);
            }, 'leise klein gefahr')));
        }
        links.appendChild(vorlagenBox);

        // Texte
        var texte = h('div', { class: 'karte', style: { padding: '14px' } }, h('h3', null, 'Texte'));
        [['titel', 'Titel'], ['untertitel', 'Untertitel', 'textarea'], ['text', 'Kleingedrucktes', 'textarea'], ['event', 'Eventname'], ['datum', 'Datum'], ['url', 'Adresse auf dem Flyer']].forEach(function (t) {
          texte.appendChild(M.feld({ key: t[0], label: t[1], art: t[2] || 'text', platzhalter: t[0] === 'url' ? adressen(fl).anzeige : '' }, fl.texte, function () { geaendert(); }));
        });
        texte.querySelectorAll('textarea').forEach(function (t) { t.style.minHeight = '56px'; });
        texte.appendChild(h('p', { class: 'hinweis', style: { margin: 0 } }, 'Leere Felder verschwinden vom Flyer. Zeilenumbruch im Titel: Enter im Feld „Untertitel“ geht, im Titel bricht automatisch um.'));
        links.appendChild(texte);

        // Farben
        var c = farben(fl);
        var farbBox = h('div', { class: 'karte', style: { padding: '14px' } }, h('div', { class: 'karte-kopf' }, h('h3', null, 'Farben'), h('div', { class: 'rechts' },
          M.knopf('Aus Website-Design', function () {
            var d = SisTheme.normalize(S.projekt.entwurf.design).colors;
            fl.farben = { hg: d.bg, flaeche: d.bg2, text: d.fg, akzent: d.accent, akzent2: d.accent2, bandText: d.accentFg, qrFg: SisTheme.isDark(d.bg) ? '#000000' : d.fg, qrBg: '#ffffff' };
            formular(); geaendert(true);
          }, 'leise klein'),
          fl.farben ? M.knopf('Zurücksetzen', function () { fl.farben = null; formular(); geaendert(true); }, 'leise klein') : null)));
        if (vi.intern) {
          var fo = Object.assign({}, c);
          var namen = { hg: 'Hintergrund', flaeche: 'Fläche', text: 'Text', akzent: 'Akzent', akzent2: 'Akzent 2', bandText: 'Text auf Band', qrFg: 'QR-Code', qrBg: 'QR-Hintergrund' };
          farbBox.appendChild(h('div', { class: 'feld-reihe' }, Object.keys(namen).filter(function (k) { return k in c; }).map(function (k) {
            return M.feld({ key: k, label: namen[k], art: 'color' }, fo, function (kk, v) { fl.farben = Object.assign({}, c, fl.farben || {}); fl.farben[kk] = v; geaendert(); });
          })));
        } else if (vi.eigen) {
          farbBox.appendChild(h('p', { class: 'hinweis' }, 'Farben aus deiner Vorlage – zum Umfärben anklicken:'));
          var pal = h('div', { class: 'palette' });
          vi.eigen.farben.forEach(function (alt) {
            var inp = h('input', { type: 'color', value: (fl.farbTausch && fl.farbTausch[alt]) || alt, oninput: function () { fl.farbTausch = Object.assign({}, fl.farbTausch); fl.farbTausch[alt] = inp.value; geaendert(); } });
            pal.appendChild(h('label', { class: 'farbe' }, inp, alt));
          });
          farbBox.appendChild(pal);
          var qf = { qrFg: c.qrFg, qrBg: c.qrBg, text: c.text };
          farbBox.appendChild(h('div', { class: 'feld-reihe', style: { marginTop: '12px' } },
            M.feld({ key: 'qrFg', label: 'QR-Code', art: 'color' }, qf, function (k, v) { fl.farben = Object.assign({}, fl.farben, qf); geaendert(); }),
            M.feld({ key: 'qrBg', label: 'QR-Hintergrund', art: 'color' }, qf, function () { fl.farben = Object.assign({}, fl.farben, qf); geaendert(); }),
            M.feld({ key: 'text', label: 'Text in Textfeldern', art: 'color' }, qf, function () { fl.farben = Object.assign({}, fl.farben, qf); geaendert(); })));
        }
        links.appendChild(farbBox);

        // Schriften
        var kat = S.info.katalog.schriften.map(function (s) { return [s.id, s.name + ' · ' + s.kategorie]; });
        var sf = h('div', { class: 'karte', style: { padding: '14px' } }, h('h3', null, 'Schriften'));
        var sch = schriftIds(fl);
        var so = Object.assign({}, sch);
        sf.appendChild(M.feld({ key: 'titel', label: 'Titel', art: 'select', optionen: kat }, so, function () { fl.schrift = Object.assign({}, so); geaendert(); }));
        sf.appendChild(M.feld({ key: 'text', label: 'Text', art: 'select', optionen: kat }, so, function () { fl.schrift = Object.assign({}, so); geaendert(); }));
        sf.appendChild(M.feld({ key: 'mono', label: 'Adresse / Datum', art: 'select', optionen: kat }, so, function () { fl.schrift = Object.assign({}, so); geaendert(); }));
        sf.appendChild(M.feld({ key: 'titelGewicht', label: 'Titel', art: 'segment', optionen: [[400, 'normal'], [700, 'fett']] }, fl, function (k, v) { fl.titelGewicht = Number(v); geaendert(); }));
        if (vi.eigen && vi.eigen.schriften.length) {
          sf.appendChild(h('p', { class: 'hinweis' }, 'Schriften in deiner Vorlage ersetzen (z. B. wenn sie auf diesem Rechner fehlen):'));
          vi.eigen.schriften.forEach(function (alt) {
            var o = { v: (fl.schriftTausch || {})[alt] || '' };
            sf.appendChild(M.feld({ key: 'v', label: alt, art: 'select', optionen: [['', '– beibehalten –']].concat(kat) }, o, function (k, v) { fl.schriftTausch = Object.assign({}, fl.schriftTausch); fl.schriftTausch[alt] = v; geaendert(); }));
          });
        }
        links.appendChild(sf);

        // QR & Logos
        var ql = h('div', { class: 'karte', style: { padding: '14px' } }, h('h3', null, 'QR-Code & Logos'));
        ql.appendChild(M.feld({ key: 'qrForm', label: 'Form der Punkte', art: 'segment', optionen: [['eckig', 'eckig'], ['weich', 'weich'], ['punkte', 'Punkte']] }, fl, function () { geaendert(); }));
        var logoListe = h('div', { class: 'zeile' });
        (fl.logos || []).forEach(function (l, i) {
          logoListe.appendChild(h('div', { class: 'bild-wahl' }, h('img', { src: l.href, alt: '' }), M.knopf('', function () { fl.logos.splice(i, 1); formular(); geaendert(); }, 'leise klein', 'x')));
        });
        logoListe.appendChild(M.aktion('Logo hinzufügen', async function () {
          var d = await M.k('datei.waehlen', { titel: 'Logo wählen', filter: [{ name: 'Bilder', extensions: ['png', 'jpg', 'jpeg', 'webp', 'svg'] }] });
          if (!d.length) return;
          var k = await M.verkleinern(d[0], 1200, 'image/png');
          var img = await M.bildLaden(k.dataUrl);
          fl.logos = (fl.logos || []).concat([{ href: k.dataUrl, w: img.naturalWidth || 300, h: img.naturalHeight || 150 }]);
          formular(); geaendert();
        }, 'klein', 'plus'));
        ql.appendChild(logoListe);
        if ((fl.logos || []).length) ql.appendChild(M.feld({ key: 'qrLogo', label: 'Erstes Logo in die Mitte des QR-Codes', art: 'bool', hilfe: 'Der Code bekommt dafür mehr Fehlerkorrektur. Danach unbedingt mit dem Handy testen.' }, fl, function () { geaendert(); }));
        links.appendChild(ql);
      }

      /* -------- Export-Aktionen */
      function dateiname(endung) { return (Z.flyer.name || 'flyer').toLowerCase().replace(/[^a-z0-9äöüß]+/g, '-').replace(/^-|-$/g, '') + '-' + (vorlageInfo(Z.flyer).eigen ? 'eigen' : Z.flyer.format) + '.' + endung; }
      async function exportPng() {
        var m = masse(Z.flyer);
        var wahl = { dpi: '300' };
        var ok = await M.dialog({ titel: 'Als PNG speichern', inhalt: M.feld({ key: 'dpi', label: 'Auflösung', art: 'segment', optionen: [['150', '150 dpi (Bildschirm)'], ['300', '300 dpi (Druck)'], ['600', '600 dpi']] }, wahl), knoepfe: [{ text: 'Abbrechen', art: 'leise', wert: false }, { text: 'Speichern', art: 'primaer', wert: true }] });
        if (!ok) return;
        var svg = await exportSvg(Z.flyer);
        var dpi = Number(wahl.dpi);
        var url = await alsPng(svg, Math.round(m.w / 25.4 * dpi), Math.round(m.h / 25.4 * dpi));
        var p = await M.k('datei.speichern', { vorschlag: dateiname('png'), filter: [{ name: 'PNG', extensions: ['png'] }], dataUrl: url });
        if (p) { M.toast('Gespeichert'); M.k('datei.zeigen', p); }
      }
      async function exportSvgDatei() {
        var svg = await exportSvg(Z.flyer);
        var p = await M.k('datei.speichern', { vorschlag: dateiname('svg'), filter: [{ name: 'SVG', extensions: ['svg'] }], text: '<?xml version="1.0" encoding="UTF-8"?>\n' + svg });
        if (p) { M.toast('SVG gespeichert – Schriften sind eingebettet.'); M.k('datei.zeigen', p); }
      }
      async function exportPdf() {
        var m = masse(Z.flyer);
        var wahl = { art: 'normal' };
        var eigen = !!vorlageInfo(Z.flyer).eigen;
        var ok = await M.dialog({ titel: 'Als PDF speichern', inhalt: [
          M.feld({ key: 'art', label: 'Wofür?', art: 'segment', optionen: [['normal', 'Bildschirm, Canva, selbst drucken'], ['druckerei', 'Druckerei (3 mm Beschnitt)']] }, wahl),
          eigen ? h('p', { class: 'hinweis' }, 'Bei eigenen SVG-Vorlagen bitte den Beschnitt schon in der Vorlage anlegen.') : h('p', { class: 'hinweis' }, 'Mit Beschnitt wird die PDF ringsum 3 mm größer, Hintergründe laufen bis an den Rand – so bleiben nach dem Schneiden keine weißen Blitzer.')],
          knoepfe: [{ text: 'Abbrechen', art: 'leise', wert: false }, { text: 'Speichern', art: 'primaer', wert: true }] });
        if (!ok) return;
        var b = wahl.art === 'druckerei' && !eigen ? 3 : 0;
        await schriftenLaden(Z.flyer);
        var W = m.w + 2 * b, H = m.h + 2 * b;
        var p = await M.k('pdf.erzeugen', { html: druckHtml([svgVon(Z.flyer, undefined, b)], W, H, [{ x: 0, y: 0, w: W, h: H }]), breiteMm: W, hoeheMm: H, vorschlag: dateiname('pdf').replace(/\.pdf$/, b ? '-beschnitt-3mm.pdf' : '.pdf') });
        if (p) {
          M.dialog({ titel: 'PDF gespeichert', inhalt: [h('p', null, p),
            h('div', { class: 'hinweis-box' }, h('b', null, 'In Canva weiterbearbeiten: '), 'In Canva auf „Erstellen“ → „Importieren“ und diese PDF wählen. Texte bleiben dort bearbeitbar, Schrift und Farben kannst du in Canva ändern.' + (b ? ' Für die Druckerei: Endformat ' + m.w + ' × ' + m.h + ' mm, Datei mit 3 mm Beschnitt ringsum (' + W + ' × ' + H + ' mm).' : ''))],
            knoepfe: [{ text: 'Im Ordner zeigen', art: '', wert: 'z' }, { text: 'OK', art: 'primaer', wert: true }] }).then(function (w) { if (w === 'z') M.k('datei.zeigen', p); });
        }
      }
      function bogenRaster() {
        var m = masse(Z.flyer), n = F.nutzen(m);
        var bw = n.quer ? 297 : 210, bh = n.quer ? 210 : 297;
        var ox = (bw - n.sp * m.w) / 2, oy = (bh - n.ze * m.h) / 2, r = [];
        for (var y = 0; y < n.ze; y++) for (var x = 0; x < n.sp; x++) r.push({ x: ox + x * m.w, y: oy + y * m.h, w: m.w, h: m.h });
        return { bw: bw, bh: bh, raster: r, n: n.n };
      }
      async function exportBogen() {
        await schriftenLaden(Z.flyer);
        var b = bogenRaster();
        if (b.n < 1) { M.toast('Dieses Format passt nicht auf A4.', 'warn'); return; }
        var p = await M.k('pdf.erzeugen', { html: druckHtml([svgVon(Z.flyer)], b.bw, b.bh, b.raster), breiteMm: b.bw, hoeheMm: b.bh, vorschlag: dateiname('pdf').replace(/\.pdf$/, '-a4-bogen-' + b.n + 'fach.pdf') });
        if (p) { M.toast(b.n + ' Stück pro A4-Blatt, mit Schnittmarken.'); M.k('datei.zeigen', p); }
      }
      async function drucken() {
        await schriftenLaden(Z.flyer);
        var b = bogenRaster();
        var r = await M.k('drucken', { html: druckHtml([svgVon(Z.flyer)], b.bw, b.bh, b.raster) });
        if (r && !r.ok && r.grund && r.grund !== 'cancelled') M.toast('Drucken: ' + r.grund, 'warn');
      }
      async function exportQr() {
        var a = adressen(Z.flyer), c = farben(Z.flyer);
        var o = { px: '2048', form: Z.flyer.qrForm, fg: c.qrFg, bg: c.qrBg, transparent: false };
        var vorschau = h('div', { style: { width: '180px', height: '180px', margin: '0 auto 12px', background: '#fff', borderRadius: '8px', overflow: 'hidden' } });
        var mal = function () { vorschau.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">' + F.qrSvg(a.qr, 0, 0, 100, { fg: o.fg, bg: o.transparent ? 'none' : o.bg, form: o.form, ruhe: 4 }) + '</svg>'; };
        mal();
        var ok = await M.dialog({ titel: 'Nur den QR-Code speichern', inhalt: [vorschau, h('p', { class: 'mono hinweis', style: { textAlign: 'center' } }, a.qr),
          M.feld({ key: 'form', label: 'Form', art: 'segment', optionen: [['eckig', 'eckig'], ['weich', 'weich'], ['punkte', 'Punkte']] }, o, mal),
          h('div', { class: 'feld-reihe' }, M.feld({ key: 'fg', label: 'Farbe', art: 'color' }, o, mal), M.feld({ key: 'bg', label: 'Hintergrund', art: 'color' }, o, mal)),
          M.feld({ key: 'transparent', label: 'Durchsichtiger Hintergrund', art: 'bool' }, o, mal),
          M.feld({ key: 'px', label: 'Größe (PNG)', art: 'segment', optionen: [['512', '512 px'], ['1024', '1024 px'], ['2048', '2048 px'], ['4096', '4096 px']] }, o)],
          knoepfe: [{ text: 'Abbrechen', art: 'leise', wert: null }, { text: 'SVG', wert: 'svg' }, { text: 'PNG', art: 'primaer', wert: 'png' }] });
        if (!ok) return;
        var svg = '<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="1000" viewBox="0 0 100 100">' + F.qrSvg(a.qr, 0, 0, 100, { fg: o.fg, bg: o.transparent ? 'none' : o.bg, form: o.form, ruhe: 4 }) + '</svg>';
        var name = 'qr-' + (eventVon(Z.flyer) ? eventVon(Z.flyer).slug : 'start');
        var p;
        if (ok === 'svg') p = await M.k('datei.speichern', { vorschlag: name + '.svg', filter: [{ name: 'SVG', extensions: ['svg'] }], text: svg });
        else {
          var img = await M.bildLaden('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg));
          var cv = document.createElement('canvas'); cv.width = cv.height = Number(o.px);
          var cx = cv.getContext('2d'); cx.imageSmoothingEnabled = false; cx.drawImage(img, 0, 0, cv.width, cv.height);
          p = await M.k('datei.speichern', { vorschlag: name + '.png', filter: [{ name: 'PNG', extensions: ['png'] }], dataUrl: cv.toDataURL('image/png') });
        }
        if (p) { M.toast('QR-Code gespeichert'); M.k('datei.zeigen', p); }
      }

      formular();
      zeichne();
    },
  };
})();
