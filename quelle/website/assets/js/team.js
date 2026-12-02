'use strict';
/* Team-Bereich (/team/). Reines JavaScript ohne Build, alles DOM-basiert
   (kein innerHTML mit Fremddaten) – die strikte CSP bleibt intakt und
   Meldungstexte werden nie als HTML interpretiert. */

(function () {
  var app = document.getElementById('app');
  var S = { me: null, csrf: '', vapid: null, events: [], darfAnlegen: false, ev: null, reports: [], members: [], filter: 'offen', timer: null, offenId: null };
  var STATUS = { new: 'Neu', in_progress: 'In Arbeit', escalated: 'Eskaliert', done: 'Erledigt' };
  var DUTY = { on: 'im Dienst', off: 'frei', plan: 'nach Plan' };

  /* ------------------------------------------------------------ Helfer */
  function h(tag, o, kinder) {
    var n = document.createElement(tag); o = o || {};
    if (o.cls) n.className = o.cls;
    if (o.text != null) n.textContent = o.text;
    if (o.attr) Object.keys(o.attr).forEach(function (k) { if (o.attr[k] != null) n.setAttribute(k, o.attr[k]); });
    if (o.on) Object.keys(o.on).forEach(function (k) { n.addEventListener(k, o.on[k]); });
    (kinder || []).forEach(function (c) { if (c) n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return n;
  }
  function leer(n) { while (n.firstChild) n.removeChild(n.firstChild); return n; }
  function toast(t, schlecht) {
    var el = document.getElementById('toast');
    el.textContent = t; el.className = 'toast' + (schlecht ? ' schlecht' : ''); el.hidden = false;
    clearTimeout(el._t); el._t = setTimeout(function () { el.hidden = true; }, schlecht ? 5000 : 2600);
  }
  function zeit(iso) {
    if (!iso) return '';
    var d = new Date(iso), heute = new Date();
    var t = d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
    return d.toDateString() === heute.toDateString() ? 'heute ' + t : d.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' }) + ' ' + t;
  }
  function api(pfad, opt) {
    opt = opt || {};
    var init = { method: opt.method || 'GET', credentials: 'same-origin', cache: 'no-store', headers: {} };
    if (opt.body !== undefined) { init.headers['Content-Type'] = 'application/json'; init.body = JSON.stringify(opt.body); }
    if (init.method !== 'GET') init.headers['X-CSRF-Token'] = S.csrf;
    return fetch('/team/api' + pfad, init).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (d) {
        if (r.status === 401 && pfad !== '/login') { S.me = null; zeigeLogin(); throw new Error('Bitte neu anmelden.'); }
        if (!r.ok || d.ok === false) { var err = new Error(d.message || d.error || 'Fehler ' + r.status); err.daten = d; throw err; }
        return d;
      });
    });
  }
  function istAdmin() { return S.me && (S.me.role === 'owner' || S.me.role === 'admin'); }
  function navigiere(pfad) { history.pushState(null, '', pfad); route(); }

  /* ------------------------------------------------------------ Login */
  function zeigeLogin() {
    clearInterval(S.timer);
    leer(app);
    var fehler = h('p', { cls: 'fehler', attr: { role: 'alert' } }); fehler.hidden = true;
    var user = h('input', { attr: { type: 'text', id: 'u', autocomplete: 'username', autocapitalize: 'off', spellcheck: 'false', required: '' } });
    var pass = h('input', { attr: { type: 'password', id: 'p', autocomplete: 'current-password', required: '' } });
    var knopf = h('button', { cls: 'btn btn-primary btn-gross', text: 'Anmelden', attr: { type: 'submit' } });
    var code = h('input', { attr: { type: 'text', id: 'c', inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: '7', pattern: '[0-9 ]*' } });
    var codeFeld = h('div', { cls: 'feld' }, [h('label', { text: 'Code aus der Authenticator-App', attr: { for: 'c' } }), code]);
    codeFeld.hidden = true;
    var form = h('form', { cls: 'karte login-karte', on: { submit: function (e) {
      e.preventDefault(); fehler.hidden = true; knopf.disabled = true;
      var body = { username: user.value, password: pass.value };
      if (!codeFeld.hidden) body.code = code.value;
      api('/login', { method: 'POST', body: body })
        .then(function () { return start(); })
        .catch(function (err) {
          fehler.textContent = err.message; fehler.hidden = false;
          if (err.daten && err.daten.totp) { codeFeld.hidden = false; code.value = ''; code.focus(); }
          else pass.value = '';
        })
        .then(function () { knopf.disabled = false; });
    } } }, [
      h('h1', { text: app.getAttribute('data-site') || 'Team' }),
      h('p', { cls: 'hinweis-klein', text: 'Zugang für das Awareness-Team.' }),
      h('div', { cls: 'feld' }, [h('label', { text: 'Benutzername', attr: { for: 'u' } }), user]),
      h('div', { cls: 'feld' }, [h('label', { text: 'Passwort', attr: { for: 'p' } }), pass]),
      codeFeld, fehler, knopf,
    ]);
    app.appendChild(h('div', { cls: 'login-wrap' }, [form, einrichtungsHinweis()]));
    user.focus();
  }

  function einrichtungsHinweis() {
    return h('section', { cls: 'karte karte-leise' }, [
      h('h2', { text: 'Vor der ersten Schicht einrichten' }),
      h('ol', { cls: 'schritte-liste' }, [
        h('li', {}, [h('strong', { text: 'Als App installieren. ' }), 'iPhone: in Safari Teilen-Symbol → „Zum Home-Bildschirm“. Android: Chrome-Menü → „App installieren“.']),
        h('li', {}, [h('strong', { text: 'Vom Home-Bildschirm öffnen ' }), '– nicht im Browser-Tab.']),
        h('li', {}, [h('strong', { text: 'Anmelden, Push erlauben, Test-Push drücken. ' }), 'Unter „Mein Gerät“ siehst du, ob alles grün ist.']),
      ]),
      h('p', { cls: 'warnbox', text: 'iPhone: Push-Benachrichtigungen kommen nur in der installierten App an (ab iOS 16.4). Im Safari-Tab kommt nie etwas – ohne Fehlermeldung. SMS kommt unabhängig davon an.' }),
    ]);
  }

  /* ------------------------------------------------------------ Gerüst */
  function geruest(titel, zurueck) {
    leer(app);
    var kopf = h('header', { cls: 'team-kopf' }, [
      zurueck ? h('button', { cls: 'icon-btn', text: '←', attr: { type: 'button', title: 'Zurück', 'aria-label': 'Zurück' }, on: { click: function () { navigiere('/team/'); } } }) : h('span', { cls: 'team-marke', text: app.getAttribute('data-site') || 'Team' }),
      h('h1', { cls: 'team-titel', text: titel }),
      h('button', { cls: 'icon-btn', text: '⚙', attr: { type: 'button', title: 'Mein Gerät & Konto', 'aria-label': 'Mein Gerät und Konto' }, on: { click: zeigeGeraet } }),
    ]);
    var inhalt = h('main', { cls: 'team-inhalt', attr: { id: 'inhalt' } });
    app.appendChild(kopf); app.appendChild(inhalt);
    return inhalt;
  }

  /* ------------------------------------------------------------ Event-Liste */
  function zeigeEvents() {
    var c = geruest('Events', false);
    api('/events').then(function (d) {
      S.events = d.events; S.darfAnlegen = d.darf_anlegen;
      leer(c);
      if (S.me.must_change) c.appendChild(h('div', { cls: 'karte karte-hinweis' }, [h('p', { text: 'Bitte ändere zuerst dein Startpasswort (⚙ oben rechts).' })]));
      if (!d.events.length) c.appendChild(h('p', { cls: 'leer', text: S.darfAnlegen ? 'Noch kein Event. Leg unten eins an – oder im Manager.' : 'Dir ist noch kein Event zugeteilt.' }));
      var liste = h('div', { cls: 'event-liste' });
      d.events.forEach(function (e) {
        var z = e.zahlen || {};
        liste.appendChild(h('a', { cls: 'event-karte status-' + e.status + (z.notfaelle ? ' hat-notfall' : ''), attr: { href: '/team/e/' + e.slug }, on: { click: function (ev) { ev.preventDefault(); navigiere('/team/e/' + e.slug); } } }, [
          h('div', { cls: 'event-karte-kopf' }, [h('strong', { text: e.name }), h('span', { cls: 'pill ' + e.status, text: { active: 'läuft', paused: 'pausiert', archived: 'archiviert' }[e.status] })]),
          h('div', { cls: 'event-karte-zahlen' }, [
            z.notfaelle ? h('span', { cls: 'pill notfall', text: z.notfaelle + ' Notfall' }) : null,
            h('span', { text: (z.offen || 0) + ' offen' }),
            z.antworten ? h('span', { text: z.antworten + ' neue Antwort' + (z.antworten > 1 ? 'en' : '') }) : null,
            h('span', { text: e.im_dienst + '/' + e.team + ' im Dienst' }),
          ]),
          h('div', { cls: 'hinweis-klein', text: '/e/' + e.slug + (e.venue ? ' · ' + e.venue : '') }),
        ]));
      });
      c.appendChild(liste);
      if (S.darfAnlegen) c.appendChild(neuesEventFormular());
    }).catch(function (e) { toast(e.message, true); });
    clearInterval(S.timer);
    S.timer = setInterval(function () { if (!document.hidden && location.pathname === '/team/') zeigeEvents(); }, 30000);
  }

  function neuesEventFormular() {
    var name = h('input', { attr: { type: 'text', maxlength: '120', placeholder: 'z. B. Sommerfest 2026' } });
    var slug = h('input', { attr: { type: 'text', maxlength: '40', placeholder: 'sommerfest (wird sonst aus dem Namen gebildet)', autocapitalize: 'off' } });
    var details = h('details', { cls: 'karte' }, [
      h('summary', { text: 'Neues Event anlegen' }),
      h('div', { cls: 'feld' }, [h('label', { text: 'Name' }), name]),
      h('div', { cls: 'feld' }, [h('label', { text: 'Kürzel (= Event-Code und Adresse)' }), slug]),
      h('button', { cls: 'btn btn-primary', text: 'Anlegen', attr: { type: 'button' }, on: { click: function () {
        api('/events', { method: 'POST', body: { name: name.value, slug: slug.value } })
          .then(function (d) { toast('Event angelegt'); navigiere('/team/e/' + d.event.slug); })
          .catch(function (e) { toast(e.message, true); });
      } } }),
      h('p', { cls: 'hinweis-klein', text: 'Texte, Felder, Orte und den Flyer gestaltest du bequemer im Manager.' }),
    ]);
    return details;
  }

  /* ------------------------------------------------------------ Event */
  function zeigeEvent(slug) {
    var ev = (S.events || []).filter(function (e) { return e.slug === slug; })[0];
    var weiter = ev ? Promise.resolve(ev) : api('/events').then(function (d) { S.events = d.events; return d.events.filter(function (e) { return e.slug === slug; })[0]; });
    weiter.then(function (e) {
      if (!e) { geruest('Nicht gefunden', true).appendChild(h('p', { cls: 'leer', text: 'Dieses Event gibt es nicht oder du hast keinen Zugriff.' })); return; }
      S.ev = e;
      var c = geruest(e.name, true);
      var reiter = h('nav', { cls: 'reiter' });
      var flaeche = h('div', { cls: 'reiter-inhalt' });
      var tabs = [['meldungen', 'Meldungen'], ['team', 'Team'], ['qr', 'QR-Code']];
      if (istAdmin()) tabs.push(['einstellungen', 'Event']);
      tabs.forEach(function (t) {
        reiter.appendChild(h('button', { cls: 'reiter-knopf', text: t[1], attr: { type: 'button', 'data-t': t[0] }, on: { click: function () { wechsle(t[0]); } } }));
      });
      c.appendChild(reiter); c.appendChild(flaeche);
      function wechsle(t) {
        Array.prototype.forEach.call(reiter.children, function (b) { b.classList.toggle('aktiv', b.getAttribute('data-t') === t); });
        leer(flaeche);
        if (t === 'meldungen') zeigeMeldungen(flaeche);
        if (t === 'team') zeigeTeam(flaeche);
        if (t === 'qr') zeigeQr(flaeche);
        if (t === 'einstellungen') zeigeEventEinstellungen(flaeche);
      }
      wechsle('meldungen');
      var m = location.hash.match(/#m-(\d+)/);
      if (m) oeffneMeldung(parseInt(m[1], 10));
    }).catch(function (e) { toast(e.message, true); });
  }

  /* ---------- Meldungen ---------- */
  function zeigeMeldungen(c) {
    var filter = h('div', { cls: 'filter' });
    [['offen', 'Offen'], ['', 'Alle']].forEach(function (f) {
      filter.appendChild(h('button', { cls: 'chip' + (S.filter === f[0] ? ' aktiv' : ''), text: f[1], attr: { type: 'button' }, on: { click: function () { S.filter = f[0]; leer(c); zeigeMeldungen(c); } } }));
    });
    var liste = h('div', { cls: 'meldungsliste' });
    c.appendChild(filter); c.appendChild(liste);
    function laden() {
      return api('/events/' + S.ev.id + '/reports' + (S.filter === 'offen' ? '?offen=1' : '')).then(function (d) {
        S.reports = d.reports;
        leer(liste);
        if (!d.reports.length) liste.appendChild(h('p', { cls: 'leer', text: S.filter === 'offen' ? 'Nichts Offenes. 👍' : 'Noch keine Meldungen.' }));
        d.reports.forEach(function (r) {
          liste.appendChild(h('button', { cls: 'meldung s-' + r.status + (r.kind === 'emergency' ? ' notfall' : '') + (!r.read || r.unread_reply ? ' ungelesen' : ''), attr: { type: 'button' }, on: { click: function () { oeffneMeldung(r.id); } } }, [
            h('div', { cls: 'meldung-kopf' }, [
              h('span', { cls: 'pill ' + (r.kind === 'emergency' ? 'notfall' : r.status), text: r.kind === 'emergency' ? 'NOTFALL' : STATUS[r.status] }),
              r.unread_reply ? h('span', { cls: 'pill neu', text: 'Antwort' }) : null,
              h('span', { cls: 'ref', text: r.ref }), h('span', { cls: 'zeit', text: zeit(r.created_at) }),
            ]),
            h('div', { cls: 'meldung-text', text: r.snippet }),
            h('div', { cls: 'meldung-meta' }, [
              r.location ? h('span', { text: '📍 ' + r.location }) : null,
              r.n_photos ? h('span', { text: '📷 ' + r.n_photos }) : null,
              r.n_notes ? h('span', { text: '📝 ' + r.n_notes }) : null,
              r.has_reply_link ? h('span', { text: '💬 ' + (r.n_msgs || 0) }) : null,
            ]),
          ]));
        });
      }).catch(function (e) { toast(e.message, true); });
    }
    laden();
    clearInterval(S.timer);
    S.timer = setInterval(function () { if (!document.hidden && document.body.contains(liste) && !S.offenId) laden(); }, 15000);
  }

  function oeffneMeldung(id) {
    S.offenId = id;
    var hinter = h('div', { cls: 'hintergrund', on: { click: schliessen } });
    var panel = h('aside', { cls: 'detail', attr: { 'aria-label': 'Meldung' } });
    document.body.appendChild(hinter); document.body.appendChild(panel);
    document.body.classList.add('detail-offen');
    function schliessen() { S.offenId = null; hinter.remove(); panel.remove(); document.body.classList.remove('detail-offen'); if (location.hash) history.replaceState(null, '', location.pathname); }
    function zeichne(r) {
      leer(panel);
      panel.appendChild(h('div', { cls: 'detail-kopf' }, [
        h('div', {}, [h('span', { cls: 'ref', text: r.ref }), h('span', { cls: 'pill ' + (r.kind === 'emergency' ? 'notfall' : r.status), text: r.kind === 'emergency' ? 'NOTFALL' : STATUS[r.status] })]),
        h('button', { cls: 'icon-btn', text: '✕', attr: { type: 'button', 'aria-label': 'Schließen' }, on: { click: schliessen } }),
      ]));
      if (r.kind === 'emergency' && r.status !== 'done') {
        if (!r.ack_at) {
          panel.appendChild(h('button', { cls: 'btn btn-notfall-ack', text: 'Ich kümmere mich', attr: { type: 'button' }, on: { click: function () {
            api('/reports/' + r.id + '/quittieren', { method: 'POST', body: {} }).then(function (d) { toast('Übernommen – die meldende Person sieht das.'); zeichne(d.report); }).catch(function (e) { toast(e.message, true); });
          } } }));
          if (r.eskaliert_at) panel.appendChild(h('p', { cls: 'hinweis-klein warnung', text: 'Niemand hatte reagiert – das ganze Team wurde erneut alarmiert.' }));
        } else panel.appendChild(h('p', { cls: 'hinweis-klein', text: 'Übernommen von ' + (r.ack_by || 'jemandem') + ' · ' + zeit(r.ack_at) }));
      }
      var st = h('div', { cls: 'status-reihe' });
      ['new', 'in_progress', 'escalated', 'done'].forEach(function (s) {
        st.appendChild(h('button', { cls: r.status === s ? 'aktiv' : '', text: STATUS[s], attr: { type: 'button', 'data-s': s }, on: { click: function () {
          api('/reports/' + r.id, { method: 'PUT', body: { status: s } }).then(function (d) { toast(STATUS[s]); zeichne(d.report); }).catch(function (e) { toast(e.message, true); });
        } } }));
      });
      panel.appendChild(st);
      var kv = h('dl', { cls: 'kv' });
      function zeile(k, v) { if (v) { kv.appendChild(h('dt', { text: k })); kv.appendChild(h('dd', { text: v })); } }
      zeile('Eingegangen', new Date(r.created_at).toLocaleString('de-DE'));
      zeile('Ort', r.location); zeile('Wann', r.when);
      panel.appendChild(kv);
      panel.appendChild(block('Meldung', [h('div', { cls: 'textblock', text: r.message || '–' })]));
      if (r.person) panel.appendChild(block('Personenbeschreibung', [h('div', { cls: 'textblock', text: r.person })]));
      if (r.photos.length) {
        var fotos = h('div', { cls: 'fotos' });
        r.photos.forEach(function (p) {
          var img = h('img', { attr: { src: '/team/api/photos/' + p.id, alt: 'Foto zur Meldung', loading: 'lazy' }, on: { click: function () { img.classList.toggle('gross'); } } });
          fotos.appendChild(img);
        });
        panel.appendChild(block('Fotos (ohne Standortdaten)', [fotos]));
      }
      // Faden mit der meldenden Person
      var faden = [];
      if (r.has_reply_link) {
        r.messages.forEach(function (m) {
          faden.push(h('div', { cls: 'nachricht ' + m.side }, [h('div', { cls: 'wer', text: m.author + ' · ' + zeit(m.created_at) }), h('div', { cls: 'text', text: m.body })]));
        });
        if (!r.messages.length) faden.push(h('p', { cls: 'hinweis-klein', text: 'Noch keine Nachrichten. Die meldende Person sieht deine Antwort über ihren privaten Link.' }));
        var antwort = h('textarea', { attr: { rows: '3', maxlength: '6000', placeholder: 'Antwort an die meldende Person' } });
        faden.push(antwort, h('button', { cls: 'btn btn-primary', text: 'Antwort senden', attr: { type: 'button' }, on: { click: function () {
          if (!antwort.value.trim()) return;
          api('/reports/' + r.id + '/reply', { method: 'POST', body: { body: antwort.value } }).then(function (d) { toast('Gesendet'); zeichne(d.report); }).catch(function (e) { toast(e.message, true); });
        } } }));
        if (r.unread_reply) api('/reports/' + r.id + '/seen', { method: 'POST' }).catch(function () {});
      } else faden.push(h('p', { cls: 'hinweis-klein', text: 'Ohne Rückfrage-Link – diese Meldung ist einseitig.' }));
      panel.appendChild(block('Nachrichten mit der meldenden Person', faden));
      // Notizen
      var notizen = r.notes.map(function (n) { return h('div', { cls: 'nachricht' }, [h('div', { cls: 'wer', text: n.author + ' · ' + zeit(n.created_at) }), h('div', { cls: 'text', text: n.body })]); });
      var notiz = h('textarea', { attr: { rows: '2', maxlength: '6000', placeholder: 'Interne Notiz – nur fürs Team' } });
      notizen.push(notiz, h('button', { cls: 'btn', text: 'Notiz speichern', attr: { type: 'button' }, on: { click: function () {
        if (!notiz.value.trim()) return;
        api('/reports/' + r.id + '/notes', { method: 'POST', body: { body: notiz.value } }).then(function (d) { zeichne(d.report); }).catch(function (e) { toast(e.message, true); });
      } } }));
      panel.appendChild(block('Interne Notizen', notizen));
      if (istAdmin()) panel.appendChild(h('button', { cls: 'btn-klein gefahr', text: 'Meldung endgültig löschen', attr: { type: 'button' }, on: { click: function () {
        if (!confirm('Meldung ' + r.ref + ' unwiderruflich löschen?')) return;
        api('/reports/' + r.id, { method: 'DELETE' }).then(function () { toast('Gelöscht'); schliessen(); route(); }).catch(function (e) { toast(e.message, true); });
      } } }));
    }
    api('/reports/' + id).then(function (d) { zeichne(d.report); }).catch(function (e) { toast(e.message, true); schliessen(); });
  }
  function block(titel, kinder) { return h('section', { cls: 'block' }, [h('h3', { text: titel })].concat(kinder)); }

  /* ---------- Team ---------- */
  function zeigeTeam(c) {
    api('/events/' + S.ev.id + '/members').then(function (d) {
      S.members = d.members;
      leer(c);
      c.appendChild(h('p', { cls: 'hinweis-klein', text: 'Im Notfall gehen SMS und Push an alle, die „im Dienst“ sind. „Nach Plan“ = nur während eingetragener Schichten.' }));
      var liste = h('div', { cls: 'personen' });
      d.members.forEach(function (m) {
        var wahl = h('div', { cls: 'segment' });
        ['on', 'plan', 'off'].forEach(function (x) {
          wahl.appendChild(h('button', { cls: m.duty === x ? 'aktiv' : '', text: DUTY[x], attr: { type: 'button' }, on: { click: function () {
            api('/members/' + m.id, { method: 'PUT', body: { duty: x } }).then(function () { zeigeTeam(c); }).catch(function (e) { toast(e.message, true); });
          } } }));
        });
        liste.appendChild(h('div', { cls: 'person' + (m.on_duty ? ' im-dienst' : '') }, [
          h('div', { cls: 'person-name' }, [h('strong', { text: m.name }), h('span', { cls: 'hinweis-klein', text: (m.has_phone ? ' ' + m.phone_hint : ' keine Nummer') + (m.account_id ? ' · Push' : '') })]),
          h('span', { cls: 'pill ' + (m.on_duty ? 'an' : 'aus'), text: m.on_duty ? 'im Dienst' : 'frei' }),
          wahl,
        ]));
      });
      if (!d.members.length) liste.appendChild(h('p', { cls: 'leer', text: 'Noch niemand eingetragen.' }));
      c.appendChild(liste);
      if (istAdmin()) {
        var name = h('input', { attr: { type: 'text', maxlength: '80', placeholder: 'Name' } });
        var tel = h('input', { attr: { type: 'tel', maxlength: '40', placeholder: '+49 170 …' } });
        c.appendChild(h('details', { cls: 'karte' }, [
          h('summary', { text: 'Person hinzufügen' }),
          h('div', { cls: 'feld' }, [h('label', { text: 'Name' }), name]),
          h('div', { cls: 'feld' }, [h('label', { text: 'Telefonnummer für SMS' }), tel, h('p', { cls: 'hinweis-klein', text: 'Wird verschlüsselt gespeichert, sichtbar nur als „…1234“.' })]),
          h('button', { cls: 'btn btn-primary', text: 'Hinzufügen', attr: { type: 'button' }, on: { click: function () {
            api('/events/' + S.ev.id + '/members', { method: 'POST', body: { name: name.value, phone: tel.value } }).then(function () { toast('Hinzugefügt'); zeigeTeam(c); }).catch(function (e) { toast(e.message, true); });
          } } }),
        ]));
        c.appendChild(h('section', { cls: 'karte karte-gefahr' }, [
          h('h3', { text: 'Alarm testen' }),
          h('p', { cls: 'hinweis-klein', text: 'Schickt einen als TEST markierten Alarm (SMS + Push) an alle, die gerade im Dienst sind. SMS kosten echtes Geld.' }),
          h('button', { cls: 'btn-notfall', text: 'Test-Alarm auslösen', attr: { type: 'button' }, on: { click: function (e) {
            if (!confirm('Test-Alarm an alle, die JETZT im Dienst sind?')) return;
            e.target.disabled = true;
            api('/events/' + S.ev.id + '/alarm-test', { method: 'POST' }).then(function (d) {
              var s = d.summary;
              toast('SMS ' + s.sms.sent + ' · Push ' + s.push.sent + (s.fallback ? ' (an alle – niemand im Dienst)' : ''));
            }).catch(function (err) { toast(err.message, true); }).then(function () { e.target.disabled = false; });
          } } }),
        ]));
      }
    }).catch(function (e) { toast(e.message, true); });
  }

  /* ---------- Zwei-Faktor-Anmeldung ---------- */
  function qrCanvas(text, groesse) {
    var q = qrcode(0, 'M'); q.addData(text); q.make();
    var n = q.getModuleCount(), rand = 4, zelle = groesse / (n + 2 * rand);
    var canvas = h('canvas', { cls: 'qr-bild', attr: { width: groesse, height: groesse, 'aria-label': 'QR-Code' } });
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, groesse, groesse); ctx.fillStyle = '#000';
    for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) if (q.isDark(y, x)) ctx.fillRect(Math.round((x + rand) * zelle), Math.round((y + rand) * zelle), Math.ceil(zelle), Math.ceil(zelle));
    return canvas;
  }
  function zweiFaktor() {
    var box = h('section', { cls: 'karte' });
    function zeichne() {
      leer(box);
      box.appendChild(h('h2', { text: 'Zwei-Faktor-Anmeldung' }));
      if (S.me.totp) {
        var pw = h('input', { attr: { type: 'password', autocomplete: 'current-password' } });
        var cd = h('input', { attr: { type: 'text', inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: '7' } });
        box.appendChild(h('p', { text: 'Ist eingeschaltet. Beim Anmelden fragt die Seite zusätzlich nach dem Code aus deiner App.' }));
        box.appendChild(h('details', {}, [h('summary', { text: 'Ausschalten …' }),
          h('div', { cls: 'feld' }, [h('label', { text: 'Passwort' }), pw]),
          h('div', { cls: 'feld' }, [h('label', { text: 'Aktueller Code' }), cd]),
          h('button', { cls: 'btn', text: 'Zwei-Faktor ausschalten', attr: { type: 'button' }, on: { click: function () {
            api('/2fa/aus', { method: 'POST', body: { password: pw.value, code: cd.value } }).then(function () { S.me.totp = false; toast('Ausgeschaltet'); zeichne(); }).catch(function (e) { toast(e.message, true); });
          } } })]));
        return;
      }
      box.appendChild(h('p', { cls: 'hinweis-klein', text: 'Schützt deinen Zugang, falls jemand dein Passwort erfährt. Du brauchst eine Authenticator-App (z. B. Aegis, 2FAS, Google Authenticator). Handy verloren? Der Manager kann es zurücksetzen.' }));
      box.appendChild(h('button', { cls: 'btn btn-primary', text: 'Einrichten', attr: { type: 'button' }, on: { click: function () {
        api('/2fa/neu', { method: 'POST', body: {} }).then(function (d) {
          leer(box);
          var cd = h('input', { attr: { type: 'text', inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: '7' } });
          box.appendChild(h('h2', { text: 'Zwei-Faktor einrichten' }));
          box.appendChild(h('p', { text: '1. QR-Code mit der Authenticator-App scannen (oder den Schlüssel abtippen).' }));
          box.appendChild(qrCanvas(d.uri, 512));
          box.appendChild(h('p', { cls: 'qr-url', text: d.geheim.replace(/(.{4})/g, '$1 ').trim() }));
          box.appendChild(h('div', { cls: 'feld' }, [h('label', { text: '2. Den 6-stelligen Code aus der App eingeben' }), cd]));
          box.appendChild(h('div', { cls: 'reihe' }, [
            h('button', { cls: 'btn btn-primary', text: 'Einschalten', attr: { type: 'button' }, on: { click: function () {
              api('/2fa/an', { method: 'POST', body: { geheim: d.geheim, code: cd.value } }).then(function () { S.me.totp = true; toast('Zwei-Faktor ist an'); zeichne(); }).catch(function (e) { toast(e.message, true); });
            } } }),
            h('button', { cls: 'btn', text: 'Abbrechen', attr: { type: 'button' }, on: { click: zeichne } }),
          ]));
          cd.focus();
        }).catch(function (e) { toast(e.message, true); });
      } } }));
    }
    zeichne();
    return box;
  }

  /* ---------- QR ---------- */
  function zeigeQr(c) {
    var url = S.ev.url + '?q=1';
    var q = qrcode(0, 'M'); q.addData(url); q.make();
    var n = q.getModuleCount(), rand = 4, groesse = 1024, zelle = groesse / (n + 2 * rand);
    var canvas = h('canvas', { cls: 'qr-bild', attr: { width: groesse, height: groesse, 'aria-label': 'QR-Code' } });
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, groesse, groesse); ctx.fillStyle = '#000';
    for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) if (q.isDark(y, x)) ctx.fillRect(Math.round((x + rand) * zelle), Math.round((y + rand) * zelle), Math.ceil(zelle), Math.ceil(zelle));
    c.appendChild(h('div', { cls: 'karte qr-karte' }, [
      canvas,
      h('p', { cls: 'qr-url', text: S.ev.url }),
      h('p', { cls: 'hinweis-klein', text: 'Event-Code: ' + S.ev.slug + ' – den kann man auch auf der Startseite eintippen.' }),
      h('div', { cls: 'reihe' }, [
        h('button', { cls: 'btn btn-primary', text: 'Als PNG laden', attr: { type: 'button' }, on: { click: function () {
          var a = document.createElement('a'); a.href = canvas.toDataURL('image/png'); a.download = 'qr-' + S.ev.slug + '.png'; a.click();
        } } }),
        h('button', { cls: 'btn', text: 'Einfachen Aushang drucken', attr: { type: 'button' }, on: { click: function () { druckeAushang(canvas.toDataURL('image/png')); } } }),
      ]),
      h('p', { cls: 'hinweis-klein', text: 'Gestaltete Flyer mit Vorlagen, Schriften und Logo machst du im Manager (Reiter „Flyer & QR“).' }),
    ]));
  }
  function druckeAushang(png) {
    var f = h('div', { cls: 'druck-aushang' }, [
      h('p', { cls: 'druck-klein', text: app.getAttribute('data-site') || '' }),
      h('h1', { text: 'Ist dir hier jemand zu nahe gekommen?' }),
      h('p', { cls: 'druck-text', text: 'Melde es anonym – oder hol sofort Hilfe. Scanne den Code:' }),
      h('img', { attr: { src: png, alt: '' } }),
      h('p', { cls: 'druck-code', text: S.ev.url.replace(/^https?:\/\//, '') }),
      h('p', { cls: 'druck-klein', text: S.ev.name }),
    ]);
    document.body.appendChild(f);
    document.body.classList.add('druckmodus');
    setTimeout(function () { window.print(); document.body.classList.remove('druckmodus'); f.remove(); }, 200);
  }

  /* ---------- Event-Einstellungen (Admin) ---------- */
  function zeigeEventEinstellungen(c) {
    var e = S.ev, s = e.settings;
    var name = h('input', { attr: { type: 'text', value: e.name, maxlength: '120' } });
    var venue = h('input', { attr: { type: 'text', value: e.venue || '', maxlength: '160', placeholder: 'Ort / Location' } });
    var status = h('select', {}, [['active', 'läuft – nimmt Meldungen an'], ['paused', 'pausiert – Formular gesperrt'], ['archived', 'archiviert – Seite offline']].map(function (o) {
      var op = h('option', { text: o[1], attr: { value: o[0] } }); if (o[0] === e.status) op.selected = true; return op;
    }));
    var notfall = h('input', { attr: { type: 'checkbox' } }); notfall.checked = !!s.emergency;
    var intro = h('textarea', { attr: { rows: '3', maxlength: '800' } }); intro.value = s.intro;
    var hinweis = h('textarea', { attr: { rows: '2', maxlength: '800', placeholder: 'z. B. Unser Team trägt lila Armbänder.' } }); hinweis.value = s.team_hint || '';
    c.appendChild(h('div', { cls: 'karte' }, [
      h('div', { cls: 'feld' }, [h('label', { text: 'Name' }), name]),
      h('div', { cls: 'feld' }, [h('label', { text: 'Ort' }), venue]),
      h('div', { cls: 'feld' }, [h('label', { text: 'Status' }), status]),
      h('label', { cls: 'check' }, [notfall, ' Notfall-Knopf anzeigen (nur, wenn jemand im Dienst ist!)']),
      h('div', { cls: 'feld' }, [h('label', { text: 'Einleitung auf der Meldeseite' }), intro]),
      h('div', { cls: 'feld' }, [h('label', { text: 'Hinweis, woran man das Team erkennt' }), hinweis]),
      h('button', { cls: 'btn btn-primary', text: 'Speichern', attr: { type: 'button' }, on: { click: function () {
        api('/events/' + e.id, { method: 'PUT', body: { name: name.value, venue: venue.value, status: status.value, settings: { emergency: notfall.checked, intro: intro.value, team_hint: hinweis.value } } })
          .then(function (d) { S.ev = d.event; toast('Gespeichert'); }).catch(function (err) { toast(err.message, true); });
      } } }),
      h('p', { cls: 'hinweis-klein', text: 'Weitere Felder, Orte-Liste und Texte stellst du im Manager ein.' }),
    ]));
  }

  /* ------------------------------------------------------------ Mein Gerät */
  function swBereit(ms) {
    if (!('serviceWorker' in navigator)) return Promise.resolve(null);
    // .ready löst nie auf, wenn sich kein Service Worker starten lässt – darum harte Frist
    return Promise.race([navigator.serviceWorker.ready, new Promise(function (r) { setTimeout(function () { r(null); }, ms || 4000); })]);
  }
  function b64ToU8(s) {
    var p = '='.repeat((4 - s.length % 4) % 4), b = atob((s + p).replace(/-/g, '+').replace(/_/g, '/')), o = new Uint8Array(b.length);
    for (var i = 0; i < b.length; i++) o[i] = b.charCodeAt(i);
    return o;
  }
  function istApp() { return window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true; }
  function istIos() { return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); }

  function zeigeGeraet() {
    var c = geruest('Mein Gerät & Konto', true);
    var check = h('div', { cls: 'checkliste' });
    var pushStatus = h('p', { cls: 'hinweis-klein' });
    c.appendChild(h('section', { cls: 'karte' }, [
      h('h2', { text: 'Benachrichtigungen' }), pushStatus,
      h('div', { cls: 'reihe' }, [
        h('button', { cls: 'btn btn-primary', text: 'Push aktivieren', attr: { type: 'button' }, on: { click: pushAn } }),
        h('button', { cls: 'btn', text: 'Test-Push', attr: { type: 'button' }, on: { click: function () {
          api('/push/test', { method: 'POST' }).then(function (d) { toast(d.sent ? 'Test-Push raus' : 'Kein Gerät registriert', !d.sent); }).catch(function (e) { toast(e.message, true); });
        } } }),
      ]),
    ]));
    c.appendChild(h('section', { cls: 'karte' }, [h('h2', { text: 'Selbstcheck: ist dieses Gerät einsatzbereit?' }), check,
      h('button', { cls: 'btn', text: 'Erneut prüfen', attr: { type: 'button' }, on: { click: selbstcheck } })]));
    var alt = h('input', { attr: { type: 'password', autocomplete: 'current-password' } });
    var neu = h('input', { attr: { type: 'password', autocomplete: 'new-password' } });
    c.appendChild(h('section', { cls: 'karte' }, [
      h('h2', { text: 'Konto: ' + (S.me.name || S.me.username) }),
      h('div', { cls: 'feld' }, [h('label', { text: 'Aktuelles Passwort' }), alt]),
      h('div', { cls: 'feld' }, [h('label', { text: 'Neues Passwort (mind. 10 Zeichen)' }), neu]),
      h('div', { cls: 'reihe' }, [
        h('button', { cls: 'btn', text: 'Passwort ändern', attr: { type: 'button' }, on: { click: function () {
          api('/password', { method: 'POST', body: { current: alt.value, next: neu.value } }).then(function () { alert('Passwort geändert. Bitte neu anmelden.'); zeigeLogin(); }).catch(function (e) { toast(e.message, true); });
        } } }),
        h('button', { cls: 'btn', text: 'Abmelden', attr: { type: 'button' }, on: { click: function () { api('/logout', { method: 'POST' }).catch(function () {}).then(zeigeLogin); } } }),
      ]),
    ]));
    c.appendChild(zweiFaktor());
    c.appendChild(einrichtungsHinweis());

    function pushStatusZeigen() {
      if (!S.vapid) { pushStatus.textContent = 'Push ist auf dem Server nicht eingerichtet. SMS funktioniert trotzdem.'; return Promise.resolve(); }
      if (!('serviceWorker' in navigator) || !('PushManager' in window)) { pushStatus.textContent = istIos() && !istApp() ? 'Auf dem iPhone geht Push nur in der installierten App.' : 'Dieser Browser kann kein Push.'; return Promise.resolve(); }
      return swBereit(4000).then(function (reg) {
        if (!reg) { pushStatus.textContent = 'Der Service Worker startet hier nicht – auf diesem Gerät kein Push. Verlass dich auf SMS.'; return; }
        return reg.pushManager.getSubscription().then(function (sub) {
          pushStatus.textContent = sub && Notification.permission === 'granted' ? 'Push ist auf diesem Gerät aktiv.' : (Notification.permission === 'denied' ? 'Benachrichtigungen sind blockiert – in den Systemeinstellungen erlauben.' : 'Push ist hier noch nicht aktiv.');
        });
      });
    }
    function pushAn() {
      if (!S.vapid) { toast('Push ist auf dem Server nicht eingerichtet', true); return; }
      Notification.requestPermission().then(function (p) {
        if (p !== 'granted') throw new Error('Erlaubnis nicht erteilt');
        return swBereit(6000);
      }).then(function (reg) {
        if (!reg) throw new Error('Service Worker startet auf diesem Gerät nicht');
        return reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToU8(S.vapid) });
      }).then(function (sub) { return api('/push/subscribe', { method: 'POST', body: { subscription: sub.toJSON() } }); })
        .then(function () { toast('Push aktiviert'); pushStatusZeigen(); selbstcheck(); })
        .catch(function (e) { toast('Push: ' + e.message, true); });
    }
    function selbstcheck() {
      leer(check);
      var punkte = [];
      function p(urteil, titel, text) { punkte.push([urteil, titel, text]); }
      p(istApp() ? 'ok' : (istIos() ? 'schlecht' : 'warn'), istApp() ? 'Als App gestartet' : 'Läuft im Browser-Tab',
        istApp() ? '' : (istIos() ? 'Auf dem iPhone kommt Push NUR in der installierten App an. Teilen → „Zum Home-Bildschirm“, dann von dort öffnen.' : 'Push geht meist trotzdem; installiert ist es zuverlässiger.'));
      var schritt = ('serviceWorker' in navigator ? navigator.serviceWorker.getRegistration('/team/') : Promise.resolve(null)).then(function (reg) {
        p(reg && reg.active ? 'ok' : 'schlecht', reg && reg.active ? 'Service Worker aktiv' : 'Kein Service Worker', reg && reg.active ? '' : 'Seite neu laden. Bleibt es so, gibt es hier kein Push.');
        p(S.vapid ? 'ok' : 'schlecht', 'Push auf dem Server ' + (S.vapid ? 'eingerichtet' : 'NICHT eingerichtet'), '');
        p(S.sms ? 'ok' : 'warn', 'SMS ' + (S.sms ? 'eingerichtet' : 'nicht eingerichtet'), S.sms ? '' : 'Fällt Push aus, gibt es keinen zweiten Kanal.');
        var erl = typeof Notification === 'undefined' ? 'fehlt' : Notification.permission;
        p(erl === 'granted' ? 'ok' : (erl === 'denied' ? 'schlecht' : 'warn'), { granted: 'Benachrichtigungen erlaubt', denied: 'Benachrichtigungen blockiert', fehlt: 'Keine Benachrichtigungen möglich' }[erl] || 'Benachrichtigungen noch nicht erlaubt', erl === 'default' ? 'Oben „Push aktivieren“ drücken.' : '');
        return reg ? reg.pushManager.getSubscription() : null;
      }).then(function (sub) {
        p(sub ? 'ok' : 'schlecht', sub ? 'Push-Abo vorhanden' : 'Kein Push-Abo auf diesem Gerät', sub ? '' : '„Push aktivieren“ drücken, dann „Test-Push“.');
      }).catch(function () {});
      schritt.then(function () {
        var MARK = { ok: '✓', warn: '!', schlecht: '✗' };
        punkte.forEach(function (x) {
          check.appendChild(h('div', { cls: 'check-zeile ' + x[0] }, [h('span', { cls: 'mark', text: MARK[x[0]] }), h('span', {}, [h('b', { text: x[1] }), x[2] ? h('span', { text: x[2] }) : null])]));
        });
        var schlecht = punkte.filter(function (x) { return x[0] === 'schlecht'; }).length;
        check.appendChild(h('p', { cls: 'hinweis-klein', text: schlecht ? schlecht + ' Problem(e): im Notfall kommt hier möglicherweise nichts an.' : 'Alles in Ordnung.' }));
      });
    }
    pushStatusZeigen(); selbstcheck();
  }

  /* ------------------------------------------------------------ Start */
  function route() {
    if (!S.me) return zeigeLogin();
    var m = location.pathname.match(/^\/team\/e\/([a-z0-9-]+)/);
    if (m) zeigeEvent(m[1]); else zeigeEvents();
  }
  function start() {
    return api('/me').then(function (d) {
      S.me = d.account; S.csrf = d.csrf; S.vapid = d.vapid; S.sms = d.sms;
      route();
      // Abo still nachtragen, falls die Erlaubnis schon da ist
      if (S.vapid && window.Notification && Notification.permission === 'granted') {
        swBereit(6000).then(function (reg) { return reg && reg.pushManager.getSubscription(); }).then(function (sub) {
          if (sub) return api('/push/subscribe', { method: 'POST', body: { subscription: sub.toJSON() } });
        }).catch(function () {});
      }
    }).catch(function () { zeigeLogin(); });
  }
  window.addEventListener('popstate', route);
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/team/sw.js', { scope: '/team/' }).catch(function () {});
    navigator.serviceWorker.addEventListener('message', function (e) {
      if (e.data && e.data.url) { history.pushState(null, '', e.data.url); route(); }
    });
  }
  start();
})();
