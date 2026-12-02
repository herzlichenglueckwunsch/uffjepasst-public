/* Events: anlegen, einstellen, Team im Dienst, Alarm testen. */
(function () {
  'use strict';
  var M = window.M, h = M.h, S = M.S;
  var zustand = { id: null, filter: 'laufend' };

  function eventUrl(e) { return M.basis() + '/e/' + e.slug; }
  function subUrl(e) { var b = M.basis(); return b.replace(/^(https?:\/\/)/, '$1' + e.slug + '.'); }

  M.views.events = {
    render: async function (box, opts) {
      M.kopf('Events', 'Jedes Event hat eigene Meldeseite, eigenen QR-Code und eigenes Team');
      if (!M.online()) { M.nichtVerbunden(box); return; }
      box.className = 'voll';
      if (opts.id) zustand.id = opts.id;
      var events = (await M.api('GET', '/events')).events;
      var links = h('div', { class: 'links' }), rechts = h('div', { class: 'rechts' });
      box.appendChild(h('div', { class: 'werkbank' }, links, rechts));

      function liste() {
        M.leeren(links);
        links.appendChild(h('div', { class: 'zeile', style: { marginBottom: '12px' } },
          M.feldSegment([['laufend', 'Laufend'], ['archiv', 'Archiv']], zustand.filter, function (v) { zustand.filter = v; liste(); }),
          h('span', { style: { flex: 1 } }), M.knopf('Neu', neu, 'primaer klein', 'plus')));
        var sicht = events.filter(function (e) { return zustand.filter === 'archiv' ? e.status === 'archived' : e.status !== 'archived'; });
        if (!sicht.length) links.appendChild(h('div', { class: 'leer' }, zustand.filter === 'archiv' ? 'Archiv ist leer.' : 'Noch kein Event. Lege eins an – z. B. „Sommerfest 2027“.'));
        sicht.forEach(function (e) {
          links.appendChild(h('div', { class: 'listeneintrag' + (e.id === zustand.id ? ' aktiv' : ''), onclick: function () { zustand.id = e.id; liste(); detail(e); } },
            h('div', { class: 'oben' }, h('span', { class: 'status-punkt ' + e.status }), h('span', { class: 'titel' }, e.name),
              e.zahlen.notfaelle ? h('span', { class: 'badge rot' }, e.zahlen.notfaelle) : e.zahlen.offen ? h('span', { class: 'badge gelb' }, e.zahlen.offen) : null),
            h('div', { class: 'meta' }, h('span', { class: 'mono' }, e.slug), h('span', null, M.EVSTATUS[e.status]), e.starts_at ? h('span', null, M.datum(e.starts_at, false)) : null)));
        });
      }
      async function neu() {
        var w = await M.formDialog('Neues Event', [
          { key: 'name', label: 'Name', pflicht: true, platzhalter: 'Sommerfest 2027' },
          { key: 'slug', label: 'Event-Code', opt: 'leer = aus dem Namen', platzhalter: 'sommerfest', hilfe: 'Steht in der Adresse und auf dem Flyer: ' + M.basis().replace(/^https?:\/\//, '') + '/e/code' },
          { key: 'venue', label: 'Ort', opt: 'optional', platzhalter: 'Club, Halle, Park …' },
          { key: 'starts_at', label: 'Beginn', art: 'datetime', opt: 'optional' },
          { key: 'ends_at', label: 'Ende', art: 'datetime', opt: 'optional' },
        ], 'Anlegen');
        if (!w) return;
        var r = await M.api('POST', '/events', { name: w.name, slug: w.slug, venue: w.venue, starts_at: w.starts_at || null, ends_at: w.ends_at || null, status: 'active' });
        events.unshift(r.event); zustand.id = r.event.id; zustand.filter = 'laufend';
        liste(); detail(r.event);
        M.toast('Event angelegt. Trag jetzt das Team ein und erstelle den Flyer.');
      }

      async function detail(e) {
        M.leeren(rechts);
        if (!e) { rechts.appendChild(h('div', { class: 'leer' }, 'Event links auswählen oder neu anlegen.')); return; }
        var d = JSON.parse(JSON.stringify(e));
        var s = d.settings;
        // datetime-local braucht "YYYY-MM-DDTHH:MM"
        ['starts_at', 'ends_at'].forEach(function (k) { if (d[k]) d[k] = String(d[k]).slice(0, 16); });
        var speichern = M.aktion('Speichern', async function () {
          var r = await M.api('PUT', '/events/' + e.id, { name: d.name, slug: d.slug, venue: d.venue, starts_at: d.starts_at || null, ends_at: d.ends_at || null, status: d.status, settings: s });
          Object.assign(e, r.event);
          var i = events.findIndex(function (x) { return x.id === e.id; }); events[i] = r.event;
          liste(); M.toast('Gespeichert – gilt sofort.');
        }, 'primaer', 'check');

        rechts.appendChild(h('div', { class: 'karte-kopf' }, h('h2', null, e.name), h('span', { class: 'badge ' + (e.status === 'active' ? 'gruen' : e.status === 'paused' ? 'gelb' : '') }, M.EVSTATUS[e.status]),
          h('div', { class: 'rechts' }, M.knopf('Flyer & QR', function () { M.zeige('flyer', { eventId: e.id }); }, '', 'flyer'), M.knopf('Seite ansehen', function () { M.k('app.oeffnen', eventUrl(e)); }, 'leise', 'extern'), speichern)));

        rechts.appendChild(h('div', { class: 'karte' },
          h('div', { class: 'feld' }, h('div', { class: 'label' }, 'Adresse der Meldeseite'),
            h('div', { class: 'zeile' }, h('code', null, eventUrl(e)), M.knopf('', function () { M.kopieren(eventUrl(e)); }, 'leise klein', 'kopie')),
            h('div', { class: 'hilfe' }, 'Mit eigener Subdomain: ', h('code', null, subUrl(e)), ' – dafür im Hostinger-hPanel eine Subdomain „' + e.slug + '“ anlegen, die auf denselben Ordner (public_html) zeigt. Der Event-Code funktioniert auch auf der Startseite.')),
          h('div', { class: 'feld-reihe' },
            M.feld({ key: 'name', label: 'Name' }, d),
            M.feld({ key: 'slug', label: 'Event-Code', hilfe: 'Ändern macht alte QR-Codes ungültig!' }, d),
            M.feld({ key: 'venue', label: 'Ort', opt: 'optional' }, d)),
          h('div', { class: 'feld-reihe' },
            M.feld({ key: 'starts_at', label: 'Beginn', art: 'datetime' }, d),
            M.feld({ key: 'ends_at', label: 'Ende', art: 'datetime' }, d),
            M.feld({ key: 'status', label: 'Status', art: 'select', optionen: [['active', 'läuft – nimmt Meldungen an'], ['paused', 'pausiert – Formular gesperrt'], ['archived', 'archiviert – Seite offline']] }, d))));
        rechts.appendChild(h('div', { class: 'karte' }, h('h3', null, 'Meldeseite'),
          M.feld({ key: 'intro', label: 'Begrüßungstext', art: 'textarea' }, s),
          M.feld({ key: 'team_hint', label: 'Hinweis zum Team', opt: 'optional', art: 'textarea', platzhalter: 'z. B. „Unser Awareness-Team trägt lila Westen und ist am Infostand.“' }, s),
          h('div', { class: 'raster r3' },
            M.feld({ key: 'location', label: 'Ort abfragen', art: 'bool' }, s.fields),
            M.feld({ key: 'location_free', label: 'Ort frei eingeben', art: 'bool' }, s.fields),
            M.feld({ key: 'when', label: 'Uhrzeit abfragen', art: 'bool' }, s.fields),
            M.feld({ key: 'person', label: 'Beschreibung Person', art: 'bool' }, s.fields),
            M.feld({ key: 'photo', label: 'Fotos erlauben', art: 'bool' }, s.fields),
            M.feld({ key: 'reply_link', label: 'Antwort-Link anbieten', art: 'bool', hilfe: 'Rückfragen ohne Kontaktdaten' }, s)),
          M.feld({ key: '_orte', label: 'Orte zur Auswahl', art: 'textarea', hilfe: 'Einer pro Zeile' }, { _orte: (s.locations || []).join('\n') }, function (k, v) { s.locations = v.split('\n').map(function (x) { return x.trim(); }).filter(Boolean); }),
          M.feld({ key: 'max_photos', label: 'Fotos pro Meldung', art: 'range', min: 0, max: 6 }, s),
          M.feld({ key: 'thanks', label: 'Danke-Text nach dem Absenden', art: 'textarea' }, s)));

        rechts.appendChild(h('div', { class: 'karte' }, h('h3', null, 'Notruf-Knopf'),
          M.feld({ key: 'emergency', label: 'Notruf-Knopf anzeigen', art: 'bool', hilfe: 'Alarmiert sofort das Team im Dienst – per Push und SMS.' }, s),
          h('div', { class: 'feld-reihe' }, M.feld({ key: 'emergency_label', label: 'Beschriftung' }, s), M.feld({ key: 'emergency_hint', label: 'Erklärung darunter' }, s))));

        // Englische Fassung der Meldeseite
        if (s.englisch === undefined) s.englisch = true;
        var en = h('details', { class: 'karte', open: s.englisch && (s.intro_en || s.thanks_en) ? true : null },
          h('summary', { style: { cursor: 'pointer', fontWeight: 700 } }, 'Englische Fassung'),
          h('div', { style: { marginTop: '12px' } },
            M.feld({ key: 'englisch', label: 'Meldeseite auch auf Englisch anbieten', art: 'bool', hilfe: 'Gäste mit nicht-deutschem Browser sehen sie automatisch auf Englisch, oben rechts lässt sich die Sprache wechseln. Leere Felder = englischer Standardtext.' }, s),
            M.feld({ key: 'intro_en', label: 'Begrüßungstext', art: 'textarea', platzhalter: 'Did something happen to you here, or did you witness something? Let us know – anonymously.' }, s),
            M.feld({ key: 'team_hint_en', label: 'Hinweis zum Team', art: 'textarea', opt: 'leer = deutscher Text' }, s),
            h('div', { class: 'feld-reihe' },
              M.feld({ key: 'emergency_label_en', label: 'Notruf-Beschriftung', platzhalter: 'I need help NOW' }, s),
              M.feld({ key: 'emergency_hint_en', label: 'Erklärung darunter', platzhalter: 'Immediately alerts the awareness team.' }, s)),
            M.feld({ key: 'thanks_en', label: 'Danke-Text', platzhalter: 'Thank you. Your report has been received.' }, s),
            M.feld({ key: '_orte', label: 'Orte auf Englisch', art: 'textarea', opt: 'eine Zeile je Ort, gleiche Reihenfolge wie oben', hilfe: 'Leere Zeile = deutscher Name. Gespeichert wird immer der deutsche Ort.' },
              { _orte: (s.locations_en || []).join('\n') }, function (k, v) { s.locations_en = v.split('\n').map(function (x) { return x.trim(); }); })));
        rechts.appendChild(en);

        var teamBox = h('div', { class: 'karte' });
        rechts.appendChild(teamBox);
        await team(e, teamBox);

        rechts.appendChild(h('div', { class: 'karte' }, h('h3', null, 'Event beenden'),
          h('p', { class: 'hinweis' }, 'Archivieren nimmt die Seite offline. Meldungen bleiben bis zur Löschfrist (Team & Alarm → Aufbewahrung) erhalten.'),
          h('div', { class: 'zeile' },
            e.status !== 'archived' ? M.aktion('Archivieren', async function () {
              if (!await M.frage('Event archivieren?', 'Die Meldeseite ist danach nicht mehr erreichbar.', 'Archivieren')) return;
              await M.api('DELETE', '/events/' + e.id); M.zeige('events', { id: e.id });
            }) : null,
            M.aktion('Endgültig löschen …', async function () {
              if (!await M.frage('Event mit allen Meldungen löschen?', 'Das lässt sich nicht rückgängig machen. Alle Meldungen, Fotos und Notizen dieses Events werden gelöscht.', 'Endgültig löschen', true)) return;
              await M.api('DELETE', '/events/' + e.id + '?endgueltig=1'); zustand.id = null; M.zeige('events');
            }, 'gefahr'))));
      }

      async function team(e, box) {
        var mitglieder = (await M.api('GET', '/events/' + e.id + '/members')).members;
        var konten = (await M.api('GET', '/accounts')).accounts;
        M.leeren(box);
        box.appendChild(h('div', { class: 'karte-kopf' }, h('h3', null, 'Team im Dienst'), h('span', { class: 'hinweis' }, 'Diese Personen werden bei Notruf alarmiert'),
          h('div', { class: 'rechts' },
            M.aktion('Alarm testen', async function () {
              if (!await M.frage('Testalarm senden?', 'Alle, die gerade im Dienst sind, bekommen einen Testalarm (Push und – falls eingerichtet – SMS, zählt zum Tageslimit).', 'Senden')) return;
              var r = (await M.api('POST', '/events/' + e.id + '/alarm-test')).summary;
              M.dialog({ titel: 'Testalarm', inhalt: h('pre', { class: 'mono', style: { whiteSpace: 'pre-wrap' } }, JSON.stringify(r, null, 2)) });
            }, 'klein', 'glocke'),
            M.knopf('Person', async function () {
              var w = await M.formDialog('Person ins Team', [
                { key: 'name', label: 'Name', pflicht: true },
                { key: 'phone', label: 'Handynummer', art: 'tel', opt: 'für SMS-Alarm', platzhalter: '+49 170 1234567' },
                { key: 'account_id', label: 'Team-Zugang', art: 'select', opt: 'für Push-Alarm', optionen: [['', '– keiner –']].concat(konten.map(function (a) { return [String(a.id), a.display_name || a.username]; })) },
                { key: 'duty', label: 'Dienst', art: 'select', wert: 'on', optionen: [['on', 'immer im Dienst'], ['plan', 'nach Schichtplan'], ['off', 'nicht im Dienst']] },
              ], 'Hinzufügen');
              if (!w) return;
              await M.api('POST', '/events/' + e.id + '/members', { name: w.name, phone: w.phone, account_id: w.account_id ? Number(w.account_id) : null, duty: w.duty });
              team(e, box);
            }, 'klein', 'plus'))));
        if (!mitglieder.length) { box.appendChild(h('div', { class: 'hinweis-box warn' }, 'Noch niemand eingetragen. Ohne Team geht der Alarm an alle Zugänge mit diesem Event (wenn „Rückfall“ unter Team & Alarm an ist).')); return; }
        box.appendChild(h('table', { class: 'tabelle' }, h('thead', null, h('tr', null, h('th', null, 'Name'), h('th', null, 'SMS'), h('th', null, 'Push über Zugang'), h('th', null, 'Dienst'), h('th', null, ''))),
          h('tbody', null, mitglieder.map(function (m) {
            var dienst = h('select', { onchange: async function () {
              await M.api('PUT', '/members/' + m.id, { duty: dienst.value });
              if (dienst.value === 'plan') schichten(m, e, box); else team(e, box);
            } }, [['on', 'immer'], ['plan', 'Schichtplan'], ['off', 'nicht im Dienst']].map(function (o) { return h('option', { value: o[0] }, o[1]); }));
            dienst.value = m.duty;
            var konto = konten.find(function (a) { return a.id === m.account_id; });
            return h('tr', null,
              h('td', null, h('div', { class: 'zeile', style: { gap: '8px' } }, h('span', { class: 'status-punkt ' + (m.on_duty ? 'active' : 'archived'), title: m.on_duty ? 'gerade im Dienst' : 'gerade nicht im Dienst' }), h('b', null, m.name))),
              h('td', null, m.has_phone ? h('span', { class: 'mono' }, m.phone_hint) : h('span', { class: 'hinweis' }, '–')),
              h('td', null, konto ? (konto.display_name || konto.username) + (konto.push_geraete ? ' · ' + konto.push_geraete + ' Gerät(e)' : ' · kein Gerät') : h('span', { class: 'hinweis' }, '–')),
              h('td', null, dienst, m.duty === 'plan' ? h('div', null, M.knopf((m.shifts.length || 0) + ' Schichten', function () { schichten(m, e, box); }, 'leise klein')) : null),
              h('td', { class: 'zahl' }, h('div', { class: 'zeile', style: { justifyContent: 'flex-end', gap: '4px' } },
                M.knopf('', async function () {
                  var w = await M.formDialog(m.name + ' bearbeiten', [
                    { key: 'name', label: 'Name', wert: m.name, pflicht: true },
                    { key: 'phone', label: 'Neue Handynummer', art: 'tel', opt: m.has_phone ? 'leer = bleibt ' + m.phone_hint : 'optional', platzhalter: '+49 …' },
                    { key: 'phoneWeg', label: 'Nummer löschen', art: 'bool' },
                    { key: 'account_id', label: 'Team-Zugang', art: 'select', wert: m.account_id ? String(m.account_id) : '', optionen: [['', '– keiner –']].concat(konten.map(function (a) { return [String(a.id), a.display_name || a.username]; })) },
                  ]);
                  if (!w) return;
                  var body = { name: w.name, account_id: w.account_id ? Number(w.account_id) : null };
                  if (w.phoneWeg) body.phone = ''; else if (w.phone) body.phone = w.phone;
                  await M.api('PUT', '/members/' + m.id, body); team(e, box);
                }, 'leise klein', 'seiten'),
                M.knopf('', async function () { if (await M.frage(m.name + ' entfernen?', 'Die Person wird bei Alarmen dieses Events nicht mehr benachrichtigt.', 'Entfernen', true)) { await M.api('DELETE', '/members/' + m.id); team(e, box); } }, 'leise klein', 'weg'))));
          }))));
      }

      async function schichten(m, e, box) {
        var liste = (m.shifts || []).map(function (s) { return { from: toLocal(s.from), to: toLocal(s.to) }; });
        var obj = { liste: liste };
        var r = await M.dialog({ titel: 'Schichten von ' + m.name, inhalt: [h('p', { class: 'hinweis' }, 'Nur in diesen Zeiträumen wird ' + m.name + ' alarmiert.'),
          M.listenFeld({ key: 'liste', label: 'Schichten', neuText: 'Schicht hinzufügen', felder: [{ key: 'from', label: 'von', art: 'datetime' }, { key: 'to', label: 'bis', art: 'datetime' }] }, obj)],
          knoepfe: [{ text: 'Abbrechen', art: 'leise', wert: null }, { text: 'Speichern', art: 'primaer', wert: true }] });
        if (!r) return;
        await M.api('PUT', '/members/' + m.id, { shifts: obj.liste.filter(function (s) { return s.from && s.to; }).map(function (s) { return { from: new Date(s.from).toISOString(), to: new Date(s.to).toISOString() }; }) });
        team(e, box);
      }
      function toLocal(iso) { var d = new Date(iso); if (isNaN(d)) return ''; d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); }

      if (opts.neu) { liste(); neu(); return; }
      var gewaehlt = events.find(function (e) { return e.id === zustand.id; });
      if (gewaehlt && gewaehlt.status === 'archived') zustand.filter = 'archiv';
      liste();
      detail(gewaehlt || null);
    },
  };

  M.feldSegment = function (optionen, wert, onchange) {
    var seg = h('div', { class: 'segment' });
    optionen.forEach(function (o) {
      var b = h('button', { type: 'button', class: String(o[0]) === String(wert) ? 'aktiv' : '', onclick: function () {
        Array.prototype.forEach.call(seg.children, function (c) { c.classList.remove('aktiv'); }); b.classList.add('aktiv'); onchange(o[0]);
      } }, o[1]);
      seg.appendChild(b);
    });
    return seg;
  };
})();
