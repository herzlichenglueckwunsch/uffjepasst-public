'use strict';
// Test des Manager-Kerns ohne Oberfläche: echte FTP-Installation auf einen
// lokalen FTP-Server, PHP-Testserver auf demselben Ordner, dann Veröffentlichen,
// Medien, Code-Update, Domainwechsel, Sicherung, Manager-Update hochladen.
//   node tools/tests/manager-core.test.js
const fs = require('fs');
const os = require('os');
const path = require('path');
const net = require('net');
const cp = require('child_process');
const { spawn } = cp;
const { protokoll, phpExe, phpArgs, ROOT } = require('./lib');

function freePort() {
  return new Promise((resolve) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => resolve(p)); }); });
}

(async () => {
  const P = protokoll('Manager-Kern');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sis2-core-'));
  const ftpRoot = path.join(tmp, 'ftp');
  const web = path.join(ftpRoot, 'public_html');
  fs.mkdirSync(web, { recursive: true });
  cp.execFileSync(process.execPath, [path.join(ROOT, 'tools', 'prepare-bundle.js')], { stdio: 'ignore' });

  // FTP-Server
  const FtpSrv = require('./ftp/node_modules/ftp-srv');
  const ftpPort = await freePort();
  const pasv = 31000 + Math.floor(Math.random() * 2000);
  const ftp = new FtpSrv({ url: 'ftp://127.0.0.1:' + ftpPort, pasv_url: '127.0.0.1', pasv_min: pasv, pasv_max: pasv + 100, anonymous: false, greeting: 'test', log: { info() {}, debug() {}, trace() {}, warn() {}, error() {}, child() { return this; } } });
  ftp.on('login', ({ username, password }, resolve, reject) => (username === 'test' && password === 'geheim' ? resolve({ root: ftpRoot }) : reject(new Error('nein'))));
  await ftp.listen();

  // PHP auf dem FTP-Ordner
  const phpPort = await freePort();
  const base = 'http://127.0.0.1:' + phpPort;
  const phpLog = [];
  const php = spawn(phpExe(), [...phpArgs(), '-S', '127.0.0.1:' + phpPort, '-t', web, path.join(__dirname, 'dev-router.php')], { cwd: web });
  php.stderr.on('data', (d) => phpLog.push(String(d)));
  await new Promise((r) => setTimeout(r, 600));

  const userData = path.join(tmp, 'userdata');
  const events = [];
  const ctx = {
    app: { getPath: () => tmp }, dialog: { showOpenDialog: async () => ({ canceled: false, filePaths: [path.join(tmp, 'sicherung')] }), showSaveDialog: async (_w, o) => ({ canceled: false, filePath: path.join(tmp, path.basename(o.defaultPath)) }) },
    shell: {}, safeStorage: null, nativeImage: null, BrowserWindow: null, require: (m) => require(path.join(ROOT, 'manager', 'node_modules', m)),
    win: () => null, emit: (c, d) => events.push([c, d]),
    paths: { userData, bundle: path.join(ROOT, 'manager', 'bundle') },
    versions: { shell: '2.0.0', bundle: '2.0.0', bundleSource: 'eingebaut', electron: '-' },
    updater: { state: () => ({}), check: async () => ({}), relaunch() {}, url: () => '' },
  };
  fs.mkdirSync(path.join(tmp, 'sicherung'), { recursive: true });
  const k = require(path.join(ROOT, 'manager', 'bundle', 'core', 'index.js'))(ctx);
  const get = async (pfad, init) => { const r = await fetch(base + pfad, init); return { status: r.status, text: await r.text(), headers: r.headers }; };

  try {
    P.abschnitt('Projekte');
    const p1 = k['projekt.anlegen']({ name: 'safe space for all', domain: 'safespaceforall.de', kontaktEmail: 'hallo@safespaceforall.de' });
    P.check('Projekt angelegt', p1.id === 'safespaceforall-de', p1.id);
    const p2 = k['projekt.anlegen']({ name: 'sicher is sicher', domain: 'sicherissicher.de', preset: 'plakat' });
    P.check('Zweites Projekt daneben', k['projekt.liste']().length === 2);
    const voll = k['projekt.get'](p1.id);
    P.check('Standardseiten erzeugt (7 inkl. AV-Vertrag)', voll.entwurf.seiten.length === 7, voll.entwurf.seiten.map((s) => s.slug));
    P.check('Projekte haben getrennte Designs', k['projekt.get'](p2.id).entwurf.design.preset === 'plakat' && voll.entwurf.design.preset === 'nacht');
    P.check('Neues Projekt: alles offen', voll.offen.length === 7, voll.offen);
    const dup = k['projekt.duplizieren'](p2.id, { name: 'Kopie', domain: 'beispiel.de' });
    P.check('Projekt duplizieren übernimmt Design', k['projekt.get'](dup.id).entwurf.design.preset === 'plakat');
    k['projekt.loeschen'](dup.id);
    P.check('Löschen verschiebt in Papierkorb', k['projekt.liste']().length === 2 && fs.existsSync(path.join(userData, 'papierkorb')));

    P.abschnitt('FTP + Installation');
    k['projekt.speichern'](p1.id, { ftp: { host: '127.0.0.1', port: ftpPort, user: 'test', pfad: 'public_html', secure: 'aus' }, ftpPass: 'geheim', baseUrl: base });
    let falsch = null;
    try { await k['site.ftpTesten'](p1.id, 'falsch'); } catch (e) { falsch = e.message; }
    P.check('Falsches FTP-Passwort verständlich gemeldet', falsch && /abgelehnt|FTP/.test(falsch), falsch);
    const t = await k['site.ftpTesten'](p1.id);
    P.check('FTP-Verbindung', t.ok && t.installiert === false, t);
    const inst = await k['site.installieren'](p1.id, { inhaber: { username: 'inhaber', password: 'sehr-geheim-123', name: 'Bene' } });
    P.check('Installation erfolgreich', inst.ok, inst.pruefung && inst.pruefung.punkte.filter((x) => !x.ok));
    P.check('Alle Prüfpunkte grün', inst.pruefung.punkte.every((x) => x.ok), inst.pruefung.punkte);
    P.check('Inhaber-Zugang angelegt', inst.schritte.some((s) => /Inhaber/.test(s)), inst);
    P.check('config.php liegt auf dem Server', fs.existsSync(path.join(web, '_data', 'config.php')));
    P.check('Fortschritt gemeldet', events.filter((e) => e[0] === 'fortschritt').length > 5);
    P.check('Schlüssel lokal gespeichert', k['projekt.get'](p1.id).hatSchluessel);
    const ping = await k['api'](p1.id, 'GET', '/ping');
    P.check('API über Projekt-Schlüssel', ping.ok && ping.accounts === 1, ping);

    P.abschnitt('Web-Admin-Zugang');
    const login = await fetch(base + '/team/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: 'inhaber', password: 'sehr-geheim-123' }) });
    P.check('Inhaber kann sich unter /team anmelden', login.status === 200, login.status);

    P.abschnitt('Veröffentlichen');
    const vor = await get('/');
    P.check('Vorher: Ersatz-Startseite', vor.status === 200 && /Diese Seite wird gerade eingerichtet|Event-Code/.test(vor.text));
    const pub = await k['veroeffentlichen'](p1.id);
    P.check('Alle Teile veröffentlicht', pub.ok && pub.teile.length === 7, pub);
    P.check('Danach nichts mehr offen', k['projekt.get'](p1.id).offen.length === 0, k['projekt.get'](p1.id).offen);
    const start = await get('/');
    P.check('Startseite aus Bausteinen', /So funktioniert es/.test(start.text) && /code-form/.test(start.text));
    P.check('Kopf mit Navigation aus dem Manager', /site-nav[^>]*>.*Info.*Kontakt/s.test(start.text));
    P.check('Fuß mit Rechtslinks und IP-Satz', /Datenschutz/.test(start.text) && /Wir speichern keine IP-Adressen/.test(start.text));
    const info = await get('/info');
    P.check('/info Präsentationsseite', /Pakete/.test(info.text) && /Häufige Fragen/.test(info.text));
    const ds = await get('/datenschutz');
    P.check('Datenschutz mit Hoster-Hinweis', /Hostinger/.test(ds.text) && /noindex/.test(ds.text));
    const imp = await get('/impressum');
    P.check('Impressum markiert fehlende Angaben', /\[\[Name \/ Verein\]\]/.test(imp.text));
    const theme = await get('/theme.css');
    P.check('Design-CSS veröffentlicht', /Bricolage Grotesque/.test(theme.text) && /--accent:#22b573/.test(theme.text));
    P.check('Startseite ohne Inline-Stile (CSP)', !/style="/.test(start.text));

    // Entwurf ändern -> offen -> veröffentlichen
    const e = k['projekt.get'](p1.id).entwurf;
    e.design.colors.accent = '#ff00aa';
    let r = k['entwurf.speichern'](p1.id, 'design', e.design);
    P.check('Änderung wird als offen erkannt', r.offen.join() === 'design', r.offen);
    P.check('Schließen warnt bei offenen Änderungen', k.__beforeClose() === false);
    await k['veroeffentlichen'](p1.id);
    P.check('Neue Akzentfarbe live', /--accent:#ff00aa/.test((await get('/theme.css')).text));
    const seiten = e.seiten.concat([{ slug: 'presse', title: 'Presse', kind: 'custom', blocks: [{ typ: 'text', titel: 'Presse', text: 'Hallo **Presse**' }], css: '.blk-text h1{letter-spacing:.1em}', meta: {}, published: true }]);
    k['entwurf.speichern'](p1.id, 'seiten', seiten);
    await k['veroeffentlichen'](p1.id);
    const presse = await get('/presse');
    P.check('Neue Seite mit eigenem CSS', /<strong>Presse<\/strong>/.test(presse.text) && /\/pcss\/presse\.css/.test(presse.text));
    k['entwurf.speichern'](p1.id, 'seiten', seiten.filter((s) => s.slug !== 'presse'));
    await k['veroeffentlichen'](p1.id);
    P.check('Entfernte Seite wird auf dem Server gelöscht', (await get('/presse')).status === 404);

    P.abschnitt('uffjepasst-Stil');
    const uffStart = k['entwurf.standardseiten'](p1.id, '', 'uffjepasst')[0];
    const typen = uffStart.blocks.map((b) => b.typ);
    P.check('Vorlage mit Laufband und Zahlen', typen.includes('laufband') && typen.includes('zahlen') && uffStart.blocks[0].sticker, typen);
    const ohneStart = e.seiten.filter((s) => s.slug !== '');
    k['entwurf.speichern'](p1.id, 'seiten', [Object.assign({}, e.seiten.find((s) => s.slug === ''), { blocks: uffStart.blocks.concat([{ typ: 'grafik', kippen: true, schatten: true, breite: 'schmal' }]) })].concat(ohneStart));
    await k['veroeffentlichen'](p1.id);
    const uff = await get('/');
    P.check('Laufband, Sticker, Zahlen, Grafik gerendert', /blk-laufband schraeg/.test(uff.text) && /class="sticker"/.test(uff.text) && /class="zahl"/.test(uff.text) && /blk-grafik breite-schmal kippen hart/.test(uff.text), uff.text.length);
    P.check('Laufband-Text für Screenreader einmal lesbar', /class="sr-only">Uffjepasst aufeinander/.test(uff.text) && /aria-hidden="true"/.test(uff.text));
    P.check('uffjepasst-Start ohne Inline-Stile (CSP)', !/style="/.test(uff.text));
    const motiv = await get('/assets/art/uffjepasst-motiv.svg');
    P.check('Motiv wird ausgeliefert', motiv.status === 200 && /<svg/.test(motiv.text), motiv.status);
    k['entwurf.speichern'](p1.id, 'seiten', e.seiten);
    await k['veroeffentlichen'](p1.id);

    P.abschnitt('Medien');
    const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
    const m = await k['medien.hochladen'](p1.id, { dataUrl: png, name: 'logo.png', kind: 'logo' });
    P.check('Bild hochgeladen', m.ok && /^\/assets\/media\/logo-/.test(m.url), m);
    P.check('Bild abrufbar', (await get(m.url)).status === 200);
    const svg = await k['medien.hochladen'](p1.id, { text: '<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><script>alert(1)</script><rect width="10" height="10"/></svg>', name: 'icon.svg' });
    const svgText = (await get(svg.url)).text;
    P.check('SVG wird entschärft', !/script|onload/i.test(svgText), svgText);
    k['entwurf.speichern'](p1.id, 'icons', { svg: svg.url, png32: m.url, apple: m.url });
    await k['veroeffentlichen'](p1.id, ['icons']);
    P.check('Favicon aus dem Manager eingebunden', (await get('/')).text.includes(svg.url));

    P.abschnitt('Code-Update');
    const vgl = k['site.codeVergleich'](p1.id);
    P.check('Nach Installation: nichts zu aktualisieren', vgl.geaendert === 0, vgl);
    const proj = k['projekt.get'](p1.id);
    proj.codeStand.hashes['robots.txt'] = 'alt';
    proj.codeStand.hashes['alt-datei.txt'] = 'weg';
    fs.writeFileSync(path.join(web, 'alt-datei.txt'), 'x');
    fs.writeFileSync(path.join(web, 'robots.txt'), 'veraltet');
    fs.writeFileSync(path.join(userData, 'projekte', p1.id, 'projekt.json'), JSON.stringify(proj));
    const upd = await k['site.codeAktualisieren'](p1.id);
    P.check('Nur Geändertes hochgeladen', upd.hochgeladen === 1 && upd.geloescht === 1, upd);
    P.check('Datei aktualisiert, alte gelöscht', /Disallow: \/team/.test(fs.readFileSync(path.join(web, 'robots.txt'), 'utf8')) && !fs.existsSync(path.join(web, 'alt-datei.txt')));
    P.check('Daten bleiben unangetastet', fs.existsSync(path.join(web, '_data', 'sis.sqlite')) && fs.existsSync(path.join(web, 'assets', 'media', path.basename(m.url))));
    const nochmal = await k['site.installieren'](p1.id, {});
    P.check('Erneutes Installieren behält Schlüssel und Daten', nochmal.ok && nochmal.schritte.some((s) => /Bestehende/.test(s)) && (await k['api'](p1.id, 'GET', '/ping')).accounts === 1, nochmal);

    P.abschnitt('Domain wechseln');
    const neu = 'http://localhost:' + phpPort;
    const dw = await k['site.domainWechseln'](p1.id, neu);
    P.check('Domainwechsel schreibt neue Adresse', dw.ok && /localhost/.test(fs.readFileSync(path.join(web, '_data', 'config.php'), 'utf8')), dw.punkte && dw.punkte.filter((x) => !x.ok));
    P.check('Projekt kennt neue Adresse', k['projekt.get'](p1.id).baseUrl === neu);

    P.abschnitt('Sicherung');
    const sich = await k['sicherung.erstellen'](p1.id);
    P.check('Sicherung mit Datenbank und Schlüssel', sich && fs.existsSync(path.join(sich.ordner, 'datenbank.sqlite')) && fs.existsSync(path.join(sich.ordner, 'schluessel.json')), sich);
    const sch = JSON.parse(fs.readFileSync(path.join(sich.ordner, 'schluessel.json'), 'utf8'));
    P.check('Sicherung ohne FTP-Passwort', !sch.schluessel.ftpPass && !!sch.schluessel.encKey);

    P.abschnitt('Manager-Update über die Website');
    // Ohne privaten Update-Schlüssel (z. B. auf GitHub oder bei Kolleg*innen) lässt sich kein Paket signieren
    if (!fs.existsSync(path.join(ROOT, 'tools', 'schluessel', 'update-privat.pem'))) {
      console.log('    – übersprungen: tools/schluessel/update-privat.pem fehlt (nur beim Herausgeber vorhanden)');
    } else {
      const relOut = path.join(tmp, 'release');
      const bundleJson = fs.readFileSync(path.join(ROOT, 'manager', 'bundle', 'bundle.json'));
      cp.execFileSync(process.execPath, [path.join(ROOT, 'tools', 'release.js')], { env: { ...process.env, SIS_RELEASE_OUT: relOut }, stdio: 'ignore' });
      fs.writeFileSync(path.join(ROOT, 'manager', 'bundle', 'bundle.json'), bundleJson);
      const mu = await k['site.managerUpdateHochladen'](p1.id, relOut);
      P.check('Update-Paket hochgeladen', mu.ok && mu.dateien > 50, mu);
      const mf = await get('/manager/manifest.json');
      P.check('manifest.json öffentlich abrufbar', mf.status === 200 && JSON.parse(mf.text).version === JSON.parse(bundleJson).version);
      const bad = path.join(tmp, 'kaputt');
      fs.cpSync(relOut, bad, { recursive: true });
      fs.writeFileSync(path.join(bad, 'manifest.json'), fs.readFileSync(path.join(bad, 'manifest.json'), 'utf8').replace(/"version": ?"[^"]+"/, '"version":"9.9.9"'));
      let sigFehler = null;
      try { await k['site.managerUpdateHochladen'](p1.id, bad); } catch (e2) { sigFehler = e2.message; }
      P.check('Manipuliertes Paket wird abgelehnt', /Signatur/.test(sigFehler || ''), sigFehler);
    }
    P.check('Update-Quelle = erstes Projekt', JSON.parse(fs.readFileSync(path.join(userData, 'settings.json'), 'utf8')).updateUrl === 'https://safespaceforall.de/manager/');

    P.abschnitt('Neu in 2.2');
    P.check('Muster-AV-Vertrag als Seite', (await get('/avv')).text.includes('Auftragsverarbeitung') && /noindex/.test((await get('/avv')).text));
    const d22 = k['projekt.get'](p1.id).entwurf.design;
    d22.stil = { hintergrund: 'muster', muster: 'punkte', deko: 'band', akzent: 'balken', modus: 'auto', zweit: 'tag', einblenden: true };
    k['entwurf.speichern'](p1.id, 'design', d22);
    await k['veroeffentlichen'](p1.id, ['design']);
    const css22 = (await get('/theme.css')).text;
    P.check('Layout-Einstellungen im Website-CSS', /radial-gradient/.test(css22) && /repeating-linear-gradient\(-45deg/.test(css22) && /prefers-color-scheme:light/.test(css22) && /animation-timeline/.test(css22));
    // Zweiter Manager veröffentlicht dazwischen -> Warnung statt stillem Überschreiben
    await k['api'](p1.id, 'PUT', '/stand', { geraet: 'Laptop', teile: ['seiten'] });
    d22.colors.accent = '#123abc';
    k['entwurf.speichern'](p1.id, 'design', d22);
    let konflikt = null;
    try { await k['veroeffentlichen'](p1.id, ['design']); } catch (e4) { konflikt = e4.message; }
    P.check('Konflikt wird erkannt', /^KONFLIKT:/.test(konflikt || '') && JSON.parse(konflikt.slice(9)).geraet === 'Laptop', konflikt);
    await k['veroeffentlichen'](p1.id, ['design'], true);
    P.check('Bewusst überschreiben geht', /--accent:#123abc/.test((await get('/theme.css')).text));
    await k['veroeffentlichen'](p1.id, ['design']);
    P.check('Danach kein Konflikt mehr', true);

    P.abschnitt('Eigene Schriften');
    const quelle = path.join(ROOT, 'website', 'assets', 'fonts', 'inter-400.woff2');
    const eig = k['schriften.hinzufuegen']({ pfad: quelle, name: 'Meine Hand', gewicht: 400, kategorie: 'hand' });
    P.check('Schrift hinzugefügt', eig.id === 'eigen-meine-hand' && k['schriften.liste']().length === 1);
    let falscheSchrift = null;
    try { k['schriften.hinzufuegen']({ pfad: path.join(ROOT, 'website', 'robots.txt'), name: 'Kaputt' }); } catch (e3) { falscheSchrift = e3.message; }
    P.check('Keine Schriftdatei wird abgelehnt', /keine Schriftdatei/.test(falscheSchrift || ''), falscheSchrift);
    P.check('Eigene Schrift im Katalog des Managers', k['app.info']().katalog.schriften.some((s) => s.id === 'eigen-meine-hand' && /^file:/.test(s.dateien[400])));
    const des = k['projekt.get'](p1.id).entwurf.design;
    des.fonts.head = 'eigen-meine-hand';
    k['entwurf.speichern'](p1.id, 'design', des);
    await k['veroeffentlichen'](p1.id, ['design']);
    const tcss = (await get('/theme.css')).text;
    const fUrl = (tcss.match(/url\("(\/assets\/media\/[^"]+\.woff2)"\)/) || [])[1];
    P.check('Theme lädt eigene Schrift von der Website', /font-family:"Meine Hand"/.test(tcss) && !!fUrl, tcss.slice(0, 300));
    const fr = fUrl ? await fetch(base + fUrl) : null;
    P.check('Schriftdatei auf der Website abrufbar', fr && fr.status === 200 && Buffer.from(await fr.arrayBuffer()).subarray(0, 4).toString() === 'wOF2');
    const vorher = k['projekt.get'](p1.id).schriftUploads;
    await k['veroeffentlichen'](p1.id, ['design']);
    P.check('Schrift wird nur einmal hochgeladen', JSON.stringify(k['projekt.get'](p1.id).schriftUploads) === JSON.stringify(vorher));
    P.check('Eigene Schrift im Flyer-Export eingebettet', /Meine Hand.*data:font\/woff2;base64/.test(k['schriften.eingebettet'](['eigen-meine-hand'])));

    P.abschnitt('Vorschau');
    const html = k['vorschau.seite'](p1.id, 'info');
    P.check('Vorschau-Dokument mit Theme und Seite', /<style>/.test(html) && /Pakete/.test(html) && /font-face/.test(html));
  } catch (e) {
    P.check('Unerwarteter Fehler', false, e.stack);
  } finally {
    const erg = P.ende();
    const fehlerLog = phpLog.join('').split('\n').filter((z) => /Fatal|Warning|Notice|Deprecated/.test(z));
    if (fehlerLog.length) console.log('\nPHP-Meldungen:\n' + fehlerLog.slice(0, 20).join('\n'));
    php.kill(); await ftp.close();
    setTimeout(() => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch { /* egal */ } process.exit(erg.bad ? 1 : 0); }, 300);
  }
})();
