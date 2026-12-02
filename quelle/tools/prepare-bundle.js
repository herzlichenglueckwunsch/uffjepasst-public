'use strict';
// Übernimmt den aktuellen Website-Code (website/) in das App-Paket des Managers
// (manager/bundle/site-code/). Ohne Schlüssel, Datenbank und hochgeladene Bilder.
// Läuft automatisch vor "npm start", "npm run bauen" und tools/release.js.
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const SRC = path.join(ROOT, 'website');
const DST = path.join(ROOT, 'manager', 'bundle', 'site-code');

function walk(dir, base = dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, base, out);
    else out.push(path.relative(base, p).split(path.sep).join('/'));
  }
  return out;
}
const WEG = [/^_data\/(?!\.htaccess$)/, /^assets\/media\/(?!\.htaccess$)/, /\.sqlite/, /(^|\/)\.DS_Store$/, /(^|\/)Thumbs\.db$/];

fs.rmSync(DST, { recursive: true, force: true });
let n = 0, bytes = 0;
for (const rel of walk(SRC).sort()) {
  if (WEG.some((re) => re.test(rel))) continue;
  const out = path.join(DST, rel);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.copyFileSync(path.join(SRC, rel), out);
  n++; bytes += fs.statSync(out).size;
}
// Öffentlicher Update-Schlüssel auch im App-Paket (Prüfung beim Hochladen von Updates)
fs.copyFileSync(path.join(ROOT, 'manager', 'shell', 'pubkey.pem'), path.join(ROOT, 'manager', 'bundle', 'core', 'update-pubkey.pem'));
const version = (fs.readFileSync(path.join(SRC, '_app', 'bootstrap.php'), 'utf8').match(/SIS_VERSION',\s*'([^']+)'/) || [])[1] || '?';
console.log('Website-Code ' + version + ': ' + n + ' Dateien, ' + Math.round(bytes / 1024) + ' KB -> manager/bundle/site-code/');
