/* Design-Maschine: Design-Beschreibung (JSON) -> CSS für /theme.css.
   Läuft im Manager-Kern (Node) und in der Manager-Oberfläche (Browser), damit
   die Vorschau garantiert dasselbe CSS benutzt wie die echte Website.
   Ohne Abhängigkeiten. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SisTheme = factory();
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* ---------------------------------------------------------- Vorlagen */
  var PRESETS = {
    nacht: {
      name: 'Nacht', beschreibung: 'Dunkel, Grün als Signal, Lila im Hintergrund leuchtend. Die Hausfarben.',
      colors: { bg: '#0f0d10', bg2: '#1b171d', fg: '#f4f1ea', muted: '#aaa2ae', line: '#2f2933', accent: '#22b573', accentFg: '#04140c', accent2: '#93278f', danger: '#dc2626', dangerFg: '#ffffff', ok: '#22b573' },
      fonts: { head: 'bricolage-grotesque', body: 'inter', mono: 'jetbrains-mono', headWeight: 700, headCase: 'none', headTracking: -0.025, bodySize: 17 },
      shape: { radius: 16, radiusSm: 10, btnRadius: 999, border: 1, maxw: 1120 },
      effects: { grain: 0.07, glow: 0.42, glass: 0, offset: 0, offsetColor: '#93278f', offsetColor2: '', anim: true, shadow: 'weich' },
    },
    tag: {
      name: 'Tag', beschreibung: 'Hell und ruhig wie Papier. Lila als Akzent, viel Weißraum.',
      colors: { bg: '#f6f3ee', bg2: '#ffffff', fg: '#151216', muted: '#5f5862', line: '#e2ddd5', accent: '#93278f', accentFg: '#ffffff', accent2: '#22b573', danger: '#c62828', dangerFg: '#ffffff', ok: '#1f8a55' },
      fonts: { head: 'fraunces', body: 'inter', mono: 'jetbrains-mono', headWeight: 700, headCase: 'none', headTracking: -0.02, bodySize: 17 },
      shape: { radius: 14, radiusSm: 10, btnRadius: 10, border: 1, maxw: 1080 },
      effects: { grain: 0.05, glow: 0, glass: 0, offset: 0, offsetColor: '#93278f', offsetColor2: '', anim: false, shadow: 'weich' },
    },
    lila: {
      name: 'Lila Plakat', beschreibung: 'Die ganze Seite in Hauslila, schwarze Karten, grüne Knöpfe. Laut und eindeutig.',
      colors: { bg: '#93278f', bg2: '#140f15', fg: '#ffffff', muted: '#ecd2ea', line: '#b04aac', accent: '#22b573', accentFg: '#04140c', accent2: '#fbb03b', danger: '#c8001a', dangerFg: '#ffffff', ok: '#22b573' },
      fonts: { head: 'unbounded', body: 'manrope', mono: 'space-mono', headWeight: 700, headCase: 'none', headTracking: -0.03, bodySize: 17 },
      shape: { radius: 4, radiusSm: 4, btnRadius: 4, border: 2, maxw: 1120 },
      effects: { grain: 0.1, glow: 0, glass: 0, offset: 0, offsetColor: '#000000', offsetColor2: '', anim: false, shadow: 'keiner' },
    },
    plakat: {
      name: 'Layer', beschreibung: 'Weiß mit versetzten Schatten in Lila und Grün – der Ebenen-Look.',
      colors: { bg: '#ffffff', bg2: '#ffffff', fg: '#111111', muted: '#575757', line: '#111111', accent: '#22b573', accentFg: '#0b0b0b', accent2: '#93278f', danger: '#d10000', dangerFg: '#ffffff', ok: '#1a8f55' },
      fonts: { head: 'syne', body: 'dm-sans', mono: 'space-mono', headWeight: 700, headCase: 'none', headTracking: -0.02, bodySize: 17 },
      shape: { radius: 0, radiusSm: 0, btnRadius: 0, border: 2, maxw: 1080 },
      effects: { grain: 0, glow: 0, glass: 0, offset: 6, offsetColor: '#93278f', offsetColor2: '#22b573', anim: false, shadow: 'versatz' },
    },
    weich: {
      name: 'Weich', beschreibung: 'Pastell, Glas-Karten, große Rundungen. Freundlich und leise.',
      colors: { bg: '#f3eef6', bg2: '#ffffff', fg: '#1f1a24', muted: '#6a6072', line: '#e1d7e8', accent: '#7a2b8f', accentFg: '#ffffff', accent2: '#4fc59a', danger: '#c7323a', dangerFg: '#ffffff', ok: '#2a8a62' },
      fonts: { head: 'outfit', body: 'outfit', mono: 'jetbrains-mono', headWeight: 700, headCase: 'none', headTracking: -0.02, bodySize: 17 },
      shape: { radius: 26, radiusSm: 14, btnRadius: 999, border: 1, maxw: 1080 },
      effects: { grain: 0.03, glow: 0.55, glass: 14, offset: 0, offsetColor: '#7a2b8f', offsetColor2: '', anim: true, shadow: 'weich' },
    },
    kontrast: {
      name: 'Klar lesbar', beschreibung: 'Höchster Kontrast, keine Effekte, Schrift für schlechte Sicht. Barrierearm.',
      colors: { bg: '#000000', bg2: '#111111', fg: '#ffffff', muted: '#d6d6d6', line: '#ffffff', accent: '#ffd400', accentFg: '#000000', accent2: '#ffd400', danger: '#ff4d4d', dangerFg: '#000000', ok: '#5dff9d' },
      fonts: { head: 'atkinson-hyperlegible', body: 'atkinson-hyperlegible', mono: 'jetbrains-mono', headWeight: 700, headCase: 'none', headTracking: 0, bodySize: 19 },
      shape: { radius: 8, radiusSm: 6, btnRadius: 8, border: 2, maxw: 960 },
      effects: { grain: 0, glow: 0, glass: 0, offset: 0, offsetColor: '#ffd400', offsetColor2: '', anim: false, shadow: 'keiner' },
    },
    beton: {
      name: 'Beton', beschreibung: 'Grau, eckig, Schreibmaschine. Nüchtern wie ein Club-Flur.',
      colors: { bg: '#e9e8e4', bg2: '#f7f6f2', fg: '#121212', muted: '#5a5955', line: '#121212', accent: '#121212', accentFg: '#e9e8e4', accent2: '#93278f', danger: '#d11a1a', dangerFg: '#ffffff', ok: '#1b7d4a' },
      fonts: { head: 'space-mono', body: 'space-grotesk', mono: 'space-mono', headWeight: 700, headCase: 'uppercase', headTracking: -0.01, bodySize: 17 },
      shape: { radius: 0, radiusSm: 0, btnRadius: 0, border: 2, maxw: 1120 },
      effects: { grain: 0.12, glow: 0, glass: 0, offset: 0, offsetColor: '#121212', offsetColor2: '', anim: false, shadow: 'hart' },
    },
    glut: {
      name: 'Glut', beschreibung: 'Warmes Schwarz mit Orange – wie Lichterketten nach Mitternacht.',
      colors: { bg: '#140e0a', bg2: '#21170f', fg: '#fbf3e8', muted: '#c2ab95', line: '#3a2a1d', accent: '#fbb03b', accentFg: '#1b1006', accent2: '#e2456b', danger: '#ff5a4f', dangerFg: '#1b0606', ok: '#4ad38c' },
      fonts: { head: 'dm-serif-display', body: 'manrope', mono: 'jetbrains-mono', headWeight: 400, headCase: 'none', headTracking: -0.01, bodySize: 17 },
      shape: { radius: 18, radiusSm: 10, btnRadius: 999, border: 1, maxw: 1080 },
      effects: { grain: 0.08, glow: 0.35, glass: 0, offset: 0, offsetColor: '#fbb03b', offsetColor2: '', anim: true, shadow: 'weich' },
    },
  };

  /* Hausstil von uffjepasst: Signalgelb wie ein Warnschild, schwarz abgesetzt. */
  PRESETS.uffjepasst = {
    name: 'uffjepasst', beschreibung: 'Signalgelb und Schwarz wie ein Warnschild, Absperrband im Kopf. Fällt auf, bleibt lesbar.',
    colors: { bg: '#ffd23f', bg2: '#fff4c4', fg: '#111111', muted: '#3d3728', line: '#111111', accent: '#111111', accentFg: '#ffd23f', accent2: '#e63b2e', danger: '#b3170d', dangerFg: '#ffffff', ok: '#16653a' },
    fonts: { head: 'anton', body: 'archivo', mono: 'space-mono', headWeight: 400, headCase: 'uppercase', headTracking: 0.01, bodySize: 17 },
    shape: { radius: 0, radiusSm: 0, btnRadius: 0, border: 2, maxw: 1120 },
    effects: { grain: 0.06, glow: 0, glass: 0, offset: 0, offsetColor: '#111111', offsetColor2: '', anim: false, shadow: 'hart' },
    stil: { deko: 'band', akzent: 'balken', knopfGross: true, hintergrund: 'muster', muster: 'punkte', musterStaerke: 0.09, h1: 'riesig', einblenden: true },
  };

  /* Weitere Gestaltung, die über Farben/Schriften/Formen hinausgeht */
  var STIL_STANDARD = {
    hintergrund: 'einfarbig',  // einfarbig | verlauf | muster | bild
    farbe2: '', winkel: 160,     // Verlauf
    muster: 'punkte', musterStaerke: 0.1,   // punkte | raster | streifen | wellen
    bild: '', abdunkeln: 0.55,   // Hintergrundbild (aus den Medien der Website)
    deko: 'keine',               // keine | band (Absperrband) | linie
    knoepfe: 'gefuellt',         // gefuellt | umrandet | weich
    knopfGross: false,
    links: 'unterstrichen',      // unterstrichen | farbe | marker
    akzent: 'keiner',            // keiner | unterstrich | balken | hinterlegt  (Überschriften)
    kopf: 'mitlaufend',          // mitlaufend | mittig | statisch | transparent
    abstand: 'normal',           // kompakt | normal | luftig
    h1: 'normal',                // klein | normal | gross | riesig
    karten: 'standard',          // standard | rahmen | ohne
    einblenden: false,           // Bausteine beim Scrollen einblenden
    modus: 'fest',               // fest | auto (helle/dunkle Variante nach Gerät)
    zweit: 'nacht',              // Farbvorlage für die andere Variante
  };

  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function preset(id) { return clone(PRESETS[id] || PRESETS.nacht); }
  function normalize(d) {
    var basis = preset((d && d.preset) || 'nacht');
    d = d || {};
    return {
      preset: d.preset || 'nacht',
      colors: Object.assign(basis.colors, d.colors || {}),
      fonts: Object.assign(basis.fonts, d.fonts || {}),
      shape: Object.assign(basis.shape, d.shape || {}),
      effects: Object.assign(basis.effects, d.effects || {}),
      stil: Object.assign(clone(STIL_STANDARD), basis.stil || {}, d.stil || {}),
    };
  }

  /* CSS-Regeln für die Stil-Einstellungen. Nur Klassen/Selektoren, keine Inline-Stile (CSP). */
  function farbVars(c) {
    var dunkel = isDark(c.bg);
    return '--bg:' + c.bg + ';--bg-2:' + c.bg2 + ';--fg:' + c.fg + ';--muted:' + c.muted + ';--line:' + c.line + ';--accent:' + c.accent
      + ';--accent-fg:' + c.accentFg + ';--accent-2:' + (c.accent2 || c.accent) + ';--danger:' + c.danger + ';--danger-fg:' + c.dangerFg
      + ';--ok:' + c.ok + ';--link:' + linkFarbe(c) + ';--card-bg:' + c.bg2 + ';color-scheme:' + (dunkel ? 'dark' : 'light')
      + ';--fx-grain-blend:' + (dunkel ? 'overlay' : 'multiply') + ';--sponsor-filter:' + (dunkel ? 'grayscale(1) brightness(1.6)' : 'grayscale(1)') + ';';
  }
  function sicherUrl(u) { u = String(u || ''); return /^(\/|https:\/\/)[^"'()\s<>]+$/.test(u) ? u : ''; }
  function stilCss(d) {
    var s = d.stil, c = d.colors, css = '';
    var mix = function (farbe, prozent) { return 'color-mix(in srgb, ' + farbe + ' ' + Math.round(prozent) + '%, transparent)'; };
    // Hintergrund
    if (s.hintergrund === 'verlauf') {
      css += 'body{background:linear-gradient(' + (Number(s.winkel) || 0) + 'deg,var(--bg),' + (s.farbe2 || c.bg2) + ') fixed}';
    } else if (s.hintergrund === 'muster') {
      var m = mix('var(--fg)', Math.max(2, Math.min(40, (Number(s.musterStaerke) || 0.1) * 100)));
      var bild = {
        punkte: 'radial-gradient(' + m + ' 1.2px,transparent 1.6px) 0 0/22px 22px',
        raster: 'linear-gradient(' + m + ' 1px,transparent 1px) 0 0/28px 28px,linear-gradient(90deg,' + m + ' 1px,transparent 1px) 0 0/28px 28px',
        streifen: 'repeating-linear-gradient(135deg,' + m + ' 0 2px,transparent 2px 16px)',
        wellen: 'radial-gradient(circle at 50% 100%,transparent 9px,' + m + ' 10px,' + m + ' 11px,transparent 12px) 0 0/24px 12px',
      }[s.muster] || '';
      if (bild) css += 'body{background:' + bild + ',var(--bg)}';
    } else if (s.hintergrund === 'bild' && sicherUrl(s.bild)) {
      var rgb = hexToRgb(c.bg) || [0, 0, 0], a = Math.max(0, Math.min(0.95, Number(s.abdunkeln) || 0));
      var schleier = 'rgba(' + rgb.join(',') + ',' + a + ')';
      css += 'body{background:linear-gradient(' + schleier + ',' + schleier + '),url("' + sicherUrl(s.bild) + '") center/cover fixed,var(--bg)}';
    }
    // Deko
    if (s.deko === 'band') css += '.site-header{border-bottom:0}.site-header::after{content:"";position:absolute;left:0;right:0;bottom:-10px;height:10px;background:repeating-linear-gradient(-45deg,var(--fg) 0 14px,var(--accent-fg) 14px 28px)}'
      + '.site-footer{border-top:0;position:relative}.site-footer::before{content:"";position:absolute;left:0;right:0;top:0;height:10px;background:repeating-linear-gradient(-45deg,var(--fg) 0 14px,var(--accent-fg) 14px 28px)}';
    if (s.deko === 'linie') css += 'body{border-top:6px solid var(--accent)}';
    // Knöpfe
    if (s.knoepfe === 'umrandet') css += '.btn-primary{background:transparent;color:var(--fg);border-color:var(--accent)}.btn-primary:hover{background:var(--accent);color:var(--accent-fg)}';
    if (s.knoepfe === 'weich') css += '.btn-primary{background:' + mix('var(--accent)', 22) + ';color:var(--fg);border-color:transparent}.btn-primary:hover{background:var(--accent);color:var(--accent-fg)}';
    if (s.knopfGross) css += '.btn,.btn-notfall{text-transform:uppercase;letter-spacing:.06em}';
    // Links im Text
    if (s.links === 'farbe') css += 'main a:not(.btn){text-decoration:none}main a:not(.btn):hover{text-decoration:underline}';
    if (s.links === 'marker') css += 'main a:not(.btn){text-decoration:none;color:var(--fg);background:linear-gradient(transparent 58%,' + mix('var(--accent)', 45) + ' 0)}';
    // Überschriften
    if (s.akzent === 'unterstrich') css += '.blk h1::after,.blk h2::after{content:"";display:block;width:2.2em;max-width:40%;height:.12em;background:var(--accent);margin-top:.3em}.blk.ausr-mitte h1::after,.blk.ausr-mitte h2::after{margin-left:auto;margin-right:auto}';
    if (s.akzent === 'balken') css += '.blk h1,.blk h2{border-left:.16em solid var(--accent-2,var(--accent));padding-left:.4em}.blk.ausr-mitte h1,.blk.ausr-mitte h2{border-left:0;padding-left:0}';
    if (s.akzent === 'hinterlegt') css += '.blk h1,.blk h2{display:inline-block;background:var(--accent);color:var(--accent-fg);padding:.06em .3em}.blk.ton-akzent h1,.blk.ton-akzent h2{background:var(--fg);color:var(--bg)}';
    // Kopfzeile
    if (s.kopf === 'mittig') css += '.site-header-inner{flex-direction:column;justify-content:center;text-align:center}';
    if (s.kopf === 'statisch') css += '.site-header{position:relative}';
    if (s.kopf === 'transparent') css += '.site-header{background:transparent;backdrop-filter:none;-webkit-backdrop-filter:none;border-bottom-color:transparent;position:absolute;left:0;right:0}';
    // Abstände, Titelgröße, Karten
    if (s.abstand === 'kompakt') css += ':root{--blk-pad:clamp(2rem,1.5rem + 2vw,4rem);--gap:.9rem}';
    if (s.abstand === 'luftig') css += ':root{--blk-pad:clamp(4rem,3rem + 6vw,9.5rem);--gap:1.8rem}';
    var h1 = { klein: '3.4rem', gross: '5.8rem', riesig: '7.4rem' }[s.h1];
    if (h1) css += ':root{--h1-max:' + h1 + '}';
    if (s.karten === 'rahmen') css += '.karte{background:transparent;box-shadow:none;backdrop-filter:none}';
    if (s.karten === 'ohne') css += '.karte{background:transparent;border-color:transparent;box-shadow:none;backdrop-filter:none;padding-left:0;padding-right:0}';
    // Einblenden beim Scrollen – nur wo der Browser das ohne JavaScript kann
    if (s.einblenden) css += '@supports (animation-timeline:view()){@keyframes sis-rein{from{opacity:0;transform:translateY(24px)}to{opacity:1;transform:none}}.blk:not(.blk-hero){animation:sis-rein linear both;animation-timeline:view();animation-range:entry 0% cover 22%}}@media (prefers-reduced-motion:reduce){.blk{animation:none!important}}';
    // Helle/dunkle Variante nach Geräteeinstellung
    if (s.modus === 'auto' && PRESETS[s.zweit]) {
      var zweit = PRESETS[s.zweit].colors;
      if (isDark(zweit.bg) !== isDark(c.bg)) css += '@media (prefers-color-scheme:' + (isDark(zweit.bg) ? 'dark' : 'light') + '){:root{' + farbVars(zweit) + '}}';
    }
    return css ? '/* Stil */\n' + css + '\n' : '';
  }

  /* ---------------------------------------------------------- Farben */
  function hexToRgb(hex) {
    var h = String(hex || '').replace('#', '');
    if (h.length === 3) h = h.split('').map(function (c) { return c + c; }).join('');
    var n = parseInt(h, 16);
    if (isNaN(n) || h.length !== 6) return null;
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function luminance(hex) {
    var rgb = hexToRgb(hex); if (!rgb) return 0;
    var c = rgb.map(function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  }
  /** WCAG-Kontrastverhältnis (1–21) */
  function contrast(a, b) {
    var l1 = luminance(a), l2 = luminance(b);
    return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
  }
  function isDark(hex) { return luminance(hex) < 0.2; }

  /** Linkfarbe: eigene, sonst Akzent – reicht dessen Kontrast nicht, die Textfarbe. */
  function linkFarbe(c) { return c.link || (contrast(c.accent, c.bg) >= 4.5 ? c.accent : c.fg); }

  /** Prüft alle wichtigen Paarungen. [{was, a, b, ratio, soll, ok}] */
  function contrastReport(design) {
    var c = normalize(design).colors;
    var paare = [
      ['Text auf Hintergrund', c.fg, c.bg, 4.5],
      ['Text auf Karten', c.fg, c.bg2, 4.5],
      ['Gedämpfter Text auf Hintergrund', c.muted, c.bg, 3],
      ['Knopfschrift auf Akzent', c.accentFg, c.accent, 4.5],
      ['Notfall-Knopf', c.dangerFg, c.danger, 4.5],
      ['Links auf Hintergrund', linkFarbe(c), c.bg, 4.5],
    ];
    return paare.map(function (p) {
      var r = contrast(p[1], p[2]);
      return { was: p[0], a: p[1], b: p[2], ratio: Math.round(r * 100) / 100, soll: p[3], ok: r >= p[3] };
    });
  }

  /* ---------------------------------------------------------- Schriften */
  // katalog = Inhalt von assets/fonts/katalog.json
  function fontInfo(katalog, id) {
    var liste = (katalog && katalog.schriften) || [];
    for (var i = 0; i < liste.length; i++) if (liste[i].id === id) return liste[i];
    return { id: id, name: id, weights: [400], stack: 'system-ui, sans-serif' };
  }
  function fontFamily(katalog, id) {
    var f = fontInfo(katalog, id);
    return '"' + f.name + '", ' + (f.ersatzzeichen ? '"Ersatzzeichen", ' : '') + f.stack;
  }
  function fontFaces(katalog, ids, basis) {
    basis = basis || '/assets/fonts/';
    var css = '', gesehen = {};
    ids.forEach(function (id) {
      if (!id || gesehen[id]) return; gesehen[id] = 1;
      var f = fontInfo(katalog, id);
      (f.weights || [400]).forEach(function (w) {
        // Eigene (hochgeladene) Schriften bringen ihre Datei-Adresse mit
        var url = f.dateien && f.dateien[w] ? f.dateien[w] : basis + f.id + '-' + w + '.woff2';
        var fmt = { woff2: 'woff2', woff: 'woff', ttf: 'truetype', otf: 'opentype' }[String(url).split('?')[0].split('.').pop().toLowerCase()] || 'woff2';
        css += '@font-face{font-family:"' + f.name + '";src:url("' + url + '") format("' + fmt + '");font-weight:' + w + ';font-style:normal;font-display:swap}\n';
      });
      if (f.zusatz) {
        // Kirilir hat keine eigene 8: kommt aus der Zusatzdatei, gilt nur für dieses Zeichen
        css += '@font-face{font-family:"' + f.name + '";src:url("' + basis + f.zusatz + '.woff2") format("woff2");font-weight:400;font-style:normal;font-display:swap;unicode-range:U+0038}\n';
      }
      if (f.ersatzzeichen && !gesehen.__ersatz) {
        gesehen.__ersatz = 1;
        // Zeichen, die der Handschrift fehlen, kommen aus einer angepassten Systemschrift
        css += '@font-face{font-family:"Ersatzzeichen";src:local("Segoe UI"),local("Helvetica Neue"),local("Roboto"),local("Arial");size-adjust:86%;font-display:swap}\n';
      }
    });
    return css;
  }

  /* ---------------------------------------------------------- CSS bauen */
  function px(n) { return (Number(n) || 0) + 'px'; }

  function toCss(design, katalog, opts) {
    opts = opts || {};
    var d = normalize(design), c = d.colors, f = d.fonts, s = d.shape, e = d.effects;
    var dunkel = isDark(c.bg);
    var head = fontInfo(katalog, f.head);
    var schatten = 'none', knopfSchatten = 'none';
    var off = Number(e.offset) || 0;
    if (e.shadow === 'versatz' && off > 0) {
      schatten = off + 'px ' + off + 'px 0 0 ' + e.offsetColor + (e.offsetColor2 ? ', ' + (off * 2) + 'px ' + (off * 2) + 'px 0 0 ' + e.offsetColor2 : '');
      var k = Math.max(2, Math.round(off * 0.6));
      knopfSchatten = k + 'px ' + k + 'px 0 0 ' + e.offsetColor;
    } else if (e.shadow === 'weich') {
      schatten = dunkel ? '0 1px 0 rgba(255,255,255,.04) inset, 0 20px 40px -24px rgba(0,0,0,.7)' : '0 1px 2px rgba(20,15,25,.05), 0 18px 40px -26px rgba(20,15,25,.35)';
    } else if (e.shadow === 'hart') {
      schatten = '4px 4px 0 0 ' + c.fg;
      knopfSchatten = '3px 3px 0 0 ' + c.fg;
    }
    var glas = Number(e.glass) || 0;
    var kartenGrund = glas > 0 ? 'color-mix(in srgb, ' + c.bg2 + ' 62%, transparent)' : c.bg2;
    var vars = {
      '--bg': c.bg, '--bg-2': c.bg2, '--fg': c.fg, '--muted': c.muted, '--line': c.line,
      '--accent': c.accent, '--accent-fg': c.accentFg, '--accent-2': c.accent2 || c.accent,
      '--danger': c.danger, '--danger-fg': c.dangerFg, '--ok': c.ok, '--link': linkFarbe(c),
      '--font-head': fontFamily(katalog, f.head), '--font-body': fontFamily(katalog, f.body), '--font-mono': fontFamily(katalog, f.mono),
      '--head-weight': String(Math.min(f.headWeight || 700, Math.max.apply(null, head.weights || [400]))),
      '--head-case': f.headCase || 'none', '--head-tracking': (Number(f.headTracking) || 0) + 'em',
      '--head-lh': String(head.zeilenhoehe || (f.headCase === 'uppercase' ? 1.05 : 1.1)),
      '--body-size': px(f.bodySize || 17),
      '--radius': px(s.radius), '--radius-sm': px(s.radiusSm), '--btn-radius': px(s.btnRadius),
      '--card-border': px(s.border), '--btn-border': px(Math.max(1.5, s.border)), '--maxw': px(s.maxw || 1120),
      '--card-shadow': schatten, '--btn-shadow': knopfSchatten, '--card-bg': kartenGrund,
      '--fx-grain': String(Number(e.grain) || 0), '--fx-grain-blend': dunkel ? 'overlay' : 'multiply',
      '--fx-glow': String(Number(e.glow) || 0), '--fx-glass': px(glas),
      '--fx-anim': e.anim ? 'sis-drift 38s ease-in-out infinite' : 'none',
      '--sponsor-filter': dunkel ? 'grayscale(1) brightness(1.6)' : 'grayscale(1)',
    };
    var css = '/* Erzeugt vom uffjepasst Manager – Design "' + (PRESETS[d.preset] ? PRESETS[d.preset].name : d.preset) + '". Nicht von Hand ändern, im Manager unter "Design" anpassen. */\n';
    css += fontFaces(katalog, [f.head, f.body, f.mono], opts.fontBase);
    css += ':root{color-scheme:' + (dunkel ? 'dark' : 'light') + ';';
    Object.keys(vars).forEach(function (k) { css += k + ':' + vars[k] + ';'; });
    css += '}\n';
    css += stilCss(d);
    if (opts.extra) css += opts.extra + '\n';
    return css;
  }

  return { PRESETS: PRESETS, STIL_STANDARD: STIL_STANDARD, preset: preset, normalize: normalize, toCss: toCss, contrast: contrast, contrastReport: contrastReport, isDark: isDark, fontFamily: fontFamily, fontFaces: fontFaces, hexToRgb: hexToRgb };
}));
