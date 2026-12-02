/* Team & Alarm: Zugänge für den Web-Admin (/team), SMS-Anbieter mit Tageslimit,
   Push, E-Mail-Benachrichtigung, Löschfrist, Statistik an/aus. Wirkt sofort. */
(function () {
  'use strict';
  var M = window.M, h = M.h, S = M.S;
  var Z = { bereich: 'zugaenge' };
  var ROLLEN = [['crew', 'Team – sieht nur seine Events'], ['admin', 'Leitung – alle Events, darf einstellen'], ['owner', 'Inhaber – alles']];

  var SMS_VORLAGEN = {
    seven: { name: 'seven.io (Deutschland)', url: 'https://gateway.seven.io/api/sms', method: 'POST', content_type: 'json', headers: 'X-Api-Key: {secret}', body: '{"to":"{to}","text":"{text}","from":"Awareness"}',
      hilfe: 'Konto bei seven.io anlegen, Guthaben aufladen (ab 10 €, kein Abo), unter „Entwickler → API-Schlüssel“ einen Schlüssel erzeugen und unten als Geheimnis eintragen. Ca. 7,5 Cent pro SMS.' },
    smsgate: { name: 'SMS Gateway for Android (eigenes Handy)', url: 'https://api.sms-gate.app/3rdparty/v1/message', method: 'POST', content_type: 'json', headers: 'Authorization: Basic {secret}', body: '{"textMessage":{"text":"{text}"},"phoneNumbers":["{to}"]}',
      hilfe: 'Kostenlose Open-Source-App (sms-gate.app) auf einem Android-Handy mit SIM-Karte installieren, „Cloud-Server“ einschalten. Als Geheimnis „Benutzer:Passwort“ aus der App eintragen – der Manager wandelt es beim Speichern um. Kosten: dein Handytarif (SMS-Flat = 0 €).' },
    eigen: { name: 'Anderer Anbieter', url: '', method: 'POST', content_type: 'json', headers: '', body: '', hilfe: 'Platzhalter: {to} = Nummer (+49…), {text} = Nachricht, {secret} = Geheimnis.' },
  };

  M.views.team = {
    render: async function (box) {
      M.kopf('Team & Alarm', 'Änderungen hier gelten sofort auf der Website');
      if (!M.online()) { M.nichtVerbunden(box); return; }
      var inhalt = h('div');
      box.appendChild(h('div', { style: { marginBottom: '16px' } }, M.feldSegment([['zugaenge', 'Zugänge'], ['sms', 'SMS'], ['alarm', 'Alarm & Push'], ['daten', 'Daten & Löschfristen']], Z.bereich, function (v) { Z.bereich = v; zeichne(); })));
      box.appendChild(inhalt);
      var einst = (await M.api('GET', '/settings')).settings;
      async function setze(key, wert) { var r = await M.api('PUT', '/settings/' + key, { value: wert }); einst[key] = r.value; M.toast('Gespeichert – gilt sofort.'); return r.value; }

      async function zeichne() {
        M.leeren(inhalt);
        try {
          if (Z.bereich === 'zugaenge') await zugaenge();
          if (Z.bereich === 'sms') sms();
          if (Z.bereich === 'alarm') alarm();
          if (Z.bereich === 'daten') daten();
        } catch (e) { M.fehler(e); }
      }

      /* -------- Zugänge */
      async function zugaenge() {
        var konten = (await M.api('GET', '/accounts')).accounts;
        var events = (await M.api('GET', '/events')).events;
        if (Z.bereich !== 'zugaenge') return;   // inzwischen anderer Reiter gewählt
        var evName = function (id) { var e = events.find(function (x) { return x.id === id; }); return e ? e.name : '#' + id; };
        inhalt.appendChild(h('div', { class: 'hinweis-box', style: { marginBottom: '16px' } }, 'Mit diesen Zugängen meldet sich das Team im Browser an: ', h('b', null, M.basis().replace(/^https?:\/\//, '') + '/team'), '. Dort lassen sich Meldungen bearbeiten, Dienst an/aus schalten und Push-Alarme aufs Handy holen (als App zum Startbildschirm hinzufügen). Leitung und Inhaber können dort auch Events anlegen – der Web-Admin für unterwegs.'));
        var neu = M.knopf('Zugang anlegen', async function () {
          var pw = M.passwort();
          var w = await M.formDialog('Neuer Zugang', [
            { key: 'username', label: 'Benutzername', pflicht: true, hilfe: '3–40 Zeichen: a–z, 0–9, Punkt, Bindestrich' },
            { key: 'display_name', label: 'Anzeigename', platzhalter: 'z. B. Kim (Awareness)' },
            { key: 'role', label: 'Rolle', art: 'select', wert: 'crew', optionen: ROLLEN },
            { key: 'password', label: 'Passwort', wert: pw, hilfe: 'Vorschlag – einmal weitergeben, die Person ändert es beim ersten Anmelden.' },
            { key: 'must_change', label: 'Muss beim ersten Anmelden geändert werden', art: 'bool', wert: true },
          ], 'Anlegen', eventWahlInfo());
          if (!w) return;
          await M.api('POST', '/accounts', Object.assign({}, w, { events: [] }));
          await zeigeZugang(w.username, w.password);
          zeichne();
        }, 'primaer', 'plus');
        function eventWahlInfo() { return h('p', { class: 'hinweis' }, 'Welche Events die Person sieht, stellst du danach in der Liste ein (Team sieht nur zugewiesene Events).'); }
        inhalt.appendChild(h('div', { class: 'karte' }, h('div', { class: 'karte-kopf' }, h('h2', null, 'Zugänge'), h('div', { class: 'rechts' }, neu)),
          konten.length ? h('table', { class: 'tabelle' },
            h('thead', null, h('tr', null, h('th', null, 'Name'), h('th', null, 'Rolle'), h('th', null, 'Events'), h('th', null, 'Push'), h('th', null, 'Zuletzt'), h('th', null, ''))),
            h('tbody', null, konten.map(function (a) {
              return h('tr', { style: { opacity: a.active ? 1 : 0.5 } },
                h('td', null, h('b', null, a.display_name || a.username), h('br'), h('small', { class: 'hinweis mono' }, a.username), !a.active ? h('span', { class: 'badge' }, 'gesperrt') : null, a.totp ? h('span', { class: 'badge gruen', title: 'Zwei-Faktor-Anmeldung ist an' }, '2FA') : null),
                h('td', null, (ROLLEN.find(function (r) { return r[0] === a.role; }) || [0, a.role])[1].split(' –')[0]),
                h('td', null, a.role === 'crew' ? (a.events.length ? a.events.map(evName).join(', ') : h('span', { class: 'platzhalter-warnung' }, 'keins')) : h('span', { class: 'hinweis' }, 'alle')),
                h('td', null, a.push_geraete ? h('span', { class: 'badge gruen' }, a.push_geraete) : h('span', { class: 'hinweis' }, '–')),
                h('td', null, a.last_login ? M.vorZeit(a.last_login) : h('span', { class: 'hinweis' }, 'nie')),
                h('td', { class: 'zahl' }, h('div', { class: 'zeile', style: { justifyContent: 'flex-end', gap: '4px' } },
                  M.knopf('Bearbeiten', function () { bearbeiten(a, events); }, 'klein'),
                  M.knopf('Passwort', async function () {
                    var pw = M.passwort();
                    if (!await M.frage('Neues Passwort für ' + a.username + '?', h('div', null, h('p', null, 'Neues Passwort:'), h('p', { class: 'mono', style: { fontSize: '16px' } }, pw), h('p', { class: 'hinweis' }, 'Muss beim nächsten Anmelden geändert werden.')), 'Setzen')) return;
                    await M.api('PUT', '/accounts/' + a.id, { password: pw, must_change: true }); await zeigeZugang(a.username, pw);
                  }, 'klein leise'))));
            }))) : h('div', { class: 'leer' }, 'Noch keine Zugänge.')));
      }
      async function zeigeZugang(user, pw) {
        var text = 'Anmeldung: ' + M.basis() + '/team\nBenutzer: ' + user + '\nPasswort: ' + pw;
        await M.dialog({ titel: 'Zugangsdaten', inhalt: [h('pre', { class: 'mono', style: { whiteSpace: 'pre-wrap', background: 'var(--panel-2)', padding: '12px', borderRadius: '10px' } }, text), h('p', { class: 'hinweis' }, 'Jetzt kopieren und sicher weitergeben (z. B. Signal). Das Passwort wird nirgends gespeichert und später nicht mehr angezeigt.')],
          knoepfe: [{ text: 'Kopieren', wert: 'k' }, { text: 'Fertig', art: 'primaer', wert: true }] }).then(function (w) { if (w === 'k') M.kopieren(text); });
      }
      async function bearbeiten(a, events) {
        var o = { display_name: a.display_name, role: a.role, active: !!a.active };
        var gewaehlt = a.events.slice();
        var evBox = h('div', { class: 'feld' }, h('div', { class: 'label' }, 'Events (nur für Rolle „Team“)'), events.filter(function (e) { return e.status !== 'archived' || gewaehlt.indexOf(e.id) >= 0; }).map(function (e) {
          var x = { an: gewaehlt.indexOf(e.id) >= 0 };
          return M.feld({ key: 'an', label: e.name, art: 'bool' }, x, function (k, v) { gewaehlt = gewaehlt.filter(function (i) { return i !== e.id; }); if (v) gewaehlt.push(e.id); });
        }));
        var r = await M.dialog({ titel: a.username, inhalt: [M.feld({ key: 'display_name', label: 'Anzeigename' }, o), M.feld({ key: 'role', label: 'Rolle', art: 'select', optionen: ROLLEN }, o), evBox, M.feld({ key: 'active', label: 'Zugang aktiv', art: 'bool', hilfe: 'Aus = sofort abgemeldet, Anmelden nicht mehr möglich.' }, o),
          a.totp ? M.feld({ key: 'totp_aus', label: 'Zwei-Faktor zurücksetzen (Handy verloren)', art: 'bool', hilfe: 'Danach meldet sich die Person nur mit Passwort an und kann 2FA neu einrichten.' }, o) : null],
          knoepfe: [{ text: 'Löschen', art: 'gefahr', wert: 'loeschen' }, { text: 'Abbrechen', art: 'leise', wert: null }, { text: 'Speichern', art: 'primaer', wert: true }] });
        if (r === 'loeschen') {
          if (await M.frage('Zugang ' + a.username + ' löschen?', 'Notizen und Antworten bleiben erhalten.', 'Löschen', true)) { await M.api('DELETE', '/accounts/' + a.id); zeichne(); }
          return;
        }
        if (!r) return;
        await M.api('PUT', '/accounts/' + a.id, Object.assign(o, { events: gewaehlt }));
        M.toast('Gespeichert'); zeichne();
      }

      /* -------- SMS */
      function sms() {
        var s = JSON.parse(JSON.stringify(einst.sms));
        var art = s.provider === 'http' ? (Object.keys(SMS_VORLAGEN).find(function (k) { return SMS_VORLAGEN[k].url && SMS_VORLAGEN[k].url === s.http.url; }) || 'eigen') : s.provider;
        var k = h('div', { class: 'karte' }, h('h2', null, 'SMS-Alarm'),
          h('p', { class: 'hinweis' }, 'Bei einem Notruf bekommen alle im Dienst (Events → Team) eine SMS mit Event, Ort und Kurztext. Push-Benachrichtigungen kosten nichts und laufen immer zusätzlich.'));
        var wahl = { a: art };
        k.appendChild(M.feld({ key: 'a', label: 'Anbieter', art: 'select', optionen: [['none', 'Kein SMS-Versand'], ['twilio', 'Twilio (weltweit, sehr zuverlässig)'], ['seven', SMS_VORLAGEN.seven.name], ['smsgate', SMS_VORLAGEN.smsgate.name], ['eigen', 'Anderer Anbieter (HTTP)']] }, wahl, function (kk, v) {
          if (v === 'none' || v === 'twilio') s.provider = v;
          else { s.provider = 'http'; var vl = SMS_VORLAGEN[v]; if (v !== 'eigen' || !s.http.url) Object.assign(s.http, { url: vl.url, method: vl.method, content_type: vl.content_type, headers: vl.headers, body: vl.body }); }
          einst.sms = Object.assign({}, einst.sms, s); einst.sms._art = v; zeichneDetails();
        }));
        var details = h('div');
        k.appendChild(details);
        function zeichneDetails() {
          M.leeren(details);
          var a = einst.sms._art || art;
          if (a === 'twilio') {
            details.appendChild(h('div', { class: 'hinweis-box', style: { marginBottom: '12px' } }, 'Bei twilio.com registrieren, Guthaben aufladen (Auto-Aufladen AUS lassen – so ist das Risiko auf das Guthaben begrenzt), Absender kaufen oder alphanumerischen Absender nutzen. Account SID und Auth Token stehen auf der Startseite der Twilio-Konsole.'));
            details.appendChild(h('div', { class: 'feld-reihe' },
              M.feld({ key: 'sid', label: 'Account SID', platzhalter: 'AC…' }, s.twilio),
              M.feld({ key: 'token', label: 'Auth Token', art: 'password', platzhalter: s.twilio.token ? '•••• (gespeichert)' : '', hilfe: s.twilio.token ? 'Leer lassen = bleibt' : '' }, Object.assign(s.twilio, { token: '' }))));
            details.appendChild(h('div', { class: 'feld-reihe' },
              M.feld({ key: 'from', label: 'Absender', platzhalter: '+49… oder Awareness', hilfe: 'Nummer aus Twilio oder Name (max. 11 Zeichen, in DE erlaubt)' }, s.twilio),
              M.feld({ key: 'msid', label: 'Messaging Service SID', opt: 'statt Absender, optional', platzhalter: 'MG…' }, s.twilio)));
          } else if (s.provider === 'http') {
            var vl = SMS_VORLAGEN[a] || SMS_VORLAGEN.eigen;
            details.appendChild(h('div', { class: 'hinweis-box', style: { marginBottom: '12px' } }, vl.hilfe));
            var geheim = { secret: '' };
            details.appendChild(M.feld({ key: 'secret', label: a === 'smsgate' ? 'Benutzer:Passwort aus der App' : 'Geheimnis (API-Schlüssel)', art: 'password', platzhalter: einst.sms.http.secret ? '•••• (gespeichert)' : '', hilfe: einst.sms.http.secret ? 'Leer lassen = bleibt' : '' }, geheim, function (kk, v) { s.http.secret = a === 'smsgate' && v.indexOf(':') > 0 ? btoa(unescape(encodeURIComponent(v))) : v; }));
            var exp = h('details', null, h('summary', { style: { cursor: 'pointer', marginBottom: '10px' } }, 'Technische Einstellungen'),
              M.feld({ key: 'url', label: 'Adresse', art: 'url' }, s.http),
              h('div', { class: 'feld-reihe' }, M.feld({ key: 'method', label: 'Methode', art: 'select', optionen: [['POST', 'POST'], ['GET', 'GET']] }, s.http), M.feld({ key: 'content_type', label: 'Format', art: 'select', optionen: [['json', 'JSON'], ['form', 'Formular']] }, s.http)),
              M.feld({ key: 'headers', label: 'Kopfzeilen', art: 'textarea', code: true, hilfe: 'Eine pro Zeile, z. B. Authorization: Bearer {secret}' }, s.http),
              M.feld({ key: 'body', label: 'Inhalt', art: 'textarea', code: true }, s.http));
            if (a === 'eigen') exp.open = true;
            details.appendChild(exp);
          }
          if (s.provider !== 'none') {
            details.appendChild(h('div', { class: 'feld-reihe' },
              M.feld({ key: 'daily_limit', label: 'Höchstens SMS pro Tag', art: 'number', min: 0, hilfe: 'Schutz vor Missbrauch und Kostenfallen. 0 = ohne Grenze (nicht empfohlen).' }, s),
              M.feld({ key: 'text', label: 'Anfang jeder Alarm-SMS', hilfe: 'Danach folgen Event, Ort, Kurztext, Referenz und Link.' }, s)));
          }
          details.appendChild(h('div', { class: 'zeile', style: { marginTop: '8px' } },
            M.aktion('Speichern', async function () { var neu = Object.assign({}, s); delete neu._art; await setze('sms', neu); s.twilio.token = ''; }, 'primaer', 'check'),
            s.provider !== 'none' ? M.aktion('Zugang prüfen', async function () { var r = (await M.api('POST', '/sms/verify')).result; M.dialog({ titel: r.ok ? 'Zugang funktioniert' : 'Problem', inhalt: h('p', null, r.hinweis || r.error || (r.ok ? 'Die Zugangsdaten werden akzeptiert.' : 'Unbekannt')) }); }) : null,
            s.provider !== 'none' ? M.aktion('Test-SMS …', async function () {
              var w = await M.formDialog('Test-SMS senden', [{ key: 'to', label: 'An Nummer', art: 'tel', platzhalter: '+49 170 …', pflicht: true }], 'Senden', h('p', { class: 'hinweis' }, 'Vorher speichern. Zählt zum Tageslimit.'));
              if (!w) return;
              var r = (await M.api('POST', '/sms/test', { to: w.to })).result;
              M.toast(r.ok ? 'SMS verschickt.' : 'Fehler: ' + r.error, r.ok ? '' : 'fehler');
            }) : null));
          if (S.status && S.status.sms && S.status.sms.aktiv) {
            var b = S.status.sms.budget;
            details.appendChild(h('p', { class: 'hinweis', style: { marginTop: '12px' } }, 'Heute verschickt: ' + b.used + (b.unlimited ? '' : ' von ' + b.limit)));
          }
        }
        zeichneDetails();
        inhalt.appendChild(k);
        inhalt.appendChild(h('div', { class: 'karte' }, h('h3', null, 'Kosten im Griff'),
          h('p', null, 'Drei Schutzschichten gegen Spaßvögel: Meldungen und Notrufe sind pro Gerät begrenzt (ohne IP-Speicherung), es gibt ein Tageslimit für SMS, und bei Twilio/seven.io gilt nur das aufgeladene Guthaben (kein Auto-Aufladen einschalten). Mit 10 € Guthaben sind maximal 10 € weg.')));
      }

      /* -------- Alarm & Push */
      function alarm() {
        var al = JSON.parse(JSON.stringify(einst.alarm)), no = JSON.parse(JSON.stringify(einst.notify));
        inhalt.appendChild(h('div', { class: 'karte' }, h('h2', null, 'Wer wird alarmiert?'),
          M.feld({ key: 'fallback_all', label: 'Rückfall: Wenn niemand im Dienst ist, alle Zugänge des Events alarmieren', art: 'bool', hilfe: 'Empfohlen. Sonst könnte ein Notruf ins Leere gehen.' }, al),
          h('h3', { style: { marginTop: '18px' } }, 'Eskalation'),
          h('p', { class: 'hinweis' }, 'Übernimmt niemand einen Notruf („Ich kümmere mich“, Status ändern oder antworten), wird nach dieser Zeit das ganze Team des Events und die Leitung erneut alarmiert – einmal. Die meldende Person sieht, sobald jemand übernommen hat.'),
          M.feld({ key: 'eskalation_min', label: 'Eskalieren nach (Minuten)', art: 'select', optionen: [[0, 'nie'], [2, '2 Minuten'], [3, '3 Minuten'], [5, '5 Minuten'], [10, '10 Minuten']] }, Object.assign(al, { eskalation_min: al.eskalation_min == null ? 3 : al.eskalation_min }), function (k, v) { al.eskalation_min = Number(v); }),
          M.feld({ key: 'eskalation_auch_aus', label: 'Dann auch Leute alarmieren, die auf „nicht im Dienst“ stehen', art: 'bool' }, al),
          M.aktion('Speichern', function () { return setze('alarm', al); }, 'primaer')));
        inhalt.appendChild(h('div', { class: 'karte' }, h('h2', null, 'Push aufs Handy'),
          h('p', null, 'Kostenlos und ohne Fremd-App: Team-Mitglieder öffnen ', h('b', null, M.basis().replace(/^https?:\/\//, '') + '/team'), ', melden sich an und tippen auf „Benachrichtigungen einschalten“. Auf dem iPhone geht das nur, wenn die Seite vorher über „Teilen → Zum Home-Bildschirm“ als App abgelegt wurde (ab iOS 16.4).'),
          h('div', { class: 'zeile' }, M.aktion('Test-Push an alle Geräte', async function () { var r = (await M.api('POST', '/push/test', {})).result; M.toast('Gesendet: ' + r.sent + ', fehlgeschlagen: ' + r.failed + (r.skipped ? ' (' + r.skipped + ')' : '')); }))));
        inhalt.appendChild(h('div', { class: 'karte' }, h('h2', null, 'E-Mail'),
          h('p', { class: 'hinweis' }, 'Zusätzlich eine kurze E-Mail (ohne Inhalt der Meldung, nur Hinweis + Link). Läuft über den Mailversand des Hosters.'),
          M.feld({ key: 'emails', label: 'Empfänger', platzhalter: 'leitung@example.org, zweite@example.org' }, no),
          M.feld({ key: 'on_emergency', label: 'Bei Notruf', art: 'bool' }, no),
          M.feld({ key: 'on_report', label: 'Bei jeder Meldung', art: 'bool' }, no),
          h('details', { style: { margin: '8px 0 14px' }, open: no.smtp && no.smtp.host ? true : null }, h('summary', { style: { cursor: 'pointer', fontWeight: 600 } }, 'Über eigenen Mailserver senden (SMTP, empfohlen)'),
            h('p', { class: 'hinweis' }, 'Landet seltener im Spam als der einfache Versand. Bei Hostinger: Postfach unter „E-Mails“ anlegen, dann Server smtp.hostinger.com, Port 465, SSL, Benutzer = die Postfach-Adresse.'),
            h('div', { class: 'feld-reihe' },
              M.feld({ key: 'host', label: 'Server', platzhalter: 'smtp.hostinger.com' }, no.smtp = Object.assign({ host: '', port: 465, secure: 'ssl', user: '', pass: '', from: '' }, no.smtp || {})),
              M.feld({ key: 'port', label: 'Port', art: 'number' }, no.smtp),
              M.feld({ key: 'secure', label: 'Verschlüsselung', art: 'select', optionen: [['ssl', 'SSL (465)'], ['starttls', 'STARTTLS (587)'], ['none', 'keine']] }, no.smtp)),
            h('div', { class: 'feld-reihe' },
              M.feld({ key: 'user', label: 'Benutzer', platzhalter: 'alarm@deinedomain.de' }, no.smtp),
              M.feld({ key: 'pass', label: 'Passwort', art: 'password', platzhalter: no.smtp.pass ? '•••• (gespeichert)' : '', hilfe: no.smtp.pass ? 'Leer lassen = bleibt' : '' }, Object.assign(no.smtp, { pass: '' })),
              M.feld({ key: 'from', label: 'Absender', opt: 'leer = Benutzer' }, no.smtp))),
          h('div', { class: 'zeile' },
            M.aktion('Speichern', function () { return setze('notify', no); }, 'primaer'),
            M.aktion('Test-Mail …', async function () {
              var w = await M.formDialog('Test-Mail senden', [{ key: 'to', label: 'An', art: 'email', pflicht: true }], 'Senden', h('p', { class: 'hinweis' }, 'Vorher speichern.'));
              if (!w) return;
              var r = (await M.api('POST', '/mail/test', { to: w.to })).result;
              M.toast(r.ok ? 'Mail verschickt (' + r.weg + ').' : 'Fehler: ' + r.error, r.ok ? '' : 'fehler', 8000);
            }))));
      }

      /* -------- Daten */
      function daten() {
        var ret = JSON.parse(JSON.stringify(einst.retention)), an = JSON.parse(JSON.stringify(einst.analytics));
        inhalt.appendChild(h('div', { class: 'karte' }, h('h2', null, 'Löschfrist'),
          M.feld({ key: 'days', label: 'Meldungen automatisch löschen nach (Tagen)', art: 'number', min: 1, max: 365, hilfe: 'Inklusive Fotos, Verlauf und Notizen. Steht so auch in der Datenschutzerklärung (Seiten → Rechtliches).' }, ret),
          M.aktion('Speichern', async function () {
            await setze('retention', { days: Math.max(1, Math.min(365, Number(ret.days) || 90)) });
            var r = S.projekt.entwurf.recht || {};
            if (Number(r.aufbewahrung || 90) !== Number(ret.days)) M.toast('Denk dran: Löschfrist auch in Seiten → Rechtliches anpassen und Datenschutz neu erzeugen.', 'warn', 8000);
          }, 'primaer')));
        inhalt.appendChild(h('div', { class: 'karte' }, h('h2', null, 'Statistik'),
          M.feld({ key: 'enabled', label: 'Cookielose Statistik zählen', art: 'bool', hilfe: 'Tageszähler ohne Personenbezug. Aus = es wird gar nichts gezählt.' }, an),
          M.aktion('Speichern', function () { return setze('analytics', an); }, 'primaer')));
        inhalt.appendChild(h('div', { class: 'karte' }, h('h2', null, 'Wartung'),
          h('p', { class: 'hinweis' }, 'Läuft sonst automatisch stündlich beim ersten Seitenaufruf: alte Meldungen löschen, abgelaufene Anmeldungen und Zähler aufräumen.'),
          M.aktion('Jetzt aufräumen', async function () { var r = await M.api('POST', '/maintenance'); M.dialog({ titel: 'Aufgeräumt', inhalt: h('pre', { class: 'mono' }, JSON.stringify(r, null, 2)) }); })));
      }

      zeichne();
    },
  };
})();
