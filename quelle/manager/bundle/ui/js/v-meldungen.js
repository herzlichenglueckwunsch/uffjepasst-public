/* Meldungen: lesen, Status setzen, antworten, notieren, exportieren. */
(function () {
  'use strict';
  var M = window.M, h = M.h, S = M.S;
  var zustand = { id: null, filter: 'offen', event: '', suche: '' };
  var timer = null;

  M.views.meldungen = {
    verlassen: function () { clearInterval(timer); },
    render: async function (box, opts) {
      M.kopf('Meldungen', 'Inhalte sind verschlüsselt gespeichert und werden nach der Löschfrist automatisch entfernt', [
        M.online() ? M.aktion('CSV', function () { return M.k('api.herunterladen', S.projekt.id, '/export?format=csv' + (zustand.event ? '&event=' + zustand.event : ''), 'meldungen-' + new Date().toISOString().slice(0, 10) + '.csv', [{ name: 'CSV', extensions: ['csv'] }]).then(function (p) { if (p) M.toast('Gespeichert: ' + p); }); }, 'leise', 'download') : null,
        M.online() ? M.aktion('JSON', function () { return M.k('api.herunterladen', S.projekt.id, '/export?format=json' + (zustand.event ? '&event=' + zustand.event : ''), 'meldungen-' + new Date().toISOString().slice(0, 10) + '.json', [{ name: 'JSON', extensions: ['json'] }]).then(function (p) { if (p) M.toast('Gespeichert: ' + p); }); }, 'leise', 'download') : null,
      ]);
      if (!M.online()) { M.nichtVerbunden(box); return; }
      if (opts.id) { zustand.id = opts.id; zustand.filter = 'alle'; }
      box.className = 'voll';
      var events = (await M.api('GET', '/events')).events;
      var links = h('div', { class: 'links' }), rechts = h('div', { class: 'rechts' });
      box.appendChild(h('div', { class: 'werkbank breit-links' }, links, rechts));
      var listeBox = h('div');
      var evWahl = h('select', { onchange: function () { zustand.event = evWahl.value; laden(); } }, h('option', { value: '' }, 'Alle Events'), events.map(function (e) { return h('option', { value: e.id }, e.name + (e.status === 'archived' ? ' (Archiv)' : '')); }));
      evWahl.value = zustand.event;
      var suche = h('input', { type: 'search', placeholder: 'In Liste suchen (Ref, Ort, Text) …', value: zustand.suche, oninput: function () { zustand.suche = suche.value; zeichneListe(); } });
      links.appendChild(h('div', { style: { display: 'grid', gap: '8px', marginBottom: '12px' } },
        M.feldSegment([['offen', 'Offen'], ['notfall', 'Notrufe'], ['antwort', 'Mit Antwort'], ['alle', 'Alle']], zustand.filter, function (v) { zustand.filter = v; laden(); }),
        evWahl, suche));
      links.appendChild(listeBox);
      var daten = [];

      async function laden() {
        var q = '?limit=400' + (zustand.event ? '&event=' + zustand.event : '') + (zustand.filter === 'offen' ? '&offen=1' : '') + (zustand.filter === 'notfall' ? '&kind=emergency' : '');
        try { daten = (await M.api('GET', '/reports' + q)).reports; } catch (e) { M.fehler(e); return; }
        if (zustand.filter === 'antwort') daten = daten.filter(function (r) { return r.n_msgs > 0 || r.unread_reply; });
        zeichneListe();
      }
      function zeichneListe() {
        M.leeren(listeBox);
        var s = zustand.suche.toLowerCase();
        var sicht = s ? daten.filter(function (r) { return (r.ref + ' ' + (r.location || '') + ' ' + (r.snippet || '') + ' ' + r.event_name).toLowerCase().indexOf(s) >= 0; }) : daten;
        if (!sicht.length) { listeBox.appendChild(h('div', { class: 'leer' }, zustand.filter === 'offen' ? 'Keine offenen Meldungen.' : 'Keine Meldungen.')); return; }
        sicht.forEach(function (r) {
          listeBox.appendChild(h('div', { class: 'listeneintrag' + (r.kind === 'emergency' ? ' notfall' : '') + (r.id === zustand.id ? ' aktiv' : ''), onclick: function () { zustand.id = r.id; zeichneListe(); detail(r.id); } },
            h('div', { class: 'oben' }, h('span', { class: 'status-punkt ' + r.status, title: M.STATUS[r.status] }),
              h('span', { class: 'titel' }, r.kind === 'emergency' ? 'NOTRUF' : r.ref),
              r.kind === 'emergency' && !r.ack_at && r.status !== 'done' ? h('span', { class: 'badge rot' }, 'nicht übernommen') : null,
              !r.read ? h('span', { class: 'badge gruen' }, 'neu') : null,
              r.unread_reply ? h('span', { class: 'badge lila' }, 'Antwort') : null,
              h('span', { class: 'hinweis', style: { marginLeft: 'auto', whiteSpace: 'nowrap' } }, M.vorZeit(r.created_at))),
            h('div', { class: 'meta' }, h('span', null, r.event_name), r.location ? h('span', null, '· ' + r.location) : null, r.n_photos ? h('span', null, '· ' + r.n_photos + ' Foto(s)') : null, r.n_msgs ? h('span', null, '· ' + r.n_msgs + ' Nachr.') : null),
            r.snippet ? h('div', { class: 'snippet' }, r.snippet) : null));
        });
      }

      async function detail(id) {
        M.leeren(rechts);
        if (!id) { rechts.appendChild(h('div', { class: 'leer' }, 'Meldung links auswählen.')); return; }
        var r;
        try { r = (await M.api('GET', '/reports/' + id + '?gelesen=1')).report; } catch (e) { rechts.appendChild(h('div', { class: 'hinweis-box gefahr' }, e.message)); return; }
        var eintrag = daten.find(function (x) { return x.id === id; });
        if (eintrag) { eintrag.read = true; eintrag.unread_reply = false; zeichneListe(); }
        M.pruefeStatus();
        var statusWahl = M.feldSegment(Object.keys(M.STATUS).map(function (k) { return [k, M.STATUS[k]]; }), r.status, async function (v) {
          try { await M.api('PUT', '/reports/' + id, { status: v }); r.status = v; if (eintrag) { eintrag.status = v; zeichneListe(); } M.toast('Status: ' + M.STATUS[v]); M.pruefeStatus(); } catch (e) { M.fehler(e); }
        });
        rechts.appendChild(h('div', { class: 'karte-kopf' },
          h('h2', null, r.kind === 'emergency' ? 'Notruf ' + r.ref : 'Meldung ' + r.ref),
          r.kind === 'emergency' ? h('span', { class: 'badge rot' }, 'Notruf') : null,
          h('div', { class: 'rechts' }, statusWahl)));
        rechts.appendChild(h('dl', { class: 'fakten' },
          h('dt', null, 'Event'), h('dd', null, r.event_name),
          h('dt', null, 'Eingegangen'), h('dd', null, M.datum(r.created_at) + ' (' + M.vorZeit(r.created_at) + ')'),
          r.location ? [h('dt', null, 'Ort'), h('dd', null, r.location)] : null,
          r.when ? [h('dt', null, 'Wann'), h('dd', null, r.when)] : null,
          r.person ? [h('dt', null, 'Person'), h('dd', null, r.person)] : null,
          r.lang === 'en' ? [h('dt', null, 'Sprache'), h('dd', null, 'Englisch')] : null,
          h('dt', null, 'Rückfragen'), h('dd', null, r.has_reply_link ? 'möglich – die meldende Person hat einen Antwort-Link' : 'nicht möglich (kein Antwort-Link)')));
        if (r.kind === 'emergency' && r.status !== 'done') {
          if (!r.ack_at) rechts.appendChild(h('div', { class: 'hinweis-box gefahr', style: { marginBottom: '14px', display: 'flex', gap: '12px', alignItems: 'center' } },
            h('div', { style: { flex: 1 } }, h('b', null, 'Noch hat niemand übernommen. '), r.eskaliert_at ? 'Das ganze Team wurde ' + M.vorZeit(r.eskaliert_at) + ' erneut alarmiert.' : 'Ohne Übernahme wird automatisch das ganze Team erneut alarmiert.'),
            M.aktion('Ich kümmere mich', async function () { await M.api('POST', '/reports/' + id + '/quittieren', {}); M.toast('Übernommen – die meldende Person sieht das.'); detail(id); M.pruefeStatus(); }, 'primaer')));
          else rechts.appendChild(h('div', { class: 'hinweis-box ok', style: { marginBottom: '14px' } }, 'Übernommen von ' + (r.ack_by || '–') + ' · ' + M.vorZeit(r.ack_at)));
        }
        if (r.message) rechts.appendChild(h('div', { class: 'meldung-text' }, r.message));
        if (r.photos.length) {
          var fotos = h('div', { class: 'fotos', style: { marginTop: '14px' } });
          rechts.appendChild(fotos);
          r.photos.forEach(function (p) {
            var img = h('img', { alt: 'Foto', onclick: function () { var l = h('div', { class: 'lupe', onclick: function () { l.remove(); } }, h('img', { src: img.src })); document.body.appendChild(l); } });
            fotos.appendChild(img);
            M.k('api.binaer', S.projekt.id, '/photos/' + p.id).then(function (b) { img.src = 'data:' + b.mime + ';base64,' + b.base64; }).catch(function () { img.alt = 'nicht ladbar'; });
          });
        }

        // Verlauf mit der meldenden Person
        var verlauf = h('div', { class: 'karte', style: { marginTop: '16px' } }, h('h3', null, 'Verlauf mit der meldenden Person'));
        if (!r.messages.length) verlauf.appendChild(h('p', { class: 'hinweis' }, r.has_reply_link ? 'Noch keine Nachrichten. Deine Antwort sieht die Person, wenn sie ihren Antwort-Link öffnet.' : 'Kein Antwort-Link vorhanden.'));
        else verlauf.appendChild(h('div', { class: 'verlauf' }, r.messages.map(function (m) {
          return h('div', { class: 'nachricht ' + m.side }, h('div', { class: 'wer' }, m.author + ' · ' + M.datum(m.created_at)), m.body);
        })));
        if (r.has_reply_link) {
          var antwort = h('textarea', { placeholder: 'Antwort an die meldende Person … (nichts Persönliches über andere)' });
          verlauf.appendChild(h('div', { class: 'feld', style: { marginTop: '12px' } }, antwort));
          verlauf.appendChild(h('div', { class: 'zeile ende' }, M.aktion('Antwort senden', async function () {
            if (!antwort.value.trim()) return;
            await M.api('POST', '/reports/' + id + '/reply', { body: antwort.value }); M.toast('Antwort gespeichert – sichtbar über den Antwort-Link.'); detail(id);
          }, 'primaer')));
        }
        rechts.appendChild(verlauf);

        // Interne Notizen
        var notizen = h('div', { class: 'karte' }, h('h3', null, 'Interne Notizen'), h('p', { class: 'hinweis' }, 'Nur fürs Team sichtbar.'));
        r.notes.forEach(function (n) { notizen.appendChild(h('div', { class: 'notiz', style: { marginBottom: '8px' } }, h('div', { class: 'hinweis', style: { fontSize: '12px' } }, n.author + ' · ' + M.datum(n.created_at)), n.body)); });
        var notiz = h('textarea', { placeholder: 'Notiz …' });
        notizen.appendChild(h('div', { class: 'feld' }, notiz));
        notizen.appendChild(h('div', { class: 'zeile ende' }, M.aktion('Notiz speichern', async function () { if (!notiz.value.trim()) return; await M.api('POST', '/reports/' + id + '/notes', { body: notiz.value }); detail(id); })));
        rechts.appendChild(notizen);

        rechts.appendChild(h('div', { class: 'zeile', style: { marginTop: '16px' } }, M.aktion('Meldung löschen …', async function () {
          if (!await M.frage('Meldung löschen?', 'Text, Fotos, Verlauf und Notizen werden endgültig gelöscht.', 'Löschen', true)) return;
          await M.api('DELETE', '/reports/' + id); zustand.id = null; await laden(); detail(null);
        }, 'gefahr', 'weg')));
      }

      await laden();
      detail(zustand.id && daten.some(function (x) { return x.id === zustand.id; }) ? zustand.id : (opts.id || null));
      clearInterval(timer);
      timer = setInterval(function () { if (S.tab === 'meldungen' && !document.querySelector('textarea:focus')) laden(); }, 30000);
    },
  };
})();
