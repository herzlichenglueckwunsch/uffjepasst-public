'use strict';
// Baut ein signiertes Update-Paket für den sicherissicher Manager.
//
//   node tools/release.js 2.0.1 "Was neu ist"
//
// - übernimmt den aktuellen Website-Code (website/ -> bundle/site-code/)
// - setzt Version und Hinweis in manager/bundle/bundle.json
// - legt ABLIEFERUNG/3_MANAGER_UPDATES/<version>/ an: manifest.json, manifest.sig, b/<prüfsumme>.bin
// Diesen Ordner im Manager unter System -> "Manager-Update auf Website legen" hochladen.
// Alle Manager (die diese Website als Update-Quelle haben) holen es sich beim
// nächsten Start selbst – die Signatur wird geprüft. Keine neue .exe nötig.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const cp = require('child_process');

const ROOT = path.join(__dirname, '..');
const BUNDLE = path.join(ROOT, 'manager', 'bundle');
const KEY = path.join(__dirname, 'schluessel', 'update-privat.pem');

if (!fs.existsSync(KEY)) { console.error('Privater Schlüssel fehlt: tools/schluessel/update-privat.pem'); process.exit(1); }
cp.execFileSync(process.execPath, [path.join(__dirname, 'prepare-bundle.js')], { stdio: 'inherit' });

const [version, notes] = process.argv.slice(2);
const metaPfad = path.join(BUNDLE, 'bundle.json');
const meta = JSON.parse(fs.readFileSync(metaPfad, 'utf8'));
if (version) {
  if (!/^\d+\.\d+\.\d+$/.test(version)) { console.error('Version bitte als 2.0.1 angeben'); process.exit(1); }
  meta.version = version;
}
if (notes) meta.notes = notes;
meta.date = new Date().toISOString();
fs.writeFileSync(metaPfad, JSON.stringify(meta, null, 2) + '\n');

const OUT = process.env.SIS_RELEASE_OUT || path.join(ROOT, '..', 'ABLIEFERUNG', '3_MANAGER_UPDATES', meta.version);
function walk(dir, base = dir, out = []) {
  for (const name of fs.readdirSync(dir)) {
    const p = path.join(dir, name);
    if (fs.statSync(p).isDirectory()) walk(p, base, out);
    else out.push(path.relative(base, p).split(path.sep).join('/'));
  }
  return out;
}
fs.rmSync(OUT, { recursive: true, force: true });
const list = [];
for (const rel of walk(BUNDLE).sort()) {
  const buf = fs.readFileSync(path.join(BUNDLE, rel));
  const h = crypto.createHash('sha256').update(buf).digest('hex');
  // Ablage unter der Prüfsumme: der Webserver führt so nichts aus (.php) und sperrt nichts (.htaccess)
  const dst = path.join(OUT, 'b', h + '.bin');
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.writeFileSync(dst, buf);
  list.push({ p: rel, h, s: buf.length });
}
const manifest = Buffer.from(JSON.stringify({ version: meta.version, minShell: meta.minShell || '2.0.0', date: meta.date, notes: meta.notes || '', files: list }, null, 1));
fs.writeFileSync(path.join(OUT, 'manifest.json'), manifest);
fs.writeFileSync(path.join(OUT, 'manifest.sig'), crypto.sign(null, manifest, crypto.createPrivateKey(fs.readFileSync(KEY))).toString('base64'));
fs.writeFileSync(path.join(OUT, 'LIES MICH.txt'), 'Manager-Update ' + meta.version + '\r\n' + (meta.notes || '') + '\r\n\r\nIm Manager: System -> "Manager-Update auf Website legen" -> diesen Ordner wählen.\r\n');
const size = list.reduce((a, f) => a + f.s, 0);
console.log('Update ' + meta.version + ': ' + list.length + ' Dateien, ' + Math.round(size / 1024) + ' KB -> ' + OUT);
