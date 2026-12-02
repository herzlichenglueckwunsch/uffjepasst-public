'use strict';
// Erzeugt website/assets/css/theme-default.css aus der Design-Vorlage "nacht"
// (dieselbe Maschine, die der Manager benutzt) und prüft die Kontraste aller Vorlagen.
const fs = require('fs');
const path = require('path');
const T = require('../manager/bundle/shared/theme');
const ROOT = path.join(__dirname, '..');
const katalog = JSON.parse(fs.readFileSync(path.join(ROOT, 'website', 'assets', 'fonts', 'katalog.json'), 'utf8'));
let probleme = 0;
for (const id of Object.keys(T.PRESETS)) {
  const rep = T.contrastReport({ preset: id });
  const schlecht = rep.filter((r) => !r.ok);
  probleme += schlecht.length;
  console.log((schlecht.length ? '✗ ' : '✓ ') + id.padEnd(9) + rep.map((r) => r.ratio.toFixed(1)).join(' / ') + (schlecht.length ? '   <- ' + schlecht.map((r) => r.was + ' ' + r.ratio).join(', ') : ''));
}
const css = T.toCss({ preset: 'nacht' }, katalog);
fs.writeFileSync(path.join(ROOT, 'website', 'assets', 'css', 'theme-default.css'), css);
console.log('theme-default.css geschrieben (' + css.length + ' Zeichen). Kontrastprobleme: ' + probleme);
process.exit(probleme ? 1 : 0);
