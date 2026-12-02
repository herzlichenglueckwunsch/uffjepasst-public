/* System: Projekt & FTP, Installation, Prüfung, Code-Update, Domainwechsel,
   Manager-Updates, Schlüssel, Sicherung, Protokoll, Darstellung. */
(function () {
  'use strict';
  var M = window.M, h = M.h, S = M.S;
  var Z = { bereich: 'website' };

  function pruefliste(punkte) {
    return h('div', { class: 'pruefliste' }, punkte.map(function (p) {
      return h('div', { class: 'p ' + (p.ok ? 'ok' : 'nein') }, h('span', { class: 'i' }, p.ok ? '✓' : '!'), h('div', null, p.name, p.hinweis ? h('small', null, p.hinweis) : null));
    }));
  }
  function fortschrittsAnzeige() {
    var balken = h('div'), text = h('div', { class: 'hinweis', style: { marginTop: '6px' } });
    var el = h('div', { class: 'versteckt', style: { margin: '14px 0' } }, h('div', { class: 'fortschritt' }, balken), text);
    M.onFortschritt = function (d) {
      if (!S.projekt || d.projekt !== S.projekt.id) return;
      el.classList.remove('versteckt'); balken.style.width = (d.prozent || 0) + '%'; text.textContent = d.text || '';
    };
    return el;
  }

  M.views.system = {
    verlassen: function () { M.onFortschritt = null; M.onUpdateState = null; },
    render: async function (box) {
      M.kopf('System', S.projekt.name);
      var inhalt = h('div');
      box.appendChild(h('div', { style: { marginBottom: '16px' } }, M.feldSegment([['website', 'Website & Installation'], ['updates', 'Updates'], ['sicherheit', 'Schlüssel & Sicherung'], ['manager', 'Manager & Projekte']], Z.bereich, function (v) { Z.bereich = v; zeichne(); })));
      box.appendChild(inhalt);
      async function neu() { await M.projektNeuLaden(); zeichne(); }
      function zeichne() {
        M.leeren(inhalt);
        ({ website: website, updates: updates, sicherheit: sicherheit, manager: manager })[Z.bereich]();
      }

      /* -------- Website & Installation */
      function website() {
        var p = S.projekt;
        var installiert = !!p.installiert;
        var d = { name: p.name, farbe: p.farbe || '#22b573', domain: p.domain, kontaktEmail: p.kontaktEmail || '' };
        inhalt.appendChild(h('div', { class: 'karte' }, h('h2', null, 'Projekt'),
          h('div', { class: 'feld-reihe' }, M.feld({ key: 'name', label: 'Name (im Manager)' }, d), M.feld({ key: 'farbe', label: 'Farbe im Manager', art: 'color' }, d)),
          installiert ? h('div', { class: 'feld' }, h('div', { class: 'label' }, 'Domain'), h('div', { class: 'zeile' }, h('code', null, p.baseUrl), M.knopf('Domain wechseln …', domainWechsel, 'klein')))
            : M.feld({ key: 'domain', label: 'Domain', platzhalter: 'safespaceforall.de', hilfe: 'Ohne https://. Die Domain muss bei Hostinger mit diesem Webspace verbunden sein.' }, d),
          M.feld({ key: 'kontaktEmail', label: 'Kontakt-E-Mail', art: 'email', hilfe: 'Absender für Push-Kennung (VAPID), sonst nirgends sichtbar.' }, d),
          M.aktion('Speichern', async function () { await M.k('projekt.speichern', p.id, d); await neu(); M.toast('Gespeichert'); }, 'primaer')));

        var ftp = Object.assign({ host: '', port: 21, user: '', pfad: 'public_html', secure: 'auto' }, p.ftp || {});
        var pw = { pass: '' };
        var testErgebnis = h('div');
        inhalt.appendChild(h('div', { class: 'karte' }, h('h2', null, 'FTP-Zugang'),
          h('details', { style: { marginBottom: '12px' } }, h('summary', { style: { cursor: 'pointer' } }, 'Wo finde ich das bei Hostinger?'),
            h('ol', { class: 'hinweis' }, h('li', null, 'hPanel öffnen → Websites → deine Domain → „Dashboard“.'), h('li', null, 'Links „Dateien“ → „FTP-Konten“.'), h('li', null, 'Dort stehen FTP-IP (oder Hostname), Benutzername (u123456789…) und Port 21. Passwort kannst du dort neu setzen.'), h('li', null, 'Ordner ist fast immer „public_html“.'))),
          h('div', { class: 'feld-reihe' }, M.feld({ key: 'host', label: 'Server', platzhalter: 'ftp.safespaceforall.de oder IP' }, ftp), M.feld({ key: 'port', label: 'Port', art: 'number' }, ftp)),
          h('div', { class: 'feld-reihe' }, M.feld({ key: 'user', label: 'Benutzer', platzhalter: 'u123456789.safespaceforall.de' }, ftp),
            M.feld({ key: 'pass', label: 'Passwort', art: 'password', platzhalter: p.hatFtpPasswort ? '•••• (gespeichert)' : '', hilfe: p.hatFtpPasswort ? 'Leer lassen = bleibt' : 'Wird mit Windows-Kontoschutz verschlüsselt gespeichert.' }, pw)),
          h('div', { class: 'feld-reihe' }, M.feld({ key: 'pfad', label: 'Ordner auf dem Server' }, ftp), M.feld({ key: 'secure', label: 'Verschlüsselung', art: 'select', optionen: [['auto', 'automatisch'], ['an', 'nur verschlüsselt (FTPS)'], ['aus', 'unverschlüsselt']] }, ftp)),
          h('div', { class: 'zeile' },
            M.aktion('Speichern', async function () { await M.k('projekt.speichern', p.id, { ftp: ftp, ftpPass: pw.pass || undefined }); await M.projektNeuLaden(); M.toast('FTP-Zugang gespeichert'); }, 'primaer'),
            M.aktion('Verbindung testen', async function () {
              await M.k('projekt.speichern', p.id, { ftp: ftp, ftpPass: pw.pass || undefined }); await M.projektNeuLaden();
              M.leeren(testErgebnis);
              try {
                var r = await M.k('site.ftpTesten', p.id);
                testErgebnis.appendChild(h('div', { class: 'hinweis-box ' + (r.unverschluesselt ? 'warn' : 'ok'), style: { marginTop: '12px' } },
                  h('b', null, 'Verbindung klappt. '), 'Ordner: ', h('code', null, r.pfad), r.unverschluesselt ? ' – Achtung: Server kann keine Verschlüsselung, Passwort ging unverschlüsselt.' : '',
                  r.installiert ? h('div', null, 'Hier ist schon eine Installation (uffjepasst / sicherissicher).') : null,
                  r.fremd.length ? h('div', null, 'Im Ordner liegen schon andere Dateien: ', r.fremd.join(', '), ' – sie bleiben unangetastet, können aber stören (z. B. eine alte index.html).') : null));
              } catch (e) { testErgebnis.appendChild(h('div', { class: 'hinweis-box gefahr', style: { marginTop: '12px' } }, e.message)); }
            })), testErgebnis));

        var fs = fortschrittsAnzeige();
        var ergebnis = h('div');
        if (!installiert) {
          var inh = { username: 'inhaber', password: M.passwort(), name: '' };
          inhalt.appendChild(h('div', { class: 'karte' }, h('h2', null, 'Website installieren'),
            h('p', null, 'Lädt die Website hoch, erzeugt die Schlüssel, prüft alles und legt deinen Zugang für den Web-Admin an. Dauert 1–3 Minuten.'),
            h('div', { class: 'hinweis-box', style: { marginBottom: '14px' } }, 'Vorher im hPanel: PHP-Version 8.2 oder neuer wählen und SSL für die Domain aktivieren (meist schon an).'),
            h('h3', null, 'Dein Zugang für ' + (p.domain || 'die Website') + '/team'),
            h('div', { class: 'feld-reihe' }, M.feld({ key: 'username', label: 'Benutzername' }, inh), M.feld({ key: 'password', label: 'Passwort', hilfe: 'Notieren! Ändern kannst du es später unter /team.' }, inh)),
            M.aktion('Jetzt installieren', async function () {
              if (!p.domain) { M.toast('Bitte erst die Domain eintragen und speichern.', 'warn'); return; }
              M.leeren(ergebnis);
              var r = await M.k('site.installieren', p.id, { inhaber: inh });
              ergebnis.appendChild(h('div', { class: 'hinweis-box ' + (r.ok ? 'ok' : 'gefahr'), style: { margin: '12px 0' } }, r.ok ? h('b', null, 'Installiert! ') : h('b', null, 'Installiert, aber nicht alles in Ordnung. '), (r.schritte || []).join(' · ')));
              if (r.warnungen && r.warnungen.length) ergebnis.appendChild(h('div', { class: 'hinweis-box warn' }, r.warnungen.join(' · ')));
              if (r.pruefung) ergebnis.appendChild(pruefliste(r.pruefung.punkte));
              if (r.ok) {
                await M.projektNeuLaden();
                ergebnis.appendChild(h('div', { class: 'zeile', style: { marginTop: '12px' } },
                  M.aktion('Jetzt alles veröffentlichen', async function () { await M.k('veroeffentlichen', p.id); await M.projektNeuLaden(); M.toast('Website ist online.'); }, 'primaer', 'upload'),
                  M.aktion('Schlüssel sichern …', async function () { var z = await M.k('schluessel.exportieren', p.id); if (z) M.toast('Gespeichert: ' + z); }, '', 'schluessel')));
                ergebnis.appendChild(h('p', { class: 'hinweis', style: { marginTop: '10px' } }, 'Wichtig: Schlüssel sichern (USB-Stick, Passwortmanager). Ohne ihn sind Meldungen bei Rechnerverlust nicht mehr lesbar.'));
              }
            }, 'primaer', 'upload'), fs, ergebnis));
          inhalt.appendChild(h('div', { class: 'karte' }, h('h3', null, 'Ohne FTP installieren'),
            h('ol', { class: 'hinweis' },
              h('li', null, 'ZIP aus ABLIEFERUNG → 2_WEBSITE_PAKET im hPanel-Dateimanager nach public_html hochladen und dort entpacken.'),
              h('li', null, 'Hier „Schlüsseldatei erzeugen“ – speichert config.php.'),
              h('li', null, 'config.php im Dateimanager in den Ordner public_html/_data hochladen.'),
              h('li', null, 'Unter „Zustand der Website“ prüfen und den Inhaber-Zugang unter Team & Alarm anlegen.')),
            M.aktion('Schlüsseldatei erzeugen …', async function () {
              var z = await M.k('site.manuellVorbereiten', p.id);
              if (!z) return;
              await neu(); M.toast('config.php gespeichert. Jetzt nach public_html/_data hochladen, dann prüfen.', '', 9000); M.k('datei.zeigen', z);
            })));
          inhalt.appendChild(h('div', { class: 'karte' }, h('h3', null, 'Schon installiert (z. B. von einem anderen Rechner)?'),
            h('p', { class: 'hinweis' }, 'Dann nicht neu installieren, sondern verbinden – mit der Schlüssel-Datei oder dem Manager-Schlüssel.'),
            h('div', { class: 'zeile' },
              M.aktion('Schlüssel-Datei einspielen …', async function () { var r = await M.k('schluessel.importieren', p.id); if (r) { await neu(); M.toast('Verbunden.'); } }, '', 'schluessel'),
              M.knopf('Nur Manager-Schlüssel eingeben …', async function () {
                var w = await M.formDialog('Mit Manager-Schlüssel verbinden', [{ key: 'url', label: 'Adresse der Website', wert: M.basis() }, { key: 'token', label: 'Manager-Schlüssel', art: 'password', pflicht: true }], 'Verbinden', h('p', { class: 'hinweis' }, 'Den Schlüssel zeigt der andere Manager unter System → Schlüssel & Sicherung. Domainwechsel geht damit nicht – dafür die Schlüssel-Datei nehmen.'));
                if (!w) return;
                var r = await M.k('schluessel.token', p.id, w.token.trim(), w.url);
                await neu(); M.toast(r.ok ? 'Verbunden.' : 'Verbunden, aber die Prüfung zeigt Probleme.', r.ok ? '' : 'warn');
              }))));
          return;
        }
        // Installiert
        var codeBox = h('div');
        inhalt.appendChild(h('div', { class: 'karte' }, h('div', { class: 'karte-kopf' }, h('h2', null, 'Zustand der Website'), h('div', { class: 'rechts' },
          M.knopf('Öffnen', function () { M.k('app.oeffnen', M.basis() + '/'); }, 'leise klein', 'extern'),
          M.aktion('Jetzt prüfen', async function () { var r = await M.k('site.pruefen', p.id); M.leeren(ergebnis); ergebnis.appendChild(pruefliste(r.punkte)); if (r.ping) ergebnis.appendChild(h('p', { class: 'hinweis', style: { marginTop: '10px' } }, 'PHP ' + r.ping.php + ' · Schema ' + r.ping.schema + ' · ' + r.ping.events + ' Events · ' + r.ping.accounts + ' Zugänge')); await M.projektNeuLaden(); }, 'klein'))),
          h('p', { class: 'hinweis' }, 'Installiert am ' + M.datum(p.installiert) + (p.letztePruefung ? ' · zuletzt geprüft ' + M.vorZeit(p.letztePruefung.am) : '')),
          ergebnis));
        if (p.letztePruefung) ergebnis.appendChild(pruefliste(p.letztePruefung.punkte));
        inhalt.appendChild(h('div', { class: 'karte' }, h('h2', null, 'Programmcode der Website'), codeBox, fs));
        M.k('site.codeVergleich', p.id).then(function (v) {
          codeBox.appendChild(h('p', null, 'Auf dem Server: ', h('b', null, v.serverVersion || 'unbekannt'), ' · in diesem Manager: ', h('b', null, v.managerVersion), ' · ',
            v.geaendert ? h('span', { class: 'badge gelb' }, v.geaendert + ' Dateien neuer') : h('span', { class: 'badge gruen' }, 'aktuell')));
          codeBox.appendChild(h('p', { class: 'hinweis' }, 'Aktualisieren lädt nur geänderte Programmdateien hoch. Datenbank, Schlüssel und hochgeladene Bilder werden nie angefasst.'));
          codeBox.appendChild(M.aktion('Website-Code aktualisieren', async function () {
            var r = await M.k('site.codeAktualisieren', p.id);
            M.toast(r.hinweis || (r.hochgeladen + ' Dateien aktualisiert' + (r.ok ? '' : ' – Prüfung zeigt Probleme')), r.ok === false ? 'warn' : '');
            await neu();
          }, v.geaendert ? 'primaer' : ''));
        }).catch(M.fehler);
      }

      async function domainWechsel() {
        var p = S.projekt;
        var w = await M.formDialog('Domain wechseln', [{ key: 'domain', label: 'Neue Domain', pflicht: true, platzhalter: 'uffjepasst.de' }], 'Umstellen', h('div', null,
          h('p', null, 'Für den Fall, dass die Website auf eine andere Domain umzieht (gleicher Webspace).'),
          h('ol', { class: 'hinweis' }, h('li', null, 'Neue Domain im hPanel mit diesem Webspace verbinden (oder als Alias/Weiterleitung) und SSL aktivieren.'), h('li', null, 'Hier umstellen – der Manager schreibt die neue Adresse in die Konfiguration.'), h('li', null, 'Alte QR-Codes zeigen auf die alte Domain: im hPanel die alte Domain auf die neue weiterleiten lassen und neue Flyer drucken.'), h('li', null, 'Team-Mitglieder müssen Push unter der neuen Adresse neu einschalten.'))));
        if (!w) return;
        var r = await M.k('site.domainWechseln', p.id, w.domain.trim());
        await neu();
        M.dialog({ titel: r.ok ? 'Domain umgestellt' : 'Umgestellt, aber mit Problemen', inhalt: pruefliste(r.punkte) });
      }

      /* -------- Updates */
      function updates() {
        var v = S.info.versions, st = S.info.update || {};
        var statusText = { idle: '–', none: 'keine Update-Quelle eingestellt', checking: 'prüfe …', current: 'aktuell', downloading: 'lade herunter … ' + (st.progress || 0) + ' %', ready: 'Update ' + st.latest + ' bereit – Neustart aktiviert es', 'shell-needed': 'Für Version ' + st.latest + ' ist eine neue Installation nötig (Setup ab ' + st.shellNeeded + ')', error: 'Fehler: ' + st.error };
        var statusEl = h('span', { class: 'badge ' + (st.status === 'ready' ? 'gruen' : st.status === 'error' ? 'rot' : '') }, statusText[st.status] || st.status || '–');
        M.onUpdateState = function () { if (Z.bereich === 'updates') zeichne(); };
        var projekte = S.info.projekte;
        var quelle = { id: (S.info.settings || {}).updateProjekt || '' };
        inhalt.appendChild(h('div', { class: 'karte' }, h('h2', null, 'Manager-Updates'),
          h('dl', { class: 'fakten' }, h('dt', null, 'Version'), h('dd', null, v.bundle + (v.bundleSource === 'update' ? ' (per Update)' : ' (aus der Installation)')), h('dt', null, 'Programmhülle'), h('dd', null, v.shell + ' · Electron ' + v.electron),
            h('dt', null, 'Status'), h('dd', null, statusEl), st.notes ? [h('dt', null, 'Neu'), h('dd', null, st.notes)] : null),
          M.feld({ key: 'id', label: 'Updates holen von', art: 'select', optionen: [['', '– keine Quelle –']].concat(projekte.map(function (x) { return [x.id, x.name + ' (' + (x.domain || '–') + '/manager/)']; })), hilfe: 'Der Manager schaut beim Start dort nach neuen Versionen und prüft deren Signatur. Eine .exe reicht so für immer.' }, quelle, async function (k, val) { await M.k('update.quelle', val); S.info = await M.k('app.info'); M.toast('Update-Quelle gespeichert'); }),
          h('div', { class: 'zeile' },
            M.aktion('Jetzt nach Updates suchen', async function () { var r = await M.k('update.pruefen'); S.info.update = r; zeichne(); }),
            st.status === 'ready' ? M.knopf('Neu starten und Update aktivieren', function () { M.k('update.neustart'); }, 'primaer', 'neu') : null)));
        inhalt.appendChild(h('div', { class: 'karte' }, h('h2', null, 'Neue Manager-Version verteilen'),
          h('p', null, 'Wenn du eine neue Version bekommst (Ordner aus ', h('code', null, 'ABLIEFERUNG\\3_MANAGER_UPDATES\\<version>'), '), legst du sie hier auf eine deiner Websites. Alle Manager, die diese Website als Quelle haben, holen sie sich dann selbst.'),
          fortschrittsAnzeige(),
          M.aktion('Update-Ordner wählen und hochladen …', async function () {
            if (!S.projekt.installiert) { M.toast('Diese Website ist noch nicht installiert.', 'warn'); return; }
            var r = await M.k('site.managerUpdateHochladen', S.projekt.id, null);
            if (r) M.toast('Update ' + r.version + ' liegt auf ' + S.projekt.domain + '/manager/');
          }, '', 'upload')));
        inhalt.appendChild(h('div', { class: 'karte' }, h('h2', null, 'Website-Code'), h('p', { class: 'hinweis' }, 'Neue Manager-Versionen bringen oft auch neuen Website-Code mit. Den spielst du pro Projekt unter „Website & Installation“ ein.'),
          M.knopf('Zu Website & Installation', function () { Z.bereich = 'website'; zeichne(); }, 'klein')));
      }

      /* -------- Schlüssel & Sicherung */
      function sicherheit() {
        var p = S.projekt;
        inhalt.appendChild(h('div', { class: 'karte' }, h('h2', null, 'Schlüssel'),
          h('p', null, 'Beim Installieren entstehen geheime Schlüssel. Mit ihnen werden Meldungen verschlüsselt und der Manager weist sich gegenüber der Website aus. Sie liegen auf dem Server (_data/config.php) und hier im Manager – mit Windows-Kontoschutz verschlüsselt.'),
          !S.info.sicher ? h('div', { class: 'hinweis-box warn' }, 'Auf diesem Rechner ist der Windows-Kontoschutz nicht verfügbar – Schlüssel liegen unverschlüsselt im Benutzerordner.') : null,
          h('div', { class: 'zeile' },
            M.aktion('Schlüssel-Datei speichern …', async function () { var z = await M.k('schluessel.exportieren', p.id); if (z) M.toast('Gespeichert: ' + z); }, 'primaer', 'schluessel'),
            M.aktion('Schlüssel-Datei einspielen …', async function () { var r = await M.k('schluessel.importieren', p.id); if (r) { await neu(); M.toast('Schlüssel übernommen.'); } }),
            M.aktion('Manager-Schlüssel anzeigen', async function () {
              var s = await M.k('schluessel.zeigen', p.id);
              if (!s) { M.toast('Kein Schlüssel gespeichert.', 'warn'); return; }
              M.dialog({ titel: 'Manager-Schlüssel', inhalt: [h('p', { class: 'hinweis' }, 'Damit kann ein zweiter Manager (z. B. auf dem Laptop) diese Website verwalten. Wie ein Generalschlüssel behandeln.'), h('pre', { class: 'mono', style: { whiteSpace: 'pre-wrap', wordBreak: 'break-all', background: 'var(--panel-2)', padding: '12px', borderRadius: '10px' } }, s.token)],
                knoepfe: [{ text: 'Kopieren', wert: 'k' }, { text: 'Schließen', art: 'primaer', wert: true }] }).then(function (w) { if (w === 'k') M.kopieren(s.token); });
            }, 'leise'))));
        inhalt.appendChild(h('div', { class: 'karte' }, h('h2', null, 'Sicherung'),
          h('p', null, 'Legt einen Ordner an mit: Datenbank der Website, Schlüssel-Datei, allen Entwürfen und Flyern. Empfehlung: nach jedem Event und monatlich.'),
          M.aktion('Sicherung erstellen …', async function () { var r = await M.k('sicherung.erstellen', p.id); if (r) { M.toast('Sicherung: ' + r.ordner + ' (Datenbank: ' + r.datenbank + ')', '', 8000); M.k('datei.zeigen', r.ordner); } }, 'primaer', 'download')));
        var protokoll = h('div');
        inhalt.appendChild(h('div', { class: 'karte' }, h('div', { class: 'karte-kopf' }, h('h2', null, 'Protokoll'), h('div', { class: 'rechts' }, M.aktion('Laden', async function () {
          var e = (await M.api('GET', '/audit?limit=300')).entries;
          M.leeren(protokoll).appendChild(h('table', { class: 'tabelle' }, h('tbody', null, e.map(function (x) {
            return h('tr', null, h('td', { class: 'mono', style: { whiteSpace: 'nowrap' } }, M.datum(x.at || x.created_at)), h('td', null, x.actor), h('td', null, x.action), h('td', { class: 'hinweis' }, x.target || ''));
          }))));
        }, 'klein'))), h('p', { class: 'hinweis' }, 'Wer hat wann was geändert (ohne IP-Adressen). Wird nach zwei Jahren gelöscht.'), protokoll));
      }

      /* -------- Manager & Projekte */
      function manager() {
        var e = { darstellung: (S.info.settings || {}).darstellung || 'dunkel' };
        inhalt.appendChild(h('div', { class: 'karte' }, h('h2', null, 'Darstellung'),
          M.feld({ key: 'darstellung', label: 'Manager', art: 'segment', optionen: [['dunkel', 'Dunkel'], ['hell', 'Hell']] }, e, async function (k, v) { document.documentElement.dataset.theme = v; await M.k('app.einstellungen', { darstellung: v }); S.info.settings.darstellung = v; })));
        inhalt.appendChild(h('div', { class: 'karte' }, h('h2', null, 'Projekte'),
          h('p', null, 'Jedes Projekt ist eine eigene Website (z. B. uffjepasst.de, safespaceforall.de, sicherissicher.de) mit eigenen Einstellungen. Oben links wechselst du.'),
          h('table', { class: 'tabelle' }, h('tbody', null, S.info.projekte.map(function (x) {
            return h('tr', null, h('td', null, h('b', null, x.name), h('br'), h('small', { class: 'hinweis' }, x.domain || '–')), h('td', null, x.installiert ? h('span', { class: 'badge gruen' }, 'installiert') : h('span', { class: 'badge' }, 'nicht installiert')),
              h('td', { class: 'zahl' }, h('div', { class: 'zeile', style: { justifyContent: 'flex-end' } },
                M.aktion('Duplizieren', async function () {
                  var w = await M.formDialog('„' + x.name + '“ duplizieren', [{ key: 'name', label: 'Name', pflicht: true, wert: x.name + ' 2' }, { key: 'domain', label: 'Domain', pflicht: true }], 'Duplizieren', h('p', { class: 'hinweis' }, 'Übernimmt Design, Seiten, Kopf & Fuß und Sponsoren als Startpunkt. Zugänge, Events und Meldungen nicht – die gehören zur jeweiligen Website.'));
                  if (!w) return;
                  await M.k('projekt.duplizieren', x.id, w); S.info = await M.k('app.info'); zeichne(); M.toast('Projekt angelegt – oben links wechseln.');
                }, 'klein'),
                M.aktion('Entfernen', async function () {
                  if (!await M.frage('Projekt „' + x.name + '“ aus dem Manager entfernen?', 'Die Website selbst bleibt online und unverändert. Das Projekt (mit Schlüsseln!) wandert in den Papierkorb-Ordner des Managers. Vorher Schlüssel sichern!', 'Entfernen', true)) return;
                  await M.k('projekt.loeschen', x.id); location.reload();
                }, 'klein gefahr')))); }))),
          h('div', { class: 'zeile', style: { marginTop: '12px' } }, M.knopf('Neues Projekt', M.neuesProjekt, 'primaer', 'plus'))));
        inhalt.appendChild(h('div', { class: 'karte' }, h('h2', null, 'Daten des Managers'),
          h('p', { class: 'hinweis' }, 'Projekte, Entwürfe, Flyer und eigene Vorlagen liegen in ', h('code', null, S.info.userData), '. Die .exe selbst enthält keine Daten.'),
          M.knopf('Ordner öffnen', function () { M.k('app.ordnerZeigen', 'daten'); }, '', 'extern')));
      }

      zeichne();
    },
  };
})();
