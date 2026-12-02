/* Übersicht: Lage auf einen Blick. */
(function () {
  'use strict';
  var M = window.M, h = M.h, S = M.S;

  M.views.uebersicht = {
    render: async function (box) {
      var p = S.projekt;
      M.kopf('Übersicht', p.domain, [
        p.domain ? M.knopf('Website', function () { M.k('app.oeffnen', M.basis() + '/'); }, 'leise', 'extern') : null,
        p.domain ? M.knopf('Web-Admin (/team)', function () { M.k('app.oeffnen', M.basis() + '/team/'); }, 'leise', 'extern') : null,
      ]);
      if (!M.online()) {
        box.appendChild(h('div', { class: 'karte' }, h('h2', null, 'Los geht’s mit ' + p.name),
          h('ol', { class: 'schritte-liste' },
            h('li', null, h('div', null, h('b', null, 'Website installieren'), ' – unter ', h('a', { href: '#', onclick: function (e) { e.preventDefault(); M.zeige('system'); } }, 'System'), ' den FTP-Zugang eintragen und auf „Installieren“ klicken.')),
            h('li', null, h('div', null, h('b', null, 'Design & Seiten anpassen'), ' – geht auch schon vorher, alles bleibt als Entwurf gespeichert.')),
            h('li', null, h('div', null, h('b', null, 'Veröffentlichen'), ' – unten links. Danach ist die Website auf dem neuen Stand.')),
            h('li', null, h('div', null, h('b', null, 'Event anlegen, Team eintragen, Flyer drucken.'))))));
        return;
      }
      var st, events, meldungen;
      try {
        st = await M.api('GET', '/status');
        events = (await M.api('GET', '/events')).events;
        meldungen = (await M.api('GET', '/reports?limit=8&offen=1')).reports;
      } catch (e) {
        box.appendChild(h('div', { class: 'hinweis-box gefahr' }, h('b', null, 'Website nicht erreichbar. '), e.message));
        return;
      }
      S.status = st;
      var z = st.zahlen;
      var kachel = function (wert, was, art, tab) { return h('div', { class: 'kachel' + (art ? ' ' + art : '') + (tab ? ' klickbar' : ''), onclick: tab ? function () { M.zeige(tab); } : null }, h('span', { class: 'wert' }, M.zahl(wert)), h('span', { class: 'was' }, was)); };
      box.appendChild(h('div', { class: 'raster r4' },
        kachel(z.notfaelle_offen, z.notfaelle_unquittiert ? z.notfaelle_unquittiert + ' Notruf(e) nicht übernommen!' : 'offene Notrufe', z.notfaelle_offen ? 'rot' : '', 'meldungen'),
        kachel(z.meldungen_offen, 'offene Meldungen', z.meldungen_offen ? '' : 'gruen', 'meldungen'),
        kachel(z.antworten_ungelesen, 'ungelesene Antworten', '', 'meldungen'),
        kachel(z.events_aktiv, 'laufende Events', '', 'events')));
      box.appendChild(h('div', { class: 'abstand' }));

      var spalten = h('div', { class: 'spalten' });
      // Laufende Events
      var aktiv = events.filter(function (e) { return e.status !== 'archived'; });
      spalten.appendChild(h('div', { class: 'karte' },
        h('div', { class: 'karte-kopf' }, h('h2', null, 'Events'), h('div', { class: 'rechts' }, M.knopf('Neues Event', function () { M.zeige('events', { neu: true }); }, 'klein', 'plus'))),
        aktiv.length ? h('table', { class: 'tabelle' }, h('tbody', null, aktiv.map(function (e) {
          return h('tr', { class: 'klickbar', onclick: function () { M.zeige('events', { id: e.id }); } },
            h('td', null, h('div', { class: 'zeile', style: { gap: '8px' } }, h('span', { class: 'status-punkt ' + e.status }), h('b', null, e.name)), h('small', { class: 'hinweis mono' }, '/e/' + e.slug)),
            h('td', { class: 'zahl' }, e.zahlen.offen ? h('span', { class: 'badge gelb' }, e.zahlen.offen + ' offen') : h('span', { class: 'hinweis' }, e.zahlen.gesamt + ' Meldungen')),
            h('td', { class: 'zahl' }, h('span', { class: 'badge ' + (e.im_dienst ? 'gruen' : '') }, e.im_dienst + '/' + e.team + ' im Dienst')));
        }))) : h('div', { class: 'leer' }, 'Noch kein Event.')));

      // Neueste offene Meldungen
      spalten.appendChild(h('div', { class: 'karte' },
        h('div', { class: 'karte-kopf' }, h('h2', null, 'Offene Meldungen'), h('div', { class: 'rechts' }, M.knopf('Alle', function () { M.zeige('meldungen'); }, 'klein leise'))),
        meldungen.length ? h('div', null, meldungen.map(function (r) {
          return h('div', { class: 'listeneintrag' + (r.kind === 'emergency' ? ' notfall' : ''), onclick: function () { M.zeige('meldungen', { id: r.id }); } },
            h('div', { class: 'oben' }, h('span', { class: 'status-punkt ' + r.status }), h('span', { class: 'titel' }, r.kind === 'emergency' ? 'NOTRUF' : r.ref), r.unread_reply ? h('span', { class: 'badge lila' }, 'Antwort') : null,
              h('span', { class: 'hinweis', style: { marginLeft: 'auto' } }, M.vorZeit(r.created_at))),
            h('div', { class: 'meta' }, h('span', null, r.event_name), r.location ? h('span', null, '· ' + r.location) : null),
            r.snippet ? h('div', { class: 'snippet' }, r.snippet) : null);
        })) : h('div', { class: 'leer' }, 'Nichts offen. 🌿')));
      box.appendChild(spalten);
      box.appendChild(h('div', { class: 'abstand' }));

      // Kanäle
      var sms = st.sms || {};
      box.appendChild(h('div', { class: 'karte' }, h('h2', null, 'Alarmwege'),
        h('div', { class: 'raster r3' },
          h('div', null, h('b', null, 'Push'), h('div', { class: 'hinweis' }, st.push ? z.push_geraete + ' Geräte angemeldet' : 'nicht eingerichtet')),
          h('div', null, h('b', null, 'SMS'), h('div', { class: 'hinweis' }, sms.aktiv ? (sms.anbieter + ' · heute ' + sms.budget.used + (sms.budget.unlimited ? '' : ' von ' + sms.budget.limit)) : 'nicht eingerichtet – Team & Alarm')),
          h('div', null, h('b', null, 'Team-Zugänge'), h('div', { class: 'hinweis' }, z.konten + ' aktiv')))));
    },
  };
})();
