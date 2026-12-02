/* Flyer & QR: eingebaute Vorlagen, eigene SVG-Vorlagen erkennen und füllen,
   QR-Code als Vektor. Läuft in der Manager-Oberfläche (Vorschau, PNG) und im
   Kern (Tests). Einheiten: Millimeter (viewBox = Format in mm).

   Eigene SVG-Vorlage: Elemente über id, Ebenen-/Objektname (Inkscape, Illustrator,
   Affinity, Figma) oder data-role benennen – qr, titel, untertitel, text, url,
   event, datum, code, logo (logo2 …). Alternativ Text mit {{titel}} usw.
   Rechtecke mit diesen Namen sind Platzhalter und werden ersetzt. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SisFlyer = factory();
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var QR = null; // qrcode-generator (global "qrcode" oder per setQr)
  function setQr(q) { QR = q; }
  function qrLib() {
    if (QR) return QR;
    if (typeof qrcode !== 'undefined') return qrcode; // eslint-disable-line no-undef
    throw new Error('QR-Bibliothek fehlt');
  }

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function r2(n) { return Math.round(n * 100) / 100; }

  /* ---------------------------------------------------------- Formate */
  var FORMATE = {
    a4: { name: 'A4 Aushang', w: 210, h: 297 },
    a5: { name: 'A5 Flyer', w: 148, h: 210 },
    a6: { name: 'A6 Karte', w: 105, h: 148 },
    lang: { name: 'DIN lang', w: 99, h: 210 },
    quadrat: { name: 'Quadrat (Social)', w: 120, h: 120 },
    story: { name: 'Story 9:16', w: 108, h: 192 },
    tisch: { name: 'Tischaufsteller A6 quer', w: 148, h: 105 },
    sticker: { name: 'Sticker 6 × 6 cm', w: 60, h: 60 },
  };
  // Wie viele passen auf ein A4-Blatt (zum Ausschneiden)
  function nutzen(format) {
    var f = FORMATE[format] || format;
    var best = { n: 1, quer: false, sp: 1, ze: 1 };
    [[210, 297, false], [297, 210, true]].forEach(function (b) {
      var sp = Math.floor((b[0] + 0.5) / f.w), ze = Math.floor((b[1] + 0.5) / f.h);
      if (sp * ze > best.n) best = { n: sp * ze, quer: b[2], sp: sp, ze: ze };
    });
    return best;
  }

  /* ---------------------------------------------------------- QR-Code */
  // opts: fg, bg ('none' = transparent), form ('eckig'|'weich'|'punkte'), ecc, ruhe (Module), logo {href}
  function qrMatrix(text, ecc) {
    var q = qrLib()(0, ecc || 'M');
    q.addData(String(text || ' '), 'Byte');
    q.make();
    var n = q.getModuleCount(), m = [];
    for (var r = 0; r < n; r++) { m.push([]); for (var c = 0; c < n; c++) m[r].push(q.isDark(r, c)); }
    return m;
  }
  function istFinder(r, c, n) {
    return (r < 7 && c < 7) || (r < 7 && c >= n - 7) || (r >= n - 7 && c < 7);
  }
  function qrSvg(text, x, y, size, opts) {
    opts = opts || {};
    var ecc = opts.logo ? 'H' : (opts.ecc || 'M');
    var m = qrMatrix(text, ecc), n = m.length;
    var ruhe = opts.ruhe == null ? 2 : opts.ruhe;
    var zelle = size / (n + ruhe * 2);
    var ox = x + ruhe * zelle, oy = y + ruhe * zelle;
    var fg = opts.fg || '#000000', bg = opts.bg || '#ffffff', form = opts.form || 'eckig';
    // Platz für ein Logo in der Mitte (Fehlerkorrektur H verkraftet ~25 %)
    var frei = opts.logo ? Math.ceil(n * 0.22) | 1 : 0;
    var f0 = Math.floor((n - frei) / 2), f1 = f0 + frei;
    var out = '<g class="qr">';
    if (bg !== 'none') out += '<rect x="' + r2(x) + '" y="' + r2(y) + '" width="' + r2(size) + '" height="' + r2(size) + '" fill="' + bg + '"' + (opts.radius ? ' rx="' + r2(opts.radius) + '"' : '') + '/>';
    var d = '';
    for (var r = 0; r < n; r++) {
      var c = 0;
      while (c < n) {
        var weg = istFinder(r, c, n) || (frei && r >= f0 && r < f1 && c >= f0 && c < f1);
        if (!m[r][c] || weg) { c++; continue; }
        if (form === 'punkte') {
          var cx = ox + (c + 0.5) * zelle, cy = oy + (r + 0.5) * zelle, rad = zelle * 0.46;
          d += 'M' + r2(cx - rad) + ' ' + r2(cy) + 'a' + r2(rad) + ' ' + r2(rad) + ' 0 1 0 ' + r2(rad * 2) + ' 0a' + r2(rad) + ' ' + r2(rad) + ' 0 1 0 ' + r2(-rad * 2) + ' 0z';
          c++;
        } else {
          var start = c;
          while (c < n && m[r][c] && !istFinder(r, c, n) && !(frei && r >= f0 && r < f1 && c >= f0 && c < f1)) c++;
          // minimal überlappen, damit beim Druck keine Haarlinien entstehen
          d += 'M' + r2(ox + start * zelle) + ' ' + r2(oy + r * zelle) + 'h' + r2((c - start) * zelle + 0.01) + 'v' + r2(zelle + 0.01) + 'h' + r2(-(c - start) * zelle - 0.01) + 'z';
        }
      }
    }
    out += '<path d="' + d + '" fill="' + fg + '"/>';
    // Positionsmarken
    [[0, 0], [0, n - 7], [n - 7, 0]].forEach(function (p) {
      var fx = ox + p[1] * zelle, fy = oy + p[0] * zelle, aussen = zelle * 7;
      var rr = form === 'eckig' ? 0 : zelle * 1.6, ri = form === 'eckig' ? 0 : zelle * 0.9;
      out += '<path fill="' + fg + '" fill-rule="evenodd" d="' + rundRechteck(fx, fy, aussen, aussen, rr) + rundRechteck(fx + zelle, fy + zelle, aussen - 2 * zelle, aussen - 2 * zelle, Math.max(0, rr - zelle * 0.8)) + '"/>';
      out += '<path fill="' + fg + '" d="' + rundRechteck(fx + 2 * zelle, fy + 2 * zelle, zelle * 3, zelle * 3, ri) + '"/>';
    });
    if (opts.logo && opts.logo.href) {
      var lg = frei * zelle, lx = ox + f0 * zelle, ly = oy + f0 * zelle;
      out += '<rect x="' + r2(lx) + '" y="' + r2(ly) + '" width="' + r2(lg) + '" height="' + r2(lg) + '" rx="' + r2(zelle) + '" fill="' + (bg === 'none' ? '#ffffff' : bg) + '"/>';
      out += '<image href="' + esc(opts.logo.href) + '" x="' + r2(lx + zelle * 0.6) + '" y="' + r2(ly + zelle * 0.6) + '" width="' + r2(lg - zelle * 1.2) + '" height="' + r2(lg - zelle * 1.2) + '" preserveAspectRatio="xMidYMid meet"/>';
    }
    return out + '</g>';
  }
  function rundRechteck(x, y, w, h, r) {
    r = Math.min(r || 0, w / 2, h / 2);
    if (!r) return 'M' + r2(x) + ' ' + r2(y) + 'h' + r2(w) + 'v' + r2(h) + 'h' + r2(-w) + 'z';
    return 'M' + r2(x + r) + ' ' + r2(y) + 'h' + r2(w - 2 * r) + 'a' + r2(r) + ' ' + r2(r) + ' 0 0 1 ' + r2(r) + ' ' + r2(r) + 'v' + r2(h - 2 * r)
      + 'a' + r2(r) + ' ' + r2(r) + ' 0 0 1 ' + r2(-r) + ' ' + r2(r) + 'h' + r2(-(w - 2 * r)) + 'a' + r2(r) + ' ' + r2(r) + ' 0 0 1 ' + r2(-r) + ' ' + r2(-r)
      + 'v' + r2(-(h - 2 * r)) + 'a' + r2(r) + ' ' + r2(r) + ' 0 0 1 ' + r2(r) + ' ' + r2(-r) + 'z';
  }

  /* ---------------------------------------------------------- Text setzen */
  // mess(text, familie, gewicht, groesse) -> Breite. Ohne Browser: grobe Schätzung.
  function schaetze(text, familie, gewicht, groesse) { return String(text).length * groesse * (gewicht >= 700 ? 0.58 : 0.52); }

  function umbrechen(text, breite, groesse, st, mess) {
    var zeilen = [];
    String(text || '').split('\n').forEach(function (absatz) {
      var woerter = absatz.split(/\s+/).filter(Boolean), z = '';
      if (!woerter.length) { zeilen.push(''); return; }
      woerter.forEach(function (w) {
        var probe = z ? z + ' ' + w : w;
        if (!z || mess(st.upper ? probe.toUpperCase() : probe, st.familie, st.gewicht, groesse) <= breite) z = probe;
        else { zeilen.push(z); z = w; }
      });
      zeilen.push(z);
    });
    return zeilen;
  }
  /* Text in eine Box einpassen: schrumpft, bis alles passt.
     st = { familie, gewicht, farbe, groesse (Start), min, lh, ausr: start|middle|end, valign: top|middle|bottom, upper, sperren, kursiv } */
  function textBox(text, box, st, mess) {
    mess = mess || schaetze;
    if (!text) return { svg: '', hoehe: 0 };
    var g = st.groesse, lh = st.lh || 1.15, zeilen, breitest, i = 0;
    for (; i < 60; i++) {
      zeilen = umbrechen(text, box.w, g, st, mess);
      breitest = 0;
      zeilen.forEach(function (z) { breitest = Math.max(breitest, mess(st.upper ? z.toUpperCase() : z, st.familie, st.gewicht, g)); });
      var h = (zeilen.length - 1) * g * lh + g * 0.92;
      if ((h <= box.h && breitest <= box.w + 0.01) || g <= (st.min || 2)) break;
      g *= 0.94;
    }
    var hoehe = (zeilen.length - 1) * g * lh + g * 0.92;
    var y0 = box.y + g * 0.78;
    if (st.valign === 'middle') y0 += (box.h - hoehe) / 2;
    if (st.valign === 'bottom') y0 += box.h - hoehe;
    var x = st.ausr === 'middle' ? box.x + box.w / 2 : st.ausr === 'end' ? box.x + box.w : box.x;
    var svg = '<text x="' + r2(x) + '" y="' + r2(y0) + '" font-family="' + esc(st.familie) + '" font-weight="' + (st.gewicht || 400) + '" font-size="' + r2(g) + '" fill="' + (st.farbe || '#000') + '"'
      + (st.ausr && st.ausr !== 'start' ? ' text-anchor="' + st.ausr + '"' : '') + (st.sperren ? ' letter-spacing="' + r2(st.sperren * g) + '"' : '') + (st.kursiv ? ' font-style="italic"' : '') + '>';
    zeilen.forEach(function (z, k) { svg += '<tspan x="' + r2(x) + '"' + (k ? ' dy="' + r2(g * lh) + '"' : '') + '>' + esc(st.upper ? z.toUpperCase() : z) + '</tspan>'; });
    return { svg: svg + '</text>', hoehe: hoehe, groesse: g, zeilen: zeilen.length };
  }

  function logosSvg(logos, box, ausr) {
    logos = (logos || []).filter(function (l) { return l && l.href; });
    if (!logos.length) return '';
    var gap = box.h * 0.35, out = '';
    var breiten = logos.map(function (l) { var v = (l.w && l.h) ? l.w / l.h : 1.6; return Math.min(box.h * v, box.w / logos.length); });
    var gesamt = breiten.reduce(function (a, b) { return a + b; }, 0) + gap * (logos.length - 1);
    var x = ausr === 'middle' ? box.x + (box.w - gesamt) / 2 : ausr === 'end' ? box.x + box.w - gesamt : box.x;
    logos.forEach(function (l, i) {
      out += '<image href="' + esc(l.href) + '" x="' + r2(x) + '" y="' + r2(box.y) + '" width="' + r2(breiten[i]) + '" height="' + r2(box.h) + '" preserveAspectRatio="' + (ausr === 'middle' ? 'xMidYMid' : ausr === 'end' ? 'xMaxYMid' : 'xMinYMid') + ' meet"/>';
      x += breiten[i] + gap;
    });
    return out;
  }

  /* ---------------------------------------------------------- Daten */
  // daten = { titel, untertitel, text, url (Anzeige), qrUrl, event, datum, code, logos:[{href,w,h}],
  //           farben:{hg, flaeche, text, akzent, akzent2, qrFg, qrBg}, schrift:{titel, text, mono} (CSS-Familien),
  //           titelGewicht, qrForm, qrLogo }
  var STANDARD_TEXTE = {
    titel: 'Etwas nicht okay?',
    untertitel: 'Melde es anonym. Das Awareness-Team ist sofort da.',
    text: 'Kein Name, kein Konto. Bei Lebensgefahr: 112.',
  };

  /* Gemeinsamer Satzspiegel: Elemente von oben nach unten, freier Platz geht an Titel/Untertitel. */
  function stapel(ctx, flaeche, cfg) {
    var d = ctx.d, s = Math.min(ctx.w, ctx.h), mess = ctx.mess;
    var ausr = cfg.ausr || 'start';
    var gap = s * (cfg.gap || 0.035);
    var teile = [];
    var hat = { event: !!(d.event || d.datum), untertitel: !!d.untertitel, url: !!d.url, text: !!d.text, logos: !!(d.logos && d.logos.some(function (l) { return l && l.href; })) };
    var hoch = { event: s * 0.045, url: s * 0.045, text: s * (ctx.h / ctx.w > 1.2 ? 0.085 : 0.07), logos: s * 0.085 };
    var qrPad = cfg.qrKarte ? s * (cfg.qrKarte.pad || 0.035) : 0;
    var qrGr = Math.min(flaeche.w * (cfg.qrBreite || 0.62) - 2 * qrPad, flaeche.h * (cfg.qrHoehe || 0.42));
    var reihe = (cfg.reihe || ['event', 'titel', 'untertitel', 'qr', 'url', 'text', 'logos']).filter(function (k) {
      return k === 'titel' || k === 'qr' || hat[k];
    });
    var fest = 0;
    reihe.forEach(function (k) { if (k === 'qr') fest += qrGr + 2 * qrPad + (cfg.qrKarte && cfg.qrKarte.ueberstand || 0); else if (hoch[k]) fest += hoch[k]; });
    fest += gap * (reihe.length - 1);
    var rest = Math.max(s * 0.12, flaeche.h - fest);
    var titelH = hat.untertitel ? rest * 0.66 : rest, unterH = hat.untertitel ? rest * 0.34 - gap * 0.3 : 0;
    var y = flaeche.y, out = '', pos = {};
    reihe.forEach(function (k) {
      var box;
      if (k === 'event') {
        box = { x: flaeche.x, y: y, w: flaeche.w, h: hoch.event };
        var et = [d.event, d.datum].filter(Boolean).join('  ·  ');
        out += textBox(et, box, { familie: ctx.f.mono, gewicht: 700, groesse: hoch.event * 0.62, min: 2, farbe: cfg.farbeEvent || ctx.c.akzent, ausr: ausr, upper: true, sperren: 0.08 }, mess).svg;
        y += hoch.event;
      } else if (k === 'titel') {
        box = { x: flaeche.x, y: y, w: flaeche.w, h: titelH };
        var tb = textBox(d.titel, box, { familie: ctx.f.titel, gewicht: d.titelGewicht || 700, groesse: s * (cfg.titelGr || 0.15), min: s * 0.04, lh: cfg.titelLh || 1.02, farbe: cfg.farbeTitel || ctx.c.text, ausr: ausr, upper: cfg.upper, sperren: cfg.titelSperren || -0.01, valign: cfg.titelValign || 'bottom' }, mess);
        out += tb.svg; pos.titel = box;
        y += titelH;
      } else if (k === 'untertitel') {
        box = { x: flaeche.x, y: y, w: flaeche.w * (cfg.unterBreite || 0.92), h: unterH };
        if (ausr === 'middle') box.x = flaeche.x + (flaeche.w - box.w) / 2;
        out += textBox(d.untertitel, box, { familie: ctx.f.text, gewicht: 400, groesse: s * 0.05, min: s * 0.025, lh: 1.25, farbe: cfg.farbeUnter || ctx.c.text, ausr: ausr, valign: 'top' }, mess).svg;
        y += unterH;
      } else if (k === 'qr') {
        var kw = qrGr + 2 * qrPad;
        var kx = ausr === 'middle' ? flaeche.x + (flaeche.w - kw) / 2 : ausr === 'end' ? flaeche.x + flaeche.w - kw : flaeche.x;
        pos.qr = { x: kx, y: y, w: kw, h: kw };
        if (cfg.qrKarte) out += cfg.qrKarte.zeichne ? cfg.qrKarte.zeichne(kx, y, kw) : '<rect x="' + r2(kx) + '" y="' + r2(y) + '" width="' + r2(kw) + '" height="' + r2(kw) + '" rx="' + r2(s * (cfg.qrKarte.radius || 0)) + '" fill="' + (ctx.c.qrBg || '#fff') + '"/>';
        out += qrSvg(d.qrUrl || d.url || 'https://example.org', kx + qrPad, y + qrPad, qrGr, { fg: ctx.c.qrFg, bg: cfg.qrKarte ? 'none' : ctx.c.qrBg, form: d.qrForm, logo: d.qrLogo, ruhe: cfg.qrKarte ? 0 : 2 });
        y += kw + (cfg.qrKarte && cfg.qrKarte.ueberstand ? cfg.qrKarte.ueberstand : 0);
      } else if (k === 'url') {
        box = { x: flaeche.x, y: y, w: flaeche.w, h: hoch.url };
        out += textBox(d.url, box, { familie: ctx.f.mono, gewicht: 700, groesse: hoch.url * 0.6, min: 2, farbe: cfg.farbeUrl || ctx.c.text, ausr: ausr, valign: 'middle' }, mess).svg;
        y += hoch.url;
      } else if (k === 'text') {
        box = { x: flaeche.x, y: y, w: flaeche.w, h: hoch.text };
        out += textBox(d.text, box, { familie: ctx.f.text, gewicht: 400, groesse: hoch.text * 0.36, min: 2, lh: 1.3, farbe: cfg.farbeText || ctx.c.text, ausr: ausr, valign: 'middle' }, mess).svg;
        y += hoch.text;
      } else if (k === 'logos') {
        box = { x: flaeche.x, y: y + hoch.logos * 0.1, w: flaeche.w, h: hoch.logos * 0.8 };
        out += logosSvg(d.logos, box, ausr);
        y += hoch.logos;
      }
      y += gap;
    });
    return { svg: out, pos: pos };
  }

  /* ---------------------------------------------------------- Vorlagen */
  var VORLAGEN = [
    { id: 'klar', name: 'Klar', beschreibung: 'Ruhig, linksbündig, viel Luft. Funktioniert überall.',
      farben: { hg: '#f6f3ee', flaeche: '#ffffff', text: '#151216', akzent: '#93278f', akzent2: '#22b573', qrFg: '#151216', qrBg: '#ffffff' },
      schrift: { titel: 'bricolage-grotesque', text: 'inter', mono: 'jetbrains-mono' },
      bau: function (ctx) {
        var s = Math.min(ctx.w, ctx.h), m = s * 0.08;
        var out = '<rect width="' + ctx.w + '" height="' + ctx.h + '" fill="' + ctx.c.hg + '"/>'
          + '<rect x="' + r2(m) + '" y="' + r2(m * 0.6) + '" width="' + r2(s * 0.12) + '" height="' + r2(s * 0.018) + '" fill="' + ctx.c.akzent + '"/>';
        return out + stapel(ctx, { x: m, y: m, w: ctx.w - 2 * m, h: ctx.h - 1.8 * m }, { ausr: 'start', qrKarte: { pad: 0.03, radius: 0.025 }, qrBreite: 0.62 }).svg;
      } },
    { id: 'layer', name: 'Layer', beschreibung: 'Weiß, harte Kanten, versetzte Ebenen in Lila und Grün.',
      farben: { hg: '#ffffff', flaeche: '#ffffff', text: '#111111', akzent: '#93278f', akzent2: '#22b573', qrFg: '#111111', qrBg: '#ffffff' },
      schrift: { titel: 'syne', text: 'dm-sans', mono: 'space-mono' },
      bau: function (ctx) {
        var s = Math.min(ctx.w, ctx.h), m = s * 0.08, o = s * 0.022, lw = Math.max(0.5, s * 0.006);
        var out = '<rect width="' + ctx.w + '" height="' + ctx.h + '" fill="' + ctx.c.hg + '"/>';
        return out + stapel(ctx, { x: m, y: m, w: ctx.w - 2 * m - 2 * o, h: ctx.h - 2 * m - 2 * o }, {
          ausr: 'start', upper: true, titelSperren: -0.02, qrBreite: 0.6,
          qrKarte: { pad: 0.035, ueberstand: 2 * o, zeichne: function (x, y, w) {
            return '<rect x="' + r2(x + 2 * o) + '" y="' + r2(y + 2 * o) + '" width="' + r2(w) + '" height="' + r2(w) + '" fill="' + ctx.c.akzent2 + '" stroke="' + ctx.c.text + '" stroke-width="' + r2(lw) + '"/>'
              + '<rect x="' + r2(x + o) + '" y="' + r2(y + o) + '" width="' + r2(w) + '" height="' + r2(w) + '" fill="' + ctx.c.akzent + '" stroke="' + ctx.c.text + '" stroke-width="' + r2(lw) + '"/>'
              + '<rect x="' + r2(x) + '" y="' + r2(y) + '" width="' + r2(w) + '" height="' + r2(w) + '" fill="' + ctx.c.qrBg + '" stroke="' + ctx.c.text + '" stroke-width="' + r2(lw) + '"/>';
          } },
        }).svg;
      } },
    { id: 'nacht', name: 'Nacht', beschreibung: 'Dunkel mit weichem Leuchten, mittig. Für Club und Festival.',
      farben: { hg: '#0f0d10', flaeche: '#1b171d', text: '#f4f1ea', akzent: '#22b573', akzent2: '#93278f', qrFg: '#0f0d10', qrBg: '#ffffff' },
      schrift: { titel: 'unbounded', text: 'manrope', mono: 'jetbrains-mono' },
      bau: function (ctx) {
        var s = Math.min(ctx.w, ctx.h), m = s * 0.08;
        var out = '<defs><radialGradient id="gl1"><stop offset="0" stop-color="' + ctx.c.akzent2 + '" stop-opacity=".75"/><stop offset="1" stop-color="' + ctx.c.akzent2 + '" stop-opacity="0"/></radialGradient>'
          + '<radialGradient id="gl2"><stop offset="0" stop-color="' + ctx.c.akzent + '" stop-opacity=".45"/><stop offset="1" stop-color="' + ctx.c.akzent + '" stop-opacity="0"/></radialGradient></defs>'
          + '<rect width="' + ctx.w + '" height="' + ctx.h + '" fill="' + ctx.c.hg + '"/>'
          + '<circle cx="' + r2(ctx.w * 0.15) + '" cy="' + r2(ctx.h * 0.12) + '" r="' + r2(s * 0.7) + '" fill="url(#gl1)"/>'
          + '<circle cx="' + r2(ctx.w * 0.95) + '" cy="' + r2(ctx.h * 0.9) + '" r="' + r2(s * 0.6) + '" fill="url(#gl2)"/>';
        return out + stapel(ctx, { x: m, y: m, w: ctx.w - 2 * m, h: ctx.h - 2 * m }, { ausr: 'middle', farbeEvent: ctx.c.akzent, titelGr: 0.13, qrKarte: { pad: 0.035, radius: 0.04 }, qrBreite: 0.56 }).svg;
      } },
    { id: 'band', name: 'Band', beschreibung: 'Farbiges Band oben mit großem Titel, unten ruhig.',
      farben: { hg: '#ffffff', flaeche: '#ffffff', text: '#111111', akzent: '#22b573', akzent2: '#93278f', qrFg: '#111111', qrBg: '#ffffff', bandText: '#04140c' },
      schrift: { titel: 'anton', text: 'inter', mono: 'space-mono' },
      bau: function (ctx) {
        var s = Math.min(ctx.w, ctx.h), m = s * 0.08, bandH = ctx.h * (ctx.h > ctx.w * 1.2 ? 0.4 : 0.36);
        var bt = ctx.c.bandText || '#000';
        var out = '<rect width="' + ctx.w + '" height="' + ctx.h + '" fill="' + ctx.c.hg + '"/><rect width="' + ctx.w + '" height="' + r2(bandH) + '" fill="' + ctx.c.akzent + '"/>'
          + '<rect y="' + r2(bandH) + '" width="' + ctx.w + '" height="' + r2(s * 0.014) + '" fill="' + ctx.c.akzent2 + '"/>';
        var oben = stapel(Object.assign({}, ctx, { d: Object.assign({}, ctx.d, { url: '', text: '', logos: [] }) }), { x: m, y: m * 0.8, w: ctx.w - 2 * m, h: bandH - m * 1.3 },
          { ausr: 'start', upper: true, reihe: ['event', 'titel', 'untertitel'], farbeTitel: bt, farbeUnter: bt, farbeEvent: bt, titelGr: 0.2, titelLh: 0.95 });
        var unten = stapel(Object.assign({}, ctx, { d: Object.assign({}, ctx.d, { event: '', datum: '', titel: '', untertitel: '' }) }), { x: m, y: bandH + m * 0.8, w: ctx.w - 2 * m, h: ctx.h - bandH - m * 1.6 },
          { ausr: 'start', reihe: ['qr', 'url', 'text', 'logos'], qrHoehe: 0.62, qrBreite: 0.62 });
        return out + oben.svg + unten.svg;
      } },
    { id: 'rahmen', name: 'Rahmen', beschreibung: 'Breiter Farbrahmen, Serifenschrift, mittig. Wirkt wertig.',
      farben: { hg: '#fbf7f0', flaeche: '#ffffff', text: '#1c1410', akzent: '#93278f', akzent2: '#22b573', qrFg: '#1c1410', qrBg: '#fbf7f0' },
      schrift: { titel: 'dm-serif-display', text: 'manrope', mono: 'space-mono' },
      bau: function (ctx) {
        var s = Math.min(ctx.w, ctx.h), rw = s * 0.045, m = rw + s * 0.07;
        var out = '<rect width="' + ctx.w + '" height="' + ctx.h + '" fill="' + ctx.c.akzent + '"/>'
          + '<rect x="' + r2(rw) + '" y="' + r2(rw) + '" width="' + r2(ctx.w - 2 * rw) + '" height="' + r2(ctx.h - 2 * rw) + '" fill="' + ctx.c.hg + '"/>'
          + '<rect x="' + r2(rw + s * 0.015) + '" y="' + r2(rw + s * 0.015) + '" width="' + r2(ctx.w - 2 * rw - s * 0.03) + '" height="' + r2(ctx.h - 2 * rw - s * 0.03) + '" fill="none" stroke="' + ctx.c.akzent + '" stroke-width="' + r2(s * 0.003) + '"/>';
        return out + stapel(Object.assign({}, ctx, { d: Object.assign({ titelGewicht: 400 }, ctx.d) }), { x: m, y: m, w: ctx.w - 2 * m, h: ctx.h - 2 * m }, { ausr: 'middle', titelGr: 0.13, titelLh: 1.05, qrBreite: 0.55 }).svg;
      } },
    { id: 'signal', name: 'Signal', beschreibung: 'Vollfläche in Signalfarbe, riesiger Titel. Fällt aus jeder Entfernung auf.',
      farben: { hg: '#22b573', flaeche: '#ffffff', text: '#04140c', akzent: '#04140c', akzent2: '#ffffff', qrFg: '#04140c', qrBg: '#ffffff' },
      schrift: { titel: 'bebas-neue', text: 'archivo', mono: 'space-mono' },
      bau: function (ctx) {
        var s = Math.min(ctx.w, ctx.h), m = s * 0.07;
        var out = '<rect width="' + ctx.w + '" height="' + ctx.h + '" fill="' + ctx.c.hg + '"/>';
        return out + stapel(Object.assign({}, ctx, { d: Object.assign({}, ctx.d, { titelGewicht: 400 }) }), { x: m, y: m, w: ctx.w - 2 * m, h: ctx.h - 2 * m }, {
          ausr: 'start', upper: true, titelGr: 0.3, titelLh: 0.9, titelSperren: 0, farbeEvent: ctx.c.akzent, qrBreite: 0.58,
          qrKarte: { pad: 0.03, zeichne: function (x, y, w) { return '<rect x="' + r2(x) + '" y="' + r2(y) + '" width="' + r2(w) + '" height="' + r2(w) + '" fill="' + ctx.c.qrBg + '" stroke="' + ctx.c.akzent + '" stroke-width="' + r2(s * 0.012) + '"/>'; } },
        }).svg;
      } },
    { id: 'minimal', name: 'Minimal', beschreibung: 'Weiß, kleine Schrift, feine Linien. Für Galerien und ruhige Orte.',
      farben: { hg: '#ffffff', flaeche: '#ffffff', text: '#111111', akzent: '#111111', akzent2: '#93278f', qrFg: '#111111', qrBg: '#ffffff' },
      schrift: { titel: 'instrument-serif', text: 'inter', mono: 'jetbrains-mono' },
      bau: function (ctx) {
        var s = Math.min(ctx.w, ctx.h), m = s * 0.1;
        var out = '<rect width="' + ctx.w + '" height="' + ctx.h + '" fill="' + ctx.c.hg + '"/>'
          + '<line x1="' + r2(m) + '" x2="' + r2(ctx.w - m) + '" y1="' + r2(m * 0.7) + '" y2="' + r2(m * 0.7) + '" stroke="' + ctx.c.text + '" stroke-width="' + r2(s * 0.002) + '"/>'
          + '<line x1="' + r2(m) + '" x2="' + r2(ctx.w - m) + '" y1="' + r2(ctx.h - m * 0.7) + '" y2="' + r2(ctx.h - m * 0.7) + '" stroke="' + ctx.c.text + '" stroke-width="' + r2(s * 0.002) + '"/>';
        return out + stapel(Object.assign({}, ctx, { d: Object.assign({}, ctx.d, { titelGewicht: 400 }) }), { x: m, y: m, w: ctx.w - 2 * m, h: ctx.h - 2 * m }, { ausr: 'start', titelGr: 0.12, titelLh: 1.05, qrBreite: 0.45, qrHoehe: 0.34, gap: 0.04 }).svg;
      } },
  ];
  function vorlage(id) { for (var i = 0; i < VORLAGEN.length; i++) if (VORLAGEN[i].id === id) return VORLAGEN[i]; return VORLAGEN[0]; }

  /* umg = { mess, familie(fontId) -> CSS-Familie, fontCss (optional, wird eingebettet) } */
  function render(vorlageId, format, daten, umg) {
    umg = umg || {};
    var v = vorlage(vorlageId), f = FORMATE[format] || FORMATE.a5;
    var d = Object.assign({}, STANDARD_TEXTE, daten || {});
    var c = Object.assign({}, v.farben, (daten && daten.farben) || {});
    var sch = Object.assign({}, v.schrift, (daten && daten.schrift) || {});
    var fam = umg.familie || function (id) { return id; };
    // Beschnitt (mm je Seite) für Druckereien: Vorlage auf das größere Maß setzen –
    // Flächen laufen so bis in den Beschnitt, Inhalte bleiben durch die Ränder sicher innen.
    var b = Math.max(0, Number(umg.beschnitt) || 0), W = f.w + 2 * b, H = f.h + 2 * b;
    var ctx = { w: W, h: H, d: d, c: c, f: { titel: fam(sch.titel), text: fam(sch.text), mono: fam(sch.mono) }, mess: umg.mess || schaetze };
    return '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="' + W + 'mm" height="' + H + 'mm" viewBox="0 0 ' + W + ' ' + H + '">'
      + (umg.fontCss ? '<style>' + umg.fontCss + '</style>' : '') + v.bau(ctx) + '</svg>';
  }

  /* ---------------------------------------------------------- Eigene SVG-Vorlagen */
  var ROLLEN = [
    ['qr', /^(qr|qr[-_ ]?code|qrcode)\b/i],
    ['untertitel', /^(untertitel|sub[-_ ]?title|subline|unterzeile|subheadline)\b/i],
    ['titel', /^(titel|title|headline|überschrift|ueberschrift|head)\b/i],
    ['url', /^(url|link|adresse|web|website)\b/i],
    ['event', /^(event|eventname|veranstaltung)\b/i],
    ['datum', /^(datum|date|zeit|termin)\b/i],
    ['code', /^(code|event[-_ ]?code)\b/i],
    ['logo', /^logo\d*\b/i],
    ['text', /^(text|body|fliesstext|fließtext|hinweis|info)\b/i],
  ];
  function rolleAus(name) {
    name = String(name || '').trim().replace(/^[#_]+/, '');
    for (var i = 0; i < ROLLEN.length; i++) if (ROLLEN[i][1].test(name)) return ROLLEN[i][0];
    return null;
  }
  function elementName(el) {
    return el.getAttribute('data-role') || el.getAttribute('inkscape:label') || el.getAttribute('data-name') || el.getAttribute('serif:id') || el.getAttribute('id') || '';
  }
  function laenge(v) {
    var m = String(v || '').match(/^([\d.]+)\s*(mm|cm|in|pt|px)?$/);
    if (!m) return null;
    var n = parseFloat(m[1]);
    return { mm: n, cm: n * 10, in: n * 25.4, pt: n * 25.4 / 72, px: n * 25.4 / 96 }[m[2] || 'px'];
  }
  function normFarbe(v) {
    v = String(v || '').trim().toLowerCase();
    if (/^#[0-9a-f]{3}$/.test(v)) return '#' + v[1] + v[1] + v[2] + v[2] + v[3] + v[3];
    if (/^#[0-9a-f]{6}$/.test(v)) return v;
    var m = v.match(/^rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)$/);
    if (m) return '#' + [m[1], m[2], m[3]].map(function (x) { return ('0' + (+x).toString(16)).slice(-2); }).join('');
    var namen = { white: '#ffffff', black: '#000000', red: '#ff0000' };
    return namen[v] || null;
  }
  function saeubern(doc) {
    var weg = doc.querySelectorAll('script, foreignObject, iframe, embed, object');
    for (var i = 0; i < weg.length; i++) weg[i].parentNode.removeChild(weg[i]);
    var alle = doc.getElementsByTagName('*');
    for (var j = 0; j < alle.length; j++) {
      var el = alle[j];
      for (var k = el.attributes.length - 1; k >= 0; k--) {
        var a = el.attributes[k];
        if (/^on/i.test(a.name) || (/href$/i.test(a.name) && /^\s*javascript:/i.test(a.value))) el.removeAttribute(a.name);
      }
    }
  }

  /* Erkennt eine eigene SVG-Vorlage. bbox(el) muss Koordinaten im Wurzel-System liefern
     (im Browser: getBBox + Transformation). Rückgabe: { ok, w, h, mm:{w,h}, format, felder:[], farben:[], schriften:[], hinweise:[] } */
  function scan(svgText, umg) {
    var doc = new DOMParser().parseFromString(String(svgText), 'image/svg+xml');
    var root = doc.documentElement;
    if (!root || root.nodeName.toLowerCase() !== 'svg' || doc.getElementsByTagName('parsererror').length) return { ok: false, fehler: 'Das ist kein lesbares SVG.' };
    saeubern(doc);
    var vb = (root.getAttribute('viewBox') || '').split(/[\s,]+/).map(Number);
    var w = vb.length === 4 ? vb[2] : parseFloat(root.getAttribute('width')) || 210;
    var h = vb.length === 4 ? vb[3] : parseFloat(root.getAttribute('height')) || 297;
    var mmW = laenge(root.getAttribute('width')) || w * 25.4 / 96, mmH = laenge(root.getAttribute('height')) || h * 25.4 / 96;
    if (!root.getAttribute('width')) { mmW = w * 25.4 / 96; mmH = h * 25.4 / 96; }
    var hinweise = [], felder = [], gesehen = {};
    var nr = 0;
    function markiere(el, rolle, wie) {
      if (!el.getAttribute('data-sis')) el.setAttribute('data-sis', 'f' + (++nr));
      var key = rolle === 'logo' ? 'logo' + nr : rolle;
      if (gesehen[key]) return;
      gesehen[key] = 1;
      var tag = el.nodeName.toLowerCase().replace(/^svg:/, '');
      felder.push({ rolle: rolle, sel: el.getAttribute('data-sis'), tag: tag, wie: wie, bbox: umg && umg.bbox ? umg.bbox(el, doc) : null, text: tag === 'text' ? el.textContent.trim() : '',
        stil: tag === 'text' && umg && umg.stil ? umg.stil(el, doc) : null });
    }
    // 1) benannte Elemente
    var alle = root.getElementsByTagName('*');
    for (var i = 0; i < alle.length; i++) {
      var rolle = rolleAus(elementName(alle[i]));
      if (rolle) markiere(alle[i], rolle, 'Name „' + elementName(alle[i]) + '“');
    }
    // 2) Platzhalter im Text: {{titel}} oder [TITEL]
    var texte = root.getElementsByTagName('text');
    for (var t = 0; t < texte.length; t++) {
      var m = texte[t].textContent.match(/\{\{\s*([a-zäöü]+)\s*\}\}|\[([A-ZÄÖÜ]+)\]/i);
      if (m) { var r = rolleAus(m[1] || m[2]); if (r) markiere(texte[t], r, 'Platzhalter „' + m[0] + '“'); }
    }
    // 3) Raten, was fehlt
    if (!gesehen.qr && umg && umg.bbox) {
      var kandidat = null, flaeche = w * h;
      ['rect', 'image', 'use', 'g', 'path'].forEach(function (tn) {
        var els = root.getElementsByTagName(tn);
        for (var k = 0; k < els.length; k++) {
          var b = umg.bbox(els[k], doc); if (!b || !b.w || !b.h) continue;
          var ratio = b.w / b.h, anteil = (b.w * b.h) / flaeche;
          if (ratio > 0.9 && ratio < 1.1 && anteil > 0.02 && anteil < 0.45 && (!kandidat || b.w > kandidat.b.w)) kandidat = { el: els[k], b: b };
        }
      });
      if (kandidat) { markiere(kandidat.el, 'qr', 'geraten: quadratische Fläche'); hinweise.push('Kein Element „qr“ gefunden – die größte quadratische Fläche wird als QR-Feld genommen. Besser: in der SVG ein Rechteck „qr“ nennen.'); }
      else hinweise.push('Kein QR-Feld gefunden. Lege in deinem Grafikprogramm ein Quadrat an und nenne es „qr“.');
    }
    if (!gesehen.titel && texte.length) {
      var groesster = null, gr = 0;
      for (var q = 0; q < texte.length; q++) {
        if (texte[q].getAttribute('data-sis')) continue;
        var fs = parseFloat(stil(texte[q], 'font-size')) || 0;
        if (fs > gr) { gr = fs; groesster = texte[q]; }
      }
      if (groesster) { markiere(groesster, 'titel', 'geraten: größter Text'); hinweise.push('Titel geraten (größter Text). Zum Festlegen den Text „titel“ nennen oder {{titel}} hineinschreiben.'); }
    }
    if (!gesehen.url) {
      for (var u = 0; u < texte.length; u++) {
        if (!texte[u].getAttribute('data-sis') && /(https?:\/\/|www\.|\.de\b|\.org\b|\.com\b)/i.test(texte[u].textContent)) { markiere(texte[u], 'url', 'geraten: sieht aus wie eine Adresse'); break; }
      }
    }
    // Farben und Schriften sammeln (zum Umfärben / Ersetzen)
    var farben = {}, schriften = {};
    for (var z = 0; z < alle.length; z++) {
      ['fill', 'stroke', 'stop-color'].forEach(function (attr) {
        var f = normFarbe(alle[z].getAttribute(attr)) || normFarbe(stilInline(alle[z], attr));
        if (f) farben[f] = (farben[f] || 0) + 1;
      });
      var ff = alle[z].getAttribute('font-family') || stilInline(alle[z], 'font-family');
      if (ff) schriften[ff.replace(/['"]/g, '').split(',')[0].trim()] = 1;
    }
    var stile = root.getElementsByTagName('style');
    for (var y = 0; y < stile.length; y++) {
      (stile[y].textContent.match(/#[0-9a-f]{6}\b|#[0-9a-f]{3}\b/gi) || []).forEach(function (f) { f = normFarbe(f); if (f) farben[f] = (farben[f] || 0) + 1; });
      (stile[y].textContent.match(/font-family\s*:\s*([^;}]+)/gi) || []).forEach(function (x) { schriften[x.split(':')[1].replace(/['"]/g, '').split(',')[0].trim()] = 1; });
    }
    var liste = Object.keys(farben).sort(function (a, b) { return farben[b] - farben[a]; }).slice(0, 12);
    return {
      ok: true, w: w, h: h, mm: { w: Math.round(mmW * 10) / 10, h: Math.round(mmH * 10) / 10 }, format: naechstesFormat(mmW, mmH),
      felder: felder, farben: liste, schriften: Object.keys(schriften), hinweise: hinweise,
      svg: new XMLSerializer().serializeToString(doc),
    };
  }
  function stilInline(el, prop) {
    var s = el.getAttribute('style') || '';
    var m = s.match(new RegExp('(?:^|;)\\s*' + prop + '\\s*:\\s*([^;]+)'));
    return m ? m[1].trim() : '';
  }
  function stil(el, prop) {
    var x = el;
    while (x && x.getAttribute) {
      var v = x.getAttribute(prop) || stilInline(x, prop);
      if (v) return v;
      x = x.parentNode;
    }
    return '';
  }
  function naechstesFormat(w, h) {
    var best = null, d0 = Infinity;
    Object.keys(FORMATE).forEach(function (k) {
      var f = FORMATE[k], d = Math.abs(f.w - w) + Math.abs(f.h - h);
      if (d < d0) { d0 = d; best = k; }
    });
    return d0 < 8 ? best : null;
  }

  /* Füllt eine erkannte Vorlage. s = Ergebnis von scan(); daten wie bei render();
     optionen = { farbTausch: {alt: neu}, schriftTausch: {alt: CSS-Familie}, fontCss } */
  function fuellen(s, daten, umg, optionen) {
    optionen = optionen || {};
    var d = Object.assign({}, STANDARD_TEXTE, daten || {});
    var mess = (umg && umg.mess) || schaetze;
    var doc = new DOMParser().parseFromString(s.svg, 'image/svg+xml');
    var root = doc.documentElement, NS = 'http://www.w3.org/2000/svg';
    var tausch = optionen.farbTausch || {};
    var ft = optionen.schriftTausch || {};
    if (Object.keys(tausch).length || Object.keys(ft).length) {
      var alle = root.getElementsByTagName('*');
      for (var i = 0; i < alle.length; i++) {
        var el = alle[i];
        ['fill', 'stroke', 'stop-color'].forEach(function (a) {
          var f = normFarbe(el.getAttribute(a)); if (f && tausch[f]) el.setAttribute(a, tausch[f]);
        });
        var st = el.getAttribute('style');
        if (st) {
          st = st.replace(/(fill|stroke|stop-color)\s*:\s*([^;]+)/g, function (all, p, v) { var f = normFarbe(v); return f && tausch[f] ? p + ':' + tausch[f] : all; });
          st = st.replace(/font-family\s*:\s*([^;]+)/g, function (all, v) { var k = v.replace(/['"]/g, '').split(',')[0].trim(); return ft[k] ? 'font-family:' + ft[k] : all; });
          el.setAttribute('style', st);
        }
        var ffa = el.getAttribute('font-family');
        if (ffa) { var k2 = ffa.replace(/['"]/g, '').split(',')[0].trim(); if (ft[k2]) el.setAttribute('font-family', ft[k2]); }
      }
      var stile = root.getElementsByTagName('style');
      for (var y = 0; y < stile.length; y++) {
        var css = stile[y].textContent;
        Object.keys(tausch).forEach(function (alt) { css = css.replace(new RegExp(alt + '\\b', 'gi'), tausch[alt]); if (/^#(.)\1(.)\2(.)\3$/.test(alt)) css = css.replace(new RegExp('#' + alt[1] + alt[3] + alt[5] + '\\b', 'gi'), tausch[alt]); });
        Object.keys(ft).forEach(function (alt) { css = css.replace(new RegExp('font-family\\s*:\\s*[\'"]?' + alt.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '[\'"]?[^;}]*', 'gi'), 'font-family:' + ft[alt]); });
        stile[y].textContent = css;
      }
    }
    var werte = { titel: d.titel, untertitel: d.untertitel, text: d.text, url: d.url, event: d.event, datum: d.datum, code: d.code };
    var logoNr = 0;
    var oben = doc.createElementNS(NS, 'g');
    oben.setAttribute('class', 'sis-eingesetzt');
    s.felder.forEach(function (f) {
      var el = root.querySelector('[data-sis="' + f.sel + '"]');
      if (!el) return;
      var b = f.bbox;
      if (f.rolle === 'qr') {
        if (!b) return;
        var g = Math.min(b.w, b.h);
        var farbe = (d.farben && d.farben.qrFg) || '#000000', grund = (d.farben && d.farben.qrBg) || '#ffffff';
        el.setAttribute('display', 'none');
        oben.appendChild(teilDoc(qrSvg(d.qrUrl || d.url || 'https://example.org', b.x + (b.w - g) / 2, b.y + (b.h - g) / 2, g, { fg: farbe, bg: grund, form: d.qrForm, logo: d.qrLogo, ruhe: 2 }), doc));
        return;
      }
      if (f.rolle === 'logo') {
        var l = (d.logos || [])[logoNr++];
        if (!b) return;
        el.setAttribute('display', 'none');
        if (l && l.href) oben.appendChild(teilDoc('<image href="' + esc(l.href) + '" x="' + r2(b.x) + '" y="' + r2(b.y) + '" width="' + r2(b.w) + '" height="' + r2(b.h) + '" preserveAspectRatio="xMidYMid meet"/>', doc));
        return;
      }
      var wert = werte[f.rolle];
      if (wert == null) wert = '';
      if (f.tag === 'text') {
        // Text im Element ersetzen, Stil bleibt. Wird er zu breit: Schrift verkleinern.
        var alt = el.textContent;
        var tspans = el.getElementsByTagName('tspan');
        if (tspans.length) {
          tspans[0].textContent = wert;
          for (var t = tspans.length - 1; t > 0; t--) tspans[t].parentNode.removeChild(tspans[t]);
        } else el.textContent = wert;
        // Stil aus Klassen/CSS liefert der Scan (computed style), sonst Attribute
        var fsz = (f.stil && f.stil.size) || parseFloat(stil(el, 'font-size')) || 0;
        if (fsz && b && alt) {
          var fam = (f.stil && f.stil.family) || stil(el, 'font-family'), gew = (f.stil && f.stil.weight) || parseInt(stil(el, 'font-weight'), 10) || 400;
          var breiteAlt = Math.max(b.w, mess(alt, fam, gew, fsz));
          var platz = Math.max(breiteAlt, s.w * 0.9 - b.x);
          var neu = mess(wert, fam, gew, fsz);
          if (neu > platz) {
            var faktor = platz / neu;
            var ziel = tspans.length ? tspans[0] : el;
            ziel.setAttribute('font-size', r2(fsz * faktor));
            ziel.setAttribute('style', (ziel.getAttribute('style') || '').replace(/font-size\s*:[^;]+;?/g, ''));
          }
        }
        return;
      }
      // Rechteck/Gruppe als Textfeld: Text hineinsetzen, Platzhalter ausblenden
      if (!b) return;
      el.setAttribute('display', 'none');
      var gross = { titel: 0.9, untertitel: 0.45, event: 0.6, datum: 0.6, url: 0.6, code: 0.6, text: 0.35 }[f.rolle] || 0.5;
      var familie = (d.schrift && (f.rolle === 'titel' ? d.schrift.titel : f.rolle === 'url' || f.rolle === 'code' ? d.schrift.mono : d.schrift.text)) || 'sans-serif';
      var farbeT = (d.farben && d.farben.text) || '#000000';
      oben.appendChild(teilDoc(textBox(wert, b, { familie: familie, gewicht: f.rolle === 'titel' ? (d.titelGewicht || 700) : 400, groesse: b.h * gross, min: 1.5, farbe: farbeT, ausr: 'start', valign: f.rolle === 'titel' ? 'bottom' : 'top', lh: f.rolle === 'titel' ? 1.02 : 1.25 }, mess).svg, doc));
    });
    root.appendChild(oben);
    if (optionen.fontCss) {
      var stEl = doc.createElementNS(NS, 'style');
      stEl.textContent = optionen.fontCss;
      root.insertBefore(stEl, root.firstChild);
    }
    var aus = new XMLSerializer().serializeToString(doc);
    return aus.replace(/\sdata-sis="f\d+"/g, '');
  }
  function teilDoc(markup, doc) {
    var frag = new DOMParser().parseFromString('<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink">' + markup + '</svg>', 'image/svg+xml').documentElement;
    var g = doc.createElementNS('http://www.w3.org/2000/svg', 'g');
    Array.prototype.slice.call(frag.childNodes).forEach(function (c) { g.appendChild(doc.importNode(c, true)); });
    return g;
  }

  /* Kontrastprüfung für den QR-Code: dunkel auf hell, genug Abstand. */
  function qrPruefen(fg, bg) {
    function lum(hex) {
      var h = String(hex || '').replace('#', ''); if (h.length === 3) h = h.replace(/(.)/g, '$1$1');
      var n = parseInt(h, 16); if (isNaN(n)) return 1;
      return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); })
        .reduce(function (a, v, i) { return a + v * [0.2126, 0.7152, 0.0722][i]; }, 0);
    }
    if (bg === 'none') return { ok: true, hinweis: 'Durchsichtiger Hintergrund: Der Untergrund muss hell sein.' };
    var lf = lum(fg), lb = lum(bg), k = (Math.max(lf, lb) + 0.05) / (Math.min(lf, lb) + 0.05);
    if (lf > lb) return { ok: false, kontrast: k, hinweis: 'Heller Code auf dunklem Grund lesen viele Handys nicht. Dunkel auf hell nehmen.' };
    if (k < 4) return { ok: false, kontrast: k, hinweis: 'Zu wenig Kontrast für sicheres Scannen (mindestens 4:1).' };
    return { ok: true, kontrast: k };
  }

  return {
    FORMATE: FORMATE, VORLAGEN: VORLAGEN.map(function (v) { return { id: v.id, name: v.name, beschreibung: v.beschreibung, farben: v.farben, schrift: v.schrift }; }),
    STANDARD_TEXTE: STANDARD_TEXTE, setQr: setQr, qrSvg: qrSvg, qrMatrix: qrMatrix, qrPruefen: qrPruefen, render: render, scan: scan, fuellen: fuellen,
    textBox: textBox, nutzen: nutzen, naechstesFormat: naechstesFormat, rolleAus: rolleAus, normFarbe: normFarbe,
  };
}));
