/* Einnahmen: Sponsoren-Flächen (selbst verkauft, ohne Werbenetzwerk) und
   Spenden-Knopf. Aufrufe und Klicks werden ohne Cookies gezählt. */
(function () {
  'use strict';
  var M = window.M, h = M.h, S = M.S;
  var PLAETZE = [['landing', 'Startseite'], ['info', 'Info-Seite'], ['event', 'Event-Meldeseiten'], ['seite', 'übrige Seiten']];

  M.views.einnahmen = {
    render: async function (box) {
      M.kopf('Einnahmen', 'Sponsoren und Spenden – ohne Werbenetzwerk, ohne Tracking');
      var sp = S.projekt.entwurf.sponsoren = Object.assign({ title: 'Unterstützt von', items: [], donate: { text: 'Unterstützen', url: '' } }, S.projekt.entwurf.sponsoren || {});
      var zahlen = {};
      if (M.online()) {
        try {
          var bis = new Date().toISOString().slice(0, 10), von = new Date(Date.now() - 89 * 86400000).toISOString().slice(0, 10);
          (await M.api('GET', '/stats?from=' + von + '&to=' + bis)).rows.forEach(function (r) { if (r.scope === 'sponsor') { zahlen[r.k] = zahlen[r.k] || { view: 0, click: 0 }; zahlen[r.k][r.metric] += Number(r.n); } });
        } catch (e) { /* ohne Zahlen weiter */ }
      }
      var speichern = function () { M.entwurf('sponsoren', sp); };
      var liste = h('div');

      function zeichneListe() {
        M.leeren(liste);
        if (!sp.items.length) { liste.appendChild(h('div', { class: 'leer' }, h('h3', null, 'Noch keine Sponsoren'), h('p', null, 'Lokale Läden, Getränkehersteller, Kollektive – wer euer Awareness-Konzept unterstützt, bekommt hier sein Logo.'))); return; }
        sp.items.forEach(function (s, i) {
          var z = zahlen[s.id] || { view: 0, click: 0 };
          var karte = h('div', { class: 'karte' });
          karte.appendChild(h('div', { class: 'karte-kopf' }, h('h3', null, s.name || 'Sponsor'), h('span', { class: 'badge ' + (s.active ? 'gruen' : '') }, s.active ? 'aktiv' : 'aus'),
            h('span', { class: 'hinweis' }, M.zahl(z.view) + ' Einblendungen · ' + M.zahl(z.click) + ' Klicks' + (z.view ? ' · ' + (z.click / z.view * 100).toFixed(1) + ' %' : '') + ' (90 Tage)'),
            h('div', { class: 'rechts' }, M.knopf('', async function () { if (await M.frage('Sponsor entfernen?', s.name || '', 'Entfernen', true)) { sp.items.splice(i, 1); speichern(); zeichneListe(); } }, 'leise klein', 'weg'))));
          var bild = { bild: s.image ? { url: s.image } : null };
          karte.appendChild(h('div', { class: 'spalten' },
            h('div', null,
              M.feld({ key: 'name', label: 'Name' }, s, function () { speichern(); karte.querySelector('h3').textContent = s.name; }),
              M.feld({ key: 'link', label: 'Link', art: 'url', opt: 'optional', platzhalter: 'https://…' }, s, speichern),
              M.feld({ key: 'bild', label: 'Logo', art: 'bild', kind: 'sponsor', maxPx: 600, hilfe: 'Wird dezent in Graustufen gezeigt, bei Berührung farbig.' }, bild, function (k, v) { s.image = v ? v.url : ''; speichern(); })),
            h('div', null,
              M.feld({ key: 'active', label: 'Anzeigen', art: 'bool' }, s, function () { speichern(); zeichneListe(); }),
              h('div', { class: 'feld' }, h('div', { class: 'label' }, 'Wo'), h('div', null, PLAETZE.map(function (p) {
                var o = { an: (s.placements || []).indexOf(p[0]) >= 0 };
                return M.feld({ key: 'an', label: p[1], art: 'bool' }, o, function (k, v) {
                  s.placements = (s.placements || []).filter(function (x) { return x !== p[0]; }); if (v) s.placements.push(p[0]); speichern();
                });
              }))),
              h('div', { class: 'feld-reihe' }, M.feld({ key: 'from', label: 'ab', art: 'date', opt: 'optional' }, s, speichern), M.feld({ key: 'to', label: 'bis', art: 'date', opt: 'optional' }, s, speichern)))));
          liste.appendChild(karte);
        });
      }

      box.appendChild(h('div', { class: 'karte-kopf' }, h('h2', null, 'Sponsoren'),
        h('div', { class: 'rechts' }, M.knopf('Sponsor hinzufügen', function () {
          sp.items.push({ id: 's' + Math.random().toString(36).slice(2, 9), name: '', image: '', link: '', placements: ['landing', 'info', 'event'], active: true, from: '', to: '' });
          speichern(); zeichneListe();
        }, 'primaer', 'plus'))));
      box.appendChild(M.feld({ key: 'title', label: 'Überschrift über den Logos' }, sp, speichern));
      box.appendChild(liste);
      zeichneListe();

      box.appendChild(h('div', { class: 'karte', style: { marginTop: '16px' } }, h('h2', null, 'Spenden'),
        h('p', { class: 'hinweis' }, 'Ein Knopf, der zu deiner Spendenseite führt (PayPal.me, Ko-fi, Betterplace, Steady, Vereinskonto-Seite …). Erscheint überall, wo du den Baustein „Spenden-Knopf“ einsetzt. Kostet nichts extra.'),
        h('div', { class: 'feld-reihe' }, M.feld({ key: 'text', label: 'Beschriftung' }, sp.donate, speichern), M.feld({ key: 'url', label: 'Adresse (https://)', art: 'url', platzhalter: 'https://paypal.me/…' }, sp.donate, speichern))));

      box.appendChild(h('div', { class: 'karte' }, h('h2', null, 'Warum kein Google AdSense o. Ä.?'),
        h('p', null, 'Werbenetzwerke laden fremde Skripte, setzen Cookies und brauchen ein Einwilligungs-Banner. Auf einer Seite, auf der Menschen anonym Belästigung melden, zerstört das Vertrauen – und die Sicherheitsregeln der Website blockieren fremde Skripte bewusst.'),
        h('p', null, 'Günstiger und passender: Logo-Flächen direkt an lokale Partner verkaufen (z. B. pro Event oder Saison), Spenden-Link, und Pakete auf der Info-Seite. Du behältst 100 %, es gibt kein Abo und keine Mindestumsätze. Die Klick- und Einblendungszahlen hier kannst du Sponsoren als Nachweis zeigen.'),
        h('p', { class: 'hinweis' }, 'Wer trotzdem Affiliate-Links nutzen will: als normaler Link in einem Baustein, gekennzeichnet als Werbung.')));
    },
  };
})();
