'use strict';
// Gemeinsame Helfer für die Tests: Website in einen Wegwerf-Ordner kopieren,
// Schlüssel erzeugen, PHP-Testserver starten, Prüfprotokoll führen.
const fs = require('fs');
const os = require('os');
const path = require('path');
const net = require('net');
const { spawn } = require('child_process');
const { makeSecrets, configPhp } = require('../../manager/bundle/core/secrets');

const ROOT = path.join(__dirname, '..', '..');
const WEBSITE = path.join(ROOT, 'website');

function phpExe() {
  if (process.env.SIS_PHP) return process.env.SIS_PHP;
  const cand = path.join(process.env.LOCALAPPDATA || '', 'Microsoft', 'WinGet', 'Packages', 'PHP.PHP.8.3_Microsoft.Winget.Source_8wekyb3d8bbwe', 'php.exe');
  return fs.existsSync(cand) ? cand : 'php';
}

function phpArgs() {
  const exe = phpExe();
  const ext = path.join(path.dirname(exe), 'ext');
  const args = [];
  if (fs.existsSync(ext)) {
    args.push('-d', 'extension_dir=' + ext);
    // SIS_OHNE=sodium simuliert Hoster, bei denen eine Erweiterung fehlt
    const ohne = String(process.env.SIS_OHNE || '').split(',');
    for (const e of ['pdo_sqlite', 'sqlite3', 'sodium', 'openssl', 'gd', 'curl', 'mbstring', 'fileinfo', 'exif']) if (!ohne.includes(e)) args.push('-d', 'extension=' + e);
  }
  args.push('-d', 'memory_limit=256M', '-d', 'upload_max_filesize=16M', '-d', 'post_max_size=48M', '-d', 'display_errors=0', '-d', 'log_errors=1');
  return args;
}

function freePort() {
  return new Promise((resolve) => {
    const s = net.createServer();
    s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => resolve(p)); });
  });
}

/** Startet eine frische Website. opts.config = Zusatzwerte für config.php (raw). */
async function startSite(opts = {}) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sis2-'));
  const site = path.join(tmp, 'site');
  fs.cpSync(WEBSITE, site, { recursive: true });
  fs.rmSync(path.join(site, '_data', 'config.php'), { force: true });
  fs.rmSync(path.join(site, '_data', 'sis.sqlite'), { force: true });
  const port = await freePort();
  const base = 'http://127.0.0.1:' + port;
  const secrets = makeSecrets();
  if (!opts.ohneConfig) {
    fs.writeFileSync(path.join(site, '_data', 'config.php'), configPhp(secrets, {
      baseUrl: base, cookieSecure: false, vapidSubject: 'mailto:test@example.org', raw: opts.config || {},
    }));
  }
  const log = [];
  const proc = spawn(phpExe(), [...phpArgs(), '-S', '127.0.0.1:' + port, '-t', site, path.join(__dirname, 'dev-router.php')], { cwd: site });
  proc.stdout.on('data', (d) => log.push(String(d)));
  proc.stderr.on('data', (d) => log.push(String(d)));
  for (let i = 0; i < 80; i++) {
    try { const r = await fetch(base + '/healthz'); if (r.ok) break; } catch { /* startet noch */ }
    await new Promise((r) => setTimeout(r, 100));
  }
  const auth = { Authorization: 'Bearer ' + secrets.managerToken };
  async function api(method, pfad, body, extraHeaders = {}) {
    const init = { method, headers: { ...auth, ...extraHeaders } };
    if (body !== undefined) { init.headers['Content-Type'] = 'application/json'; init.body = JSON.stringify(body); }
    const r = await fetch(base + '/api/m' + pfad, init);
    const ct = r.headers.get('content-type') || '';
    return { status: r.status, data: ct.includes('json') ? await r.json() : await r.arrayBuffer(), headers: r.headers };
  }
  return {
    base, port, dir: site, tmp, secrets, api, log,
    phpLog: () => log.join(''),
    stop: async () => {
      proc.kill();
      await new Promise((r) => setTimeout(r, 250));
      try { fs.rmSync(tmp, { recursive: true, force: true }); } catch { /* Windows hält manchmal noch fest */ }
    },
  };
}

/* ---------- Prüfprotokoll ---------- */
function protokoll(titel) {
  let ok = 0; let bad = 0; const fehler = [];
  console.log('\n' + titel);
  return {
    abschnitt: (t) => console.log('\n  ' + t),
    check(name, cond, detail) {
      if (cond) { ok++; console.log('    ✓ ' + name); }
      else { bad++; fehler.push(name + (detail !== undefined ? ' -> ' + (typeof detail === 'string' ? detail : JSON.stringify(detail)) : '')); console.log('    ✗ ' + name + (detail !== undefined ? ' -> ' + (typeof detail === 'string' ? detail : JSON.stringify(detail)) : '')); }
      return cond;
    },
    ende() {
      console.log('\n  ' + ok + ' bestanden, ' + bad + ' fehlgeschlagen');
      for (const f of fehler) console.log('    FEHLER: ' + f);
      return { ok, bad, fehler };
    },
  };
}

module.exports = { startSite, protokoll, phpExe, phpArgs, ROOT, WEBSITE };
