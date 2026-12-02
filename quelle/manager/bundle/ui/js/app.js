/* Rahmen: Projektwahl, Navigation, Kopfzeile, Live-Zähler, Start. */
(function () {
  'use strict';
  var M = window.M, h = M.h, S = M.S;

  var NAV = [
    ['Betrieb', [['uebersicht', 'Übersicht', 'start'], ['events', 'Events', 'event'], ['meldungen', 'Meldungen', 'meldung'], ['flyer', 'Flyer & QR', 'flyer']]],
    ['Website', [['seiten', 'Seiten', 'seiten'], ['design', 'Design', 'design'], ['einnahmen', 'Einnahmen', 'einnahmen'], ['statistik', 'Statistik', 'statistik']]],
    ['Einrichtung', [['team', 'Team & Alarm', 'team'], ['system', 'System', 'system']]],
  ];
  var TEIL_NAMEN = { site: 'Name', seo: 'Suchmaschinen', design: 'Design', layout: 'Kopf & Fuß', icons: 'Favicon', seiten: 'Seiten', sponsoren: 'Sponsoren' };

  /* ------------------------------------------------ Projektwahl */
  function projektFarbe(p) { return p.farbe || (p.id.indexOf('sicher') === 0 ? '#93278f' : '#22b573'); }
  function zeichneProjektwahl() {
    var box = M.leeren(document.getElementById('projektwahl'));
    var p = S.projekt;
    if (!p) { box.appendChild(h('div', { class: 'hinweis' }, 'Noch kein Projekt')); return; }
    var knopf = h('button', { class: 'projekt-knopf', title: 'Projekt wechseln', onclick: oeffneMenue },
      h('span', { class: 'punkt', style: { background: projektFarbe(p) } }, (p.name || '?').slice(0, 1).toUpperCase()),
      h('span', null, h('span', { class: 'name' }, p.name), h('span', { class: 'domain' }, p.domain || 'keine Domain')),
      h('span', { class: 'pfeil' }, M.icon('pfeil')));
    box.appendChild(knopf);
  }
  function oeffneMenue(ev) {
    ev.stopPropagation();
    var alt = document.querySelector('.projekt-menue');
    if (alt) { alt.remove(); return; }
    var m = h('div', { class: 'projekt-menue' },
      S.info.projekte.map(function (p) {
        return h('button', { class: 'eintrag' + (S.projekt && p.id === S.projekt.id ? ' aktiv' : ''), onclick: function () { m.remove(); wechsle(p.id); } },
          h('span', { class: 'punkt', style: { width: '10px', height: '10px', borderRadius: '50%', background: projektFarbe(p), flex: 'none' } }),
          h('span', null, h('b', null, p.name), h('br'), h('small', { class: 'hinweis' }, p.domain || '–')),
          p.offen.length ? h('span', { class: 'badge gelb', style: { marginLeft: 'auto' }, title: 'nicht veröffentlichte Änderungen' }, p.offen.length) : null);
      }),
      h('hr'),
      h('button', { class: 'eintrag', onclick: function () { m.remove(); M.neuesProjekt(); } }, M.icon('plus'), 'Neues Projekt (weitere Domain) …'));
    document.body.appendChild(m);
    setTimeout(function () { document.addEventListener('click', function weg(e) { if (!m.contains(e.target)) { m.remove(); document.removeEventListener('click', weg); } }); });
  }
  M.neuesProjekt = async function () {
    var w = await M.formDialog('Neues Projekt', [
      { key: 'name', label: 'Name', wert: '', platzhalter: 'z. B. sicher is sicher', pflicht: true },
      { key: 'domain', label: 'Domain', wert: '', platzhalter: 'uffjepasst.de', hilfe: 'Ohne https://. Lässt sich bis zur Installation ändern.', pflicht: true },
      { key: 'kontaktEmail', label: 'Kontakt-E-Mail', opt: 'für Impressum & Datenschutz', art: 'email' },
      { key: 'preset', label: 'Startdesign', art: 'select', wert: 'uffjepasst', optionen: Object.keys(S.info.presets).map(function (k) { return [k, S.info.presets[k].name]; }) },
      { key: 'farbe', label: 'Farbe im Manager', art: 'color', wert: '#ffd23f', hilfe: 'Damit du die Projekte nicht verwechselst.' },
    ], 'Anlegen', h('p', { class: 'hinweis' }, 'Jedes Projekt ist eine eigene Website mit eigenem Design, eigenen Seiten, Events und Zugängen. Du wechselst oben links.'));
    if (!w) return;
    var p = await M.k('projekt.anlegen', w);
    await ladeInfo();
    await wechsle(p.id);
    M.zeige('system');
    M.toast('Projekt angelegt. Als Nächstes: Website installieren.');
  };

  async function ladeInfo() { S.info = await M.k('app.info'); return S.info; }
  async function wechsle(id) {
    S.projekt = id ? await M.k('projekt.get', id) : null;
    S.status = null;
    if (id) M.k('projekt.aktiv', id);
    document.title = 'uffjepasst Manager · ' + (S.projekt ? S.projekt.name : '');
    zeichneProjektwahl();
    zeichneNav();
    M.zeigeOffen();
    M.zeige(S.tab || 'uebersicht');
    S.offline = null;
    pruefeStatus();
    hinweiseLaden();
  }
  M.projektNeuLaden = async function () { await ladeInfo(); S.projekt = await M.k('projekt.get', S.projekt.id); zeichneProjektwahl(); M.zeigeOffen(); hinweiseLaden(); };

  /* ------------------------------------------------ Navigation */
  function zeichneNav() {
    var nav = M.leeren(document.getElementById('nav'));
    NAV.forEach(function (g) {
      nav.appendChild(h('div', { class: 'gruppe' }, g[0]));
      g[1].forEach(function (e) {
        var badge = h('span', { class: 'badge', id: 'badge-' + e[0], style: { display: 'none' } });
        nav.appendChild(h('button', { class: S.tab === e[0] ? 'aktiv' : '', dataset: { tab: e[0] }, onclick: function () { M.zeige(e[0]); } }, M.icon(e[2]), e[1], badge));
      });
    });
    zeigeBadges();
  }
  var aktuelleView = null;
  M.zeige = async function (tab, opts) {
    if (aktuelleView && aktuelleView.verlassen) { try { aktuelleView.verlassen(); } catch (e) { console.error(e); } }
    S.tab = tab;
    Array.prototype.forEach.call(document.querySelectorAll('#nav button'), function (b) { b.classList.toggle('aktiv', b.dataset.tab === tab); });
    // Frische Fläche: Antworten, die noch für den vorigen Bereich unterwegs sind,
    // landen so im alten (nicht mehr sichtbaren) Element statt im neuen Bereich.
    var altInhalt = document.getElementById('inhalt');
    var inhalt = altInhalt.cloneNode(false);
    altInhalt.replaceWith(inhalt);
    inhalt.className = '';
    M.kopf('', '');
    if (!S.projekt) { willkommen(inhalt); return; }
    var v = M.views[tab];
    aktuelleView = v;
    if (!v) { inhalt.appendChild(h('p', null, 'Bereich fehlt: ' + tab)); return; }
    try { await v.render(inhalt, opts || {}); } catch (e) { M.fehler(e); inhalt.appendChild(h('div', { class: 'hinweis-box gefahr' }, String(e.message || e))); }
  };
  M.kopf = function (titel, unter, aktionen) {
    var t = M.leeren(document.getElementById('kopf-titel'));
    t.appendChild(h('h1', null, titel));
    if (unter) t.appendChild(h('span', { class: 'unter' }, unter));
    var a = M.leeren(document.getElementById('kopf-aktionen'));
    (aktionen || []).forEach(function (x) { if (x) a.appendChild(x); });
  };
  /* Hinweis, wenn die Website (noch) nicht verbunden ist */
  M.nichtVerbunden = function (box) {
    box.appendChild(h('div', { class: 'leer' }, h('h3', null, 'Diese Website ist noch nicht verbunden'),
      h('p', null, 'Live-Daten (Events, Meldungen, Statistik, Zugänge) gibt es, sobald die Website installiert ist oder der Manager-Schlüssel eingespielt wurde.'),
      M.knopf('Zu System → Installation', function () { M.zeige('system'); }, 'primaer')));
  };

  /* ------------------------------------------------ Veröffentlichen */
  M.zeigeOffen = function () {
    var f = M.leeren(document.getElementById('leiste-fuss'));
    if (!S.projekt) return;
    var offen = S.projekt.offen || [];
    if (offen.length) {
      f.appendChild(h('div', { class: 'offen-hinweis', title: offen.map(function (t) { return TEIL_NAMEN[t] || t; }).join(', ') }, h('span', { class: 'punkt' }),
        h('span', null, offen.length === 1 ? '1 Änderung nicht veröffentlicht' : offen.length + ' Änderungen nicht veröffentlicht', h('br'), h('small', { class: 'hinweis' }, offen.map(function (t) { return TEIL_NAMEN[t] || t; }).join(', ')))));
      var b = M.aktion('Veröffentlichen', async function () {
        if (!M.online()) { M.toast('Erst die Website installieren (System).', 'warn'); return; }
        if (!await M.veroeffentlichen()) return;
        await M.projektNeuLaden();
        M.toast('Veröffentlicht – die Website ist auf dem neuen Stand.');
        if (aktuelleView && aktuelleView.nachVeroeffentlichen) aktuelleView.nachVeroeffentlichen();
      }, 'primaer', 'upload');
      b.style.width = '100%';
      f.appendChild(b);
    } else {
      f.appendChild(h('div', { class: 'offen-hinweis ok' }, h('span', { class: 'punkt' }), 'Website ist auf dem neuesten Stand'));
    }
    var v = S.info.versions;
    f.appendChild(h('div', { class: 'version' }, 'Manager ' + v.bundle + (v.bundleSource === 'update' ? ' (Update)' : '') + ' · Hülle ' + v.shell));
  };

  /* Veröffentlichen mit Schutz vor gegenseitigem Überschreiben (mehrere Manager) */
  M.veroeffentlichen = async function (teile) {
    try {
      await M.k('veroeffentlichen', S.projekt.id, teile || null, false);
      return true;
    } catch (e) {
      var m = String(e.message || e);
      if (m.indexOf('KONFLIKT:') !== 0) throw e;
      var k = JSON.parse(m.slice(9));
      var w = await M.dialog({ titel: 'Jemand anderes hat zwischendurch veröffentlicht', inhalt: [
        h('p', null, 'Am ' + M.datum(k.am) + (k.geraet ? ' vom Rechner „' + k.geraet + '“' : '') + (k.teile && k.teile.length ? ' (' + k.teile.join(', ') + ')' : '') + '.'),
        h('p', { class: 'hinweis' }, 'Wenn du jetzt veröffentlichst, überschreibst du diese Änderungen mit deinem Stand. Alternativ holst du dir zuerst den Stand der Website und arbeitest darauf weiter.')],
        knoepfe: [{ text: 'Abbrechen', art: 'leise', wert: null }, { text: 'Stand der Website holen', wert: 'holen' }, { text: 'Trotzdem überschreiben', art: 'gefahr', wert: 'los' }] });
      if (w === 'los') { await M.k('veroeffentlichen', S.projekt.id, teile || null, true); return true; }
      if (w === 'holen') {
        for (var t of ['site', 'seo', 'design', 'layout', 'icons', 'seiten', 'sponsoren']) { try { await M.k('entwurf.verwerfen', S.projekt.id, t); } catch (x) { /* Teil fehlt auf dem Server */ } }
        await M.projektNeuLaden(); M.zeige(S.tab); M.toast('Stand der Website übernommen. Deine Änderungen daran neu machen und dann veröffentlichen.', '', 9000);
      }
      return false;
    }
  };

  /* Hinweisleiste: Website weg, Code veraltet, Sicherung fällig */
  var codeVergleich = null;
  M.zeigeHinweise = function () {
    var box = document.getElementById('hinweise');
    if (!box) return;
    M.leeren(box);
    var p = S.projekt;
    if (!p) return;
    var add = function (art, text, knopf) { box.appendChild(h('div', { class: 'hinweisleiste ' + art }, h('span', null, text), knopf || null)); };
    if (M.online() && S.offline) add('gefahr', 'Die Website antwortet gerade nicht (' + S.offline + '). Während eines Events: sofort prüfen – Meldungen und Notrufe kommen sonst nicht an.', M.knopf('Prüfen', function () { M.zeige('system'); }, 'klein'));
    if (M.online() && codeVergleich && codeVergleich.geaendert > 0) add('warn', 'Auf der Website läuft noch älterer Programmcode (' + codeVergleich.geaendert + ' Dateien neuer).', M.knopf('Aktualisieren …', function () { M.zeige('system'); }, 'klein'));
    var tage = p.letzteSicherung ? (Date.now() - new Date(p.letzteSicherung).getTime()) / 864e5 : null;
    if (p.installiert && (tage === null || tage > 30)) add('info', tage === null ? 'Von dieser Website gibt es noch keine Sicherung.' : 'Die letzte Sicherung ist ' + Math.floor(tage) + ' Tage alt.', M.knopf('Sicherung erstellen', function () { M.zeige('system'); }, 'klein'));
  };
  async function hinweiseLaden() {
    codeVergleich = null;
    if (S.projekt && S.projekt.installiert) { try { codeVergleich = await M.k('site.codeVergleich', S.projekt.id); } catch (e) { /* egal */ } }
    M.zeigeHinweise();
  }

  /* ------------------------------------------------ Live-Zähler */
  var letzteNotfaelle = null;
  async function pruefeStatus() {
    if (!S.projekt || !M.online()) { zeigeBadges(); return; }
    var id = S.projekt.id;
    try {
      var st = await M.api('GET', '/status');
      if (!S.projekt || S.projekt.id !== id) return;
      S.status = st;
      var n = st.zahlen.notfaelle_offen;
      if (letzteNotfaelle !== null && n > letzteNotfaelle) {
        try { new Notification('NOTFALL – ' + S.projekt.name, { body: 'Ein neuer Notruf ist eingegangen.', requireInteraction: true }); } catch (e) { /* egal */ }
        M.toast('Neuer Notruf eingegangen!', 'fehler', 15000);
      }
      letzteNotfaelle = n;
      S.offline = null;
    } catch (e) {
      if (!S.offline) { try { new Notification('Website nicht erreichbar – ' + S.projekt.name, { body: 'Meldungen und Notrufe kommen gerade evtl. nicht an. Bitte prüfen.' }); } catch (x) { /* egal */ } }
      S.status = null; S.offline = String(e.message || e).replace(/^Website nicht erreichbar \(([^)]*)\).*$/, '$1').slice(0, 60); }
    zeigeBadges();
    M.zeigeHinweise();
  }
  M.pruefeStatus = pruefeStatus;
  function zeigeBadges() {
    var b = document.getElementById('badge-meldungen');
    if (!b) return;
    var z = S.status && S.status.zahlen;
    if (z && (z.meldungen_offen || z.antworten_ungelesen)) {
      b.style.display = '';
      b.textContent = z.meldungen_offen + (z.antworten_ungelesen ? ' · ' + z.antworten_ungelesen + '✉' : '');
      b.className = 'badge ' + (z.notfaelle_offen ? 'rot' : 'gelb');
    } else b.style.display = 'none';
  }
  setInterval(pruefeStatus, 45000);

  /* ------------------------------------------------ Willkommen */
  function willkommen(box) {
    M.kopf('Willkommen', '');
    box.appendChild(h('div', { class: 'willkommen' },
      h('img', { class: 'logo', src: 'assets/logo.svg', alt: '' }),
      h('h1', null, 'uffjepasst Manager'),
      h('p', { class: 'hinweis' }, 'Ein Programm für deine Websites (z. B. uffjepasst.de, safespaceforall.de, sicherissicher.de). Jede ist ein eigenes Projekt.'),
      h('ol', { class: 'schritte-liste' },
        h('li', null, h('div', null, h('b', null, 'Projekt anlegen'), h('br'), h('span', { class: 'hinweis' }, 'Name und Domain – Design und Standardseiten sind sofort da.'))),
        h('li', null, h('div', null, h('b', null, 'Website installieren'), h('br'), h('span', { class: 'hinweis' }, 'FTP-Zugang von Hostinger eintragen, der Manager erledigt den Rest.'))),
        h('li', null, h('div', null, h('b', null, 'Event anlegen und QR-Codes drucken'), h('br'), h('span', { class: 'hinweis' }, 'Jedes Event bekommt eigene Seite, eigenen Code und eigenes Team.')))),
      h('div', { class: 'zeile' },
        M.knopf('Erstes Projekt anlegen', M.neuesProjekt, 'primaer', 'plus'),
        M.aktion('Mit bestehender Website verbinden (Schlüssel-Datei)', async function () {
          var r = await M.k('schluessel.importieren', null);
          if (r) { await ladeInfo(); await wechsle(r.id); M.toast('Verbunden.'); }
        }, '', 'schluessel'))));
  }

  /* ------------------------------------------------ Fortschritt & Updates */
  window.k.on('fortschritt', function (d) { if (M.onFortschritt) M.onFortschritt(d); });
  window.k.on('update-state', function (st) {
    S.info.update = st;
    if (st.status === 'ready') {
      M.toast('Ein Manager-Update (' + st.latest + ') ist geladen. Wird beim nächsten Start aktiv.', '', 9000);
    }
    if (M.onUpdateState) M.onUpdateState(st);
  });

  document.addEventListener('keydown', function (e) {
    if ((e.ctrlKey || e.metaKey) && e.key === 's') { e.preventDefault(); M.toast('Entwürfe speichern automatisch. Zum Übernehmen auf die Website: Veröffentlichen.'); }
  });

  /* ------------------------------------------------ Start */
  (async function start() {
    try {
      await ladeInfo();
      var einst = S.info.settings || {};
      document.documentElement.dataset.theme = einst.darstellung || 'dunkel';
      var id = einst.aktiv && S.info.projekte.some(function (p) { return p.id === einst.aktiv; }) ? einst.aktiv : (S.info.projekte[0] && S.info.projekte[0].id);
      if (window.Notification && Notification.permission === 'default') Notification.requestPermission();
      await wechsle(id || null);
    } catch (e) { M.fehler(e); }
  })();
})();
