'use strict';
// Oberflächentest des Managers: echte lokale Website (PHP + FTP), Testdaten,
// dann Electron mit Testschritten starten. Jeder Schritt -> Bildschirmfoto.
//   node tools/tests/ui/run.js [schritte-datei]
// Bilder und log.txt landen in tools/tests/ui/ausgabe/ (oder SIS_UI_OUT).
const fs = require('fs');
const os = require('os');
const path = require('path');
const net = require('net');
const cp = require('child_process');
const { phpExe, phpArgs, ROOT } = require('../lib');

function freePort() { return new Promise((r) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); }); }
const warte = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const schritte = path.resolve(process.argv[2] || path.join(__dirname, 'schritte-alle.js'));
  const out = process.env.SIS_UI_OUT || path.join(__dirname, 'ausgabe');
  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(path.join(out, 'export'), { recursive: true });
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sis2-ui-'));
  const ftpRoot = path.join(tmp, 'ftp'), web = path.join(ftpRoot, 'public_html');
  fs.mkdirSync(web, { recursive: true });
  cp.execFileSync(process.execPath, [path.join(ROOT, 'tools', 'prepare-bundle.js')], { stdio: 'ignore' });

  const FtpSrv = require('../ftp/node_modules/ftp-srv');
  const ftpPort = await freePort(), pasv = 33000 + Math.floor(Math.random() * 2000);
  const still = { info() {}, debug() {}, trace() {}, warn() {}, error() {}, child() { return this; } };
  const ftp = new FtpSrv({ url: 'ftp://127.0.0.1:' + ftpPort, pasv_url: '127.0.0.1', pasv_min: pasv, pasv_max: pasv + 100, anonymous: false, log: still });
  ftp.on('login', ({ username, password }, ok, nein) => (username === 'test' && password === 'geheim' ? ok({ root: ftpRoot }) : nein(new Error('nein'))));
  await ftp.listen();
  const phpPort = await freePort(), base = 'http://127.0.0.1:' + phpPort;
  const php = cp.spawn(phpExe(), [...phpArgs(), '-S', '127.0.0.1:' + phpPort, '-t', web, path.join(__dirname, '..', 'dev-router.php')], { cwd: web });
  await warte(600);

  // Kern direkt benutzen, um den Zustand vorzubereiten
  const userData = path.join(tmp, 'userdata');
  const ctx = {
    app: { getPath: () => tmp }, dialog: {}, shell: {}, safeStorage: null, BrowserWindow: null,
    require: (m) => require(path.join(ROOT, 'manager', 'node_modules', m)), win: () => null, emit() {},
    paths: { userData, bundle: path.join(ROOT, 'manager', 'bundle') },
    versions: { shell: '2.0.0', bundle: '2.0.0', bundleSource: 'eingebaut', electron: '-' },
    updater: { state: () => ({}), check: async () => ({}), relaunch() {}, url: () => '' },
  };
  const k = require(path.join(ROOT, 'manager', 'bundle', 'core', 'index.js'))(ctx);
  const p1 = k['projekt.anlegen']({ name: 'safe space for all', domain: 'safespaceforall.de', kontaktEmail: 'hallo@safespaceforall.de', farbe: '#22b573' });
  k['projekt.anlegen']({ name: 'sicher is sicher', domain: 'sicherissicher.de', preset: 'plakat', farbe: '#93278f' });
  k['projekt.speichern'](p1.id, { ftp: { host: '127.0.0.1', port: ftpPort, user: 'test', pfad: 'public_html', secure: 'aus' }, ftpPass: 'geheim', baseUrl: base });
  const inst = await k['site.installieren'](p1.id, { inhaber: { username: 'inhaber', password: 'sehr-geheim-123' } });
  if (!inst.ok) { console.error('Installation fehlgeschlagen', JSON.stringify(inst.pruefung)); }
  await k['veroeffentlichen'](p1.id);
  const api = (m, pf, b) => k['api'](p1.id, m, pf, b);
  const ev1 = (await api('POST', '/events', { name: 'Sommerfest 2027', slug: 'sommerfest', venue: 'Stadtpark', starts_at: '2027-07-12T16:00', status: 'active' })).event;
  await api('POST', '/events', { name: 'Clubnacht Oktober', slug: 'clubnacht', status: 'active' });
  const kim = await api('POST', '/accounts', { username: 'kim', password: 'kim-passwort-1', display_name: 'Kim', role: 'crew', events: [ev1.id] });
  await api('POST', '/events/' + ev1.id + '/members', { name: 'Kim', phone: '+49 170 1234567', account_id: kim.id, duty: 'on' });
  await api('POST', '/events/' + ev1.id + '/members', { name: 'Alex', duty: 'off' });
  // Meldungen über die öffentliche Seite
  async function melde(slug, felder) {
    const t = await (await fetch(base + '/api/e/' + slug)).json();
    await warte(2100);
    const fd = new FormData();
    fd.append('formToken', t.formToken);
    for (const [a, b] of Object.entries(felder)) fd.append(a, b);
    return (await fetch(base + '/api/e/' + slug + '/report', { method: 'POST', body: fd })).json();
  }
  const m1 = await melde('sommerfest', { message: 'Am Bierstand wird eine Person von einem Typen mit rotem Cap ständig angefasst, obwohl sie deutlich Nein sagt.', location: 'Bar', when: 'gerade eben', person: 'rotes Cap, ca. 1,85 m, grüne Jacke' });
  await melde('sommerfest', { message: 'Bei den Toiletten liegt jemand und reagiert kaum.', location: 'Toiletten' });
  await fetch(base + '/api/e/sommerfest/emergency', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ message: 'Hilfe am Eingang, Streit eskaliert', location: 'Eingang / Garderobe' }) });
  if (m1.reply_url) {
    const tok = m1.reply_url.split('/r/')[1];
    await fetch(base + '/api/r/' + tok, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ body: 'Danke, die Person ist jetzt bei ihren Freund*innen.' }) });
  }
  for (let i = 0; i < 6; i++) { await fetch(base + '/'); await fetch(base + '/info'); await fetch(base + '/e/sommerfest?q=1', { redirect: 'manual' }); }
  // Sponsor als Entwurf
  const pr = k['projekt.get'](p1.id);
  pr.entwurf.sponsoren.items.push({ id: 'stest01', name: 'Späti Ecke', image: '', link: 'https://example.org', placements: ['landing', 'event'], active: true });
  k['entwurf.speichern'](p1.id, 'sponsoren', pr.entwurf.sponsoren);
  // Ein Bild für das QR-Logo-Feld der Flyer liegt bei den Testdaten
  fs.writeFileSync(path.join(userData, 'settings.json'), JSON.stringify({ aktiv: p1.id, updateUrl: '', darstellung: process.env.SIS_THEME || 'dunkel' }));

  console.log('Website: ' + base + '  ·  starte Manager …');
  const electron = require(path.join(ROOT, 'manager', 'node_modules', 'electron'));
  // SIS_EXE = fertig gebaute .exe testen statt der Entwicklungsversion
  const proc = cp.spawn(process.env.SIS_EXE || electron, process.env.SIS_EXE ? [] : [path.join(ROOT, 'manager')], { env: { ...process.env, SIS_USERDATA: userData, SIS_TEST_SCRIPT: schritte, SIS_TEST_OUT: out, SIS_TEST_BASE: base, ELECTRON_ENABLE_LOGGING: '1' }, stdio: ['ignore', 'pipe', 'pipe'] });
  let elog = '';
  proc.stdout.on('data', (d) => { elog += d; });
  proc.stderr.on('data', (d) => { elog += d; });
  await new Promise((r) => proc.on('exit', r));
  fs.writeFileSync(path.join(out, 'electron.txt'), elog);
  php.kill(); await ftp.close();
  try { console.log(fs.readFileSync(path.join(out, 'log.txt'), 'utf8')); } catch { console.log('kein log.txt – siehe electron.txt'); }
  console.log('\nBilder: ' + out);
  setTimeout(() => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch { /* egal */ } process.exit(0); }, 300);
})();
