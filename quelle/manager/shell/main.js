'use strict';
// uffjepasst Manager (früher sicherissicher Manager) – Hülle.
//
// Die Hülle wird einmal installiert und ändert sich fast nie. Alles Eigentliche
// (Oberfläche, Logik, mitgebrachter Website-Code, Vorlagen, Schriften) steckt im
// "App-Paket" unter bundle/. Neue App-Pakete holt sich die Hülle von der Website
// (<Website>/manager/), prüft die Ed25519-Signatur und startet beim nächsten Mal
// damit – ohne Neuinstallation. Muster wie kirilir- und BMZ-Manager.

const { app, BrowserWindow, ipcMain, dialog, shell, safeStorage, Menu, nativeImage } = require('electron');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

const SHELL_VERSION = require('../package.json').version;
const BUILTIN = path.join(__dirname, '..', 'bundle');
const PUBKEY = fs.readFileSync(path.join(__dirname, 'pubkey.pem'), 'utf8');

if (process.env.SIS_USERDATA) app.setPath('userData', process.env.SIS_USERDATA);
// Hinweis zur Umbenennung sicherissicher -> uffjepasst: Der INTERNE Name bleibt
// "sicherissicher Manager" (package.json "productName"). Er bestimmt den
// Datenordner und den Windows-Schlüsselschutz (safeStorage); ein neuer Name
// machte alle gespeicherten Schlüssel unlesbar. Sichtbar heißt alles uffjepasst
// (build.productName, Fenstertitel, Verknüpfung).
if (!process.env.SIS_TEST_SCRIPT && !app.requestSingleInstanceLock()) { app.quit(); process.exit(0); }

const userData = app.getPath('userData');
const bundlesDir = path.join(userData, 'bundles');

function cmpVer(a, b) {
  const pa = String(a).split('.').map((n) => parseInt(n, 10) || 0);
  const pb = String(b).split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i++) if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) - (pb[i] || 0);
  return 0;
}
function readJson(f) { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } }

function verifyInstalled(dir) {
  const man = readJson(path.join(dir, '.manifest.json'));
  let sig = '';
  try { sig = fs.readFileSync(path.join(dir, '.manifest.sig'), 'utf8'); } catch { /* fehlt */ }
  if (!man || !sig) return null;
  if (!crypto.verify(null, fs.readFileSync(path.join(dir, '.manifest.json')), PUBKEY, Buffer.from(sig, 'base64'))) return null;
  for (const f of man.files) {
    const p = path.join(dir, f.p);
    if (!fs.existsSync(p)) return null;
    if (crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex') !== f.h) return null;
  }
  return man;
}

function pickBundle() {
  const builtin = readJson(path.join(BUILTIN, 'bundle.json')) || { version: '0.0.0' };
  let best = { dir: BUILTIN, version: builtin.version, source: 'eingebaut', notes: builtin.notes || '' };
  let list = [];
  try { list = fs.readdirSync(bundlesDir); } catch { /* keine Updates */ }
  for (const v of list) {
    if (!/^\d+\.\d+\.\d+$/.test(v) || cmpVer(v, best.version) <= 0) continue;
    const dir = path.join(bundlesDir, v);
    const meta = readJson(path.join(dir, 'bundle.json'));
    if (!meta || cmpVer(meta.minShell || '0.0.0', SHELL_VERSION) > 0) continue;
    const man = verifyInstalled(dir);
    if (!man || man.version !== v) continue;
    best = { dir, version: v, source: 'update', notes: meta.notes || '' };
  }
  try {
    const keep = list.filter((v) => /^\d+\.\d+\.\d+$/.test(v)).sort(cmpVer).slice(-2);
    for (const v of list) if (!keep.includes(v) && v !== best.version) fs.rmSync(path.join(bundlesDir, v), { recursive: true, force: true });
  } catch { /* egal */ }
  return best;
}

/* ---------------------------------------------------------------- Updates */
const updater = {
  state: { status: 'idle', latest: null, error: null, notes: '', shellNeeded: null, progress: 0 },
  url() {
    // Quelle: ausdrücklich gesetzte Adresse, sonst die Website des als Update-Quelle
    // markierten Projekts (siehe core/store.js -> settings.json)
    const s = readJson(path.join(userData, 'settings.json')) || {};
    let u = (s.updateUrl || '').trim();
    if (!u) return '';
    if (!u.endsWith('/')) u += '/';
    return u;
  },
  async check(current) {
    const base = this.url();
    if (!base) { this.state = { ...this.state, status: 'none', error: null }; emit('update-state', this.state); return this.state; }
    this.state = { ...this.state, status: 'checking', error: null };
    emit('update-state', this.state);
    try {
      const bust = '?t=' + Date.now();
      const rawRes = await fetch(base + 'manifest.json' + bust, { cache: 'no-store' });
      if (rawRes.status === 404) { this.state = { ...this.state, status: 'none' }; emit('update-state', this.state); return this.state; }
      if (!rawRes.ok) throw new Error('Server antwortet ' + rawRes.status);
      const raw = Buffer.from(await rawRes.arrayBuffer());
      const sigRes = await fetch(base + 'manifest.sig' + bust, { cache: 'no-store' });
      if (!sigRes.ok) throw new Error('Signatur fehlt');
      const sig = (await sigRes.text()).trim();
      if (!crypto.verify(null, raw, PUBKEY, Buffer.from(sig, 'base64'))) throw new Error('Signatur ungültig – Update wird ignoriert');
      const man = JSON.parse(raw.toString('utf8'));
      this.state.latest = man.version; this.state.notes = man.notes || '';
      if (cmpVer(man.minShell || '0.0.0', SHELL_VERSION) > 0) { this.state.status = 'shell-needed'; this.state.shellNeeded = man.minShell; emit('update-state', this.state); return this.state; }
      if (cmpVer(man.version, current.version) <= 0) { this.state.status = 'current'; emit('update-state', this.state); return this.state; }
      this.state.status = 'downloading'; emit('update-state', this.state);
      const tmp = path.join(bundlesDir, man.version + '.tmp');
      fs.rmSync(tmp, { recursive: true, force: true });
      fs.mkdirSync(tmp, { recursive: true });
      let done = 0;
      for (const f of man.files) {
        if (f.p.includes('..') || path.isAbsolute(f.p)) throw new Error('Ungültiger Dateipfad im Update');
        const r = await fetch(base + 'b/' + f.h + '.bin', { cache: 'no-store' });
        if (!r.ok) throw new Error('Datei fehlt: ' + f.p);
        const buf = Buffer.from(await r.arrayBuffer());
        if (crypto.createHash('sha256').update(buf).digest('hex') !== f.h) throw new Error('Prüfsumme falsch: ' + f.p);
        const out = path.join(tmp, f.p);
        fs.mkdirSync(path.dirname(out), { recursive: true });
        fs.writeFileSync(out, buf);
        done++;
        this.state.progress = Math.round((done / man.files.length) * 100);
        if (done % 10 === 0) emit('update-state', this.state);
      }
      fs.writeFileSync(path.join(tmp, '.manifest.json'), raw);
      fs.writeFileSync(path.join(tmp, '.manifest.sig'), sig);
      const final = path.join(bundlesDir, man.version);
      fs.rmSync(final, { recursive: true, force: true });
      fs.renameSync(tmp, final);
      if (!verifyInstalled(final)) throw new Error('Update nach dem Entpacken unvollständig');
      this.state.status = 'ready'; emit('update-state', this.state);
      return this.state;
    } catch (e) {
      this.state.status = 'error'; this.state.error = String((e && e.message) || e);
      emit('update-state', this.state);
      return this.state;
    }
  },
};

/* ---------------------------------------------------------------- Fenster */
let win = null;
function emit(channel, data) { if (win && !win.isDestroyed()) win.webContents.send('k-event', channel, data); }

let current = null;
let handlers = {};

function loadBundle() {
  current = pickBundle();
  let setup;
  try {
    setup = require(path.join(current.dir, 'core', 'index.js'));
  } catch (e) {
    if (current.dir !== BUILTIN) {
      if (process.env.SIS_TEST_SCRIPT) { try { fs.mkdirSync(process.env.SIS_TEST_OUT || userData, { recursive: true }); fs.writeFileSync(path.join(process.env.SIS_TEST_OUT || userData, 'bundle-error.txt'), String(e.stack || e)); } catch { /* egal */ } }
      else dialog.showErrorBox('uffjepasst Manager', 'Das App-Paket ' + current.version + ' ließ sich nicht starten und wird übersprungen.\n\n' + e.message);
      try { fs.rmSync(current.dir, { recursive: true, force: true }); } catch { /* egal */ }
      current = { dir: BUILTIN, version: (readJson(path.join(BUILTIN, 'bundle.json')) || {}).version, source: 'eingebaut' };
      setup = require(path.join(BUILTIN, 'core', 'index.js'));
    } else throw e;
  }
  handlers = setup({
    app, dialog, shell, safeStorage, nativeImage, BrowserWindow,
    require: (m) => require(m),
    win: () => win,
    emit,
    paths: { userData, bundle: current.dir },
    versions: { shell: SHELL_VERSION, bundle: current.version, bundleSource: current.source, electron: process.versions.electron },
    updater: {
      state: () => updater.state,
      check: () => updater.check(current),
      relaunch: () => { app.relaunch(); app.exit(0); },
      url: () => updater.url(),
    },
  });
}

ipcMain.handle('k', async (_e, name, ...args) => {
  const fn = handlers[name];
  if (typeof fn !== 'function') throw new Error('Unbekannter Befehl: ' + name);
  return fn(...args);
});

function createWindow() {
  const iconPath = path.join(__dirname, 'icon.png');
  win = new BrowserWindow({
    width: 1440, height: 940, minWidth: 1100, minHeight: 700,
    backgroundColor: '#0f0d10',
    title: 'uffjepasst Manager ' + current.version,
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true, nodeIntegration: false, sandbox: true,
      webviewTag: false, spellcheck: true, backgroundThrottling: !process.env.SIS_TEST_SCRIPT,
    },
  });
  Menu.setApplicationMenu(null);
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:|^mailto:|^tel:/.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith('file:')) { e.preventDefault(); if (/^https?:/.test(url)) shell.openExternal(url); }
  });
  win.webContents.on('before-input-event', (e, input) => {
    if (input.type === 'keyDown' && input.key === 'F12') win.webContents.toggleDevTools();
    if (input.type === 'keyDown' && input.key === 'F5') win.webContents.reload();
  });
  win.on('close', (e) => {
    if (handlers.__beforeClose && handlers.__beforeClose() === false) {
      const r = dialog.showMessageBoxSync(win, {
        type: 'question', buttons: ['Trotzdem schließen', 'Abbrechen'], defaultId: 1, cancelId: 1,
        message: 'Es gibt Änderungen, die noch nicht veröffentlicht sind.',
        detail: 'Entwürfe bleiben gespeichert – sie sind nur noch nicht auf der Website.',
      });
      if (r === 1) e.preventDefault();
    }
  });
  win.loadFile(path.join(current.dir, 'ui', 'index.html'));
  win.once('ready-to-show', () => { if (!process.env.SIS_TEST_SCRIPT) win.show(); });
  if (process.env.SIS_TEST_SCRIPT) runTest();
}

// Automatischer Oberflächentest: Schritte [name, javascript, wartezeitMs] ausführen,
// nach jedem Schritt ein Bildschirmfoto ablegen, beenden. Siehe tools/ui-test/.
async function runTest() {
  const out = process.env.SIS_TEST_OUT || path.join(userData, 'test');
  fs.mkdirSync(out, { recursive: true });
  const log = [];
  win.webContents.on('console-message', (_e, level, msg) => { if (level >= 2) log.push('[konsole ' + level + '] ' + msg); });
  await new Promise((r) => win.webContents.once('did-finish-load', r));
  await new Promise((r) => setTimeout(r, 1500));
  const steps = require(process.env.SIS_TEST_SCRIPT);
  for (const [name, code, wait] of steps) {
    try {
      const res = await win.webContents.executeJavaScript(code);
      if (res !== undefined) log.push(name + ': ' + (typeof res === 'string' ? res : JSON.stringify(res)));
    } catch (e) { log.push(name + ': FEHLER ' + e.message); }
    await new Promise((r) => setTimeout(r, wait || 800));
    const img = await win.webContents.capturePage();
    fs.writeFileSync(path.join(out, name + '.png'), img.toPNG());
  }
  fs.writeFileSync(path.join(out, 'log.txt'), log.join(String.fromCharCode(10)));
  app.exit(0);
}

app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.whenReady().then(() => {
  loadBundle();
  createWindow();
  if (!process.env.SIS_TEST_SCRIPT) setTimeout(() => updater.check(current), 4000);
});
app.on('window-all-closed', () => app.quit());
