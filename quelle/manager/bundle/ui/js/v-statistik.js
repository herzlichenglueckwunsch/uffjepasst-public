/* Statistik ohne Cookies: Tageszähler der Website. */
(function () {
  'use strict';
  var M = window.M, h = M.h, S = M.S;
  var Z = { tage: 30 };
  var SEITEN_NAMEN = { start: 'Startseite' };

  function tageListe(von, bis) {
    var out = [], d = new Date(von + 'T00:00:00Z'), ende = new Date(bis + 'T00:00:00Z');
    while (d <= ende) { out.push(d.toISOString().slice(0, 10)); d.setUTCDate(d.getUTCDate() + 1); }
    return out;
  }
  /* Liniendiagramm als SVG. reihen = [{name, farbe, werte: []}] */
  function diagramm(tage, reihen) {
    var W = 900, H = 220, pl = 36, pr = 10, pt = 12, pb = 26;
    var max = Math.max(1, Math.max.apply(null, reihen.map(function (r) { return Math.max.apply(null, r.werte); })));
    var stufe = Math.pow(10, Math.floor(Math.log10(max))); var oben = Math.ceil(max / stufe) * stufe;
    var x = function (i) { return pl + (W - pl - pr) * (tage.length < 2 ? 0.5 : i / (tage.length - 1)); };
    var y = function (v) { return pt + (H - pt - pb) * (1 - v / oben); };
    var s = '<svg class="diagramm" viewBox="0 0 ' + W + ' ' + H + '">';
    for (var g = 0; g <= 4; g++) { var gy = y(oben * g / 4); s += '<line class="gitter" x1="' + pl + '" x2="' + (W - pr) + '" y1="' + gy + '" y2="' + gy + '"/><text x="' + (pl - 6) + '" y="' + (gy + 4) + '" text-anchor="end">' + Math.round(oben * g / 4) + '</text>'; }
    var schritt = Math.max(1, Math.ceil(tage.length / 8));
    tage.forEach(function (t, i) { if (i % schritt === 0 || (i === tage.length - 1 && (tage.length - 1) % schritt >= schritt / 2)) s += '<text x="' + x(i) + '" y="' + (H - 6) + '" text-anchor="middle">' + t.slice(8, 10) + '.' + t.slice(5, 7) + '.</text>'; });
    reihen.forEach(function (r) {
      var pts = r.werte.map(function (v, i) { return x(i).toFixed(1) + ',' + y(v).toFixed(1); }).join(' ');
      s += '<polyline points="' + pl + ',' + y(0) + ' ' + pts + ' ' + x(r.werte.length - 1) + ',' + y(0) + '" fill="' + r.farbe + '" fill-opacity=".08" stroke="none"/>';
      s += '<polyline points="' + pts + '" fill="none" stroke="' + r.farbe + '" stroke-width="2" vector-effect="non-scaling-stroke" stroke-linejoin="round"/>';
    });
    return s + '</svg>';
  }

  M.views.statistik = {
    render: async function (box) {
      M.kopf('Statistik', 'Ohne Cookies, ohne IP-Speicherung, ohne Fremddienste');
      if (!M.online()) { M.nichtVerbunden(box); return; }
      var inhalt = h('div');
      box.appendChild(h('div', { class: 'zeile', style: { marginBottom: '16px' } }, M.feldSegment([[7, '7 Tage'], [30, '30 Tage'], [90, '90 Tage'], [365, '1 Jahr']], Z.tage, function (v) { Z.tage = Number(v); laden(); })));
      box.appendChild(inhalt);
      async function laden() {
        M.leeren(inhalt);
        var bis = new Date().toISOString().slice(0, 10);
        var von = new Date(Date.now() - (Z.tage - 1) * 86400000).toISOString().slice(0, 10);
        var r = await M.api('GET', '/stats?from=' + von + '&to=' + bis);
        var tage = tageListe(r.from, r.to);
        var sum = {}, proTag = {};
        r.rows.forEach(function (z) {
          var key = z.scope + '|' + z.k + '|' + z.metric;
          sum[key] = (sum[key] || 0) + Number(z.n);
          var tk = z.scope + '|' + z.metric;
          if (!proTag[tk]) proTag[tk] = {};
          proTag[tk][z.day] = (proTag[tk][z.day] || 0) + Number(z.n);
        });
        var gesamt = function (scope, metric) { return Object.keys(sum).filter(function (k) { var p = k.split('|'); return p[0] === scope && p[2] === metric; }).reduce(function (a, k) { return a + sum[k]; }, 0); };
        var reihe = function (scope, metric) { var m = proTag[scope + '|' + metric] || {}; return tage.map(function (t) { return m[t] || 0; }); };
        var kachel = function (w, was) { return h('div', { class: 'kachel' }, h('span', { class: 'wert' }, M.zahl(w)), h('span', { class: 'was' }, was)); };
        inhalt.appendChild(h('div', { class: 'raster r4' },
          kachel(gesamt('page', 'view'), 'Aufrufe Website'), kachel(gesamt('page', 'visitor'), 'Besuche (pro Tag gezählt)'),
          kachel(gesamt('event', 'qr'), 'QR-Scans'), kachel(gesamt('event', 'report') + gesamt('event', 'emergency'), 'Meldungen + Notrufe')));
        var farben = { a: '#22b573', b: '#c16bbd', c: '#f2a93b', d: '#ef5350' };
        var k1 = h('div', { class: 'karte', style: { marginTop: '16px' } }, h('h3', null, 'Verlauf'));
        k1.insertAdjacentHTML('beforeend', diagramm(tage, [
          { farbe: farben.a, werte: reihe('page', 'view') }, { farbe: farben.b, werte: reihe('event', 'view') }, { farbe: farben.c, werte: reihe('event', 'qr') }, { farbe: farben.d, werte: tage.map(function (t, i) { return reihe('event', 'report')[i] + reihe('event', 'emergency')[i]; }) },
        ]));
        k1.appendChild(h('div', { class: 'legende' }, h('span', { style: { '--c': farben.a } }, 'Website'), h('span', { style: { '--c': farben.b } }, 'Event-Seiten'), h('span', { style: { '--c': farben.c } }, 'QR-Scans'), h('span', { style: { '--c': farben.d } }, 'Meldungen')));
        inhalt.appendChild(k1);

        // Events
        var evZeilen = r.events.map(function (e) {
          var g = function (m) { return sum['event|' + e.id + '|' + m] || 0; };
          return { e: e, view: g('view'), qr: g('qr'), report: g('report'), emergency: g('emergency') };
        }).filter(function (z) { return z.view || z.qr || z.report || z.emergency; }).sort(function (a, b) { return b.view - a.view; });
        var spalten = h('div', { class: 'spalten', style: { marginTop: '16px' } });
        spalten.appendChild(h('div', { class: 'karte' }, h('h3', null, 'Events'), evZeilen.length ? h('table', { class: 'tabelle' },
          h('thead', null, h('tr', null, h('th', null, 'Event'), h('th', { class: 'zahl' }, 'Aufrufe'), h('th', { class: 'zahl' }, 'davon QR'), h('th', { class: 'zahl' }, 'Meldungen'), h('th', { class: 'zahl' }, 'Notrufe'))),
          h('tbody', null, evZeilen.map(function (z) { return h('tr', null, h('td', null, z.e.name), h('td', { class: 'zahl' }, M.zahl(z.view)), h('td', { class: 'zahl' }, M.zahl(z.qr)), h('td', { class: 'zahl' }, M.zahl(z.report)), h('td', { class: 'zahl' }, M.zahl(z.emergency))); })))
          : h('p', { class: 'hinweis' }, 'Keine Event-Aufrufe in diesem Zeitraum.')));

        // Seiten
        var seiten = {};
        Object.keys(sum).forEach(function (k) { var p = k.split('|'); if (p[0] === 'page' && (p[2] === 'view' || p[2] === 'visitor')) { seiten[p[1]] = seiten[p[1]] || { view: 0, visitor: 0 }; seiten[p[1]][p[2]] += sum[k]; } });
        var sl = Object.keys(seiten).sort(function (a, b) { return seiten[b].view - seiten[a].view; });
        var maxV = sl.length ? seiten[sl[0]].view : 1;
        spalten.appendChild(h('div', { class: 'karte' }, h('h3', null, 'Seiten'), sl.length ? h('table', { class: 'tabelle' },
          h('thead', null, h('tr', null, h('th', null, 'Seite'), h('th', null, ''), h('th', { class: 'zahl' }, 'Aufrufe'), h('th', { class: 'zahl' }, 'Besuche'))),
          h('tbody', null, sl.map(function (s) { return h('tr', null, h('td', null, SEITEN_NAMEN[s] || '/' + s), h('td', { style: { width: '35%' } }, h('div', { class: 'balken', style: { width: (seiten[s].view / maxV * 100) + '%' } })), h('td', { class: 'zahl' }, M.zahl(seiten[s].view)), h('td', { class: 'zahl' }, M.zahl(seiten[s].visitor))); })))
          : h('p', { class: 'hinweis' }, 'Noch keine Aufrufe.')));
        inhalt.appendChild(spalten);

        // Geräte & Herkunft
        var geraete = {}, herkunft = {};
        Object.keys(sum).forEach(function (k) { var p = k.split('|'); if (p[0] !== 'page') return; if (p[2].indexOf('dev:') === 0) geraete[p[2].slice(4)] = (geraete[p[2].slice(4)] || 0) + sum[k]; if (p[2].indexOf('ref:') === 0) herkunft[p[2].slice(4)] = (herkunft[p[2].slice(4)] || 0) + sum[k]; });
        var gSumme = Object.values(geraete).reduce(function (a, b) { return a + b; }, 0) || 1;
        var hl = Object.keys(herkunft).sort(function (a, b) { return herkunft[b] - herkunft[a]; }).slice(0, 12);
        var sp2 = h('div', { class: 'spalten', style: { marginTop: '16px' } });
        sp2.appendChild(h('div', { class: 'karte' }, h('h3', null, 'Geräte'), Object.keys(geraete).length ? h('div', null, Object.keys(geraete).map(function (g) {
          return h('div', { style: { marginBottom: '8px' } }, h('div', { class: 'zeile' }, h('span', null, { mobil: 'Handy', desktop: 'Computer' }[g] || g), h('span', { class: 'hinweis', style: { marginLeft: 'auto' } }, Math.round(geraete[g] / gSumme * 100) + ' %')), h('div', { class: 'balken', style: { width: (geraete[g] / gSumme * 100) + '%' } }));
        })) : h('p', { class: 'hinweis' }, '–')));
        sp2.appendChild(h('div', { class: 'karte' }, h('h3', null, 'Herkunft (verlinkende Seiten)'), hl.length ? h('table', { class: 'tabelle' }, h('tbody', null, hl.map(function (x) { return h('tr', null, h('td', null, x), h('td', { class: 'zahl' }, M.zahl(herkunft[x]))); }))) : h('p', { class: 'hinweis' }, 'Keine – Besuche kamen direkt (QR, Lesezeichen, eingetippt).')));
        inhalt.appendChild(sp2);
        inhalt.appendChild(h('p', { class: 'hinweis', style: { marginTop: '16px' } }, 'So wird gezählt: Tageszähler pro Seite. „Besuche“ entsteht aus einem Prüfwert, der jeden Tag neu gewürfelt und am Folgetag gelöscht wird. Auf den Meldeseiten werden nur Aufrufe, Scans und Meldungen gezählt – niemals, wer meldet. Sponsoren-Zahlen siehe „Einnahmen“.'));
      }
      await laden();
    },
  };
})();
