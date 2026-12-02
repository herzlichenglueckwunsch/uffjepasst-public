'use strict';
// Erzeugt alle Icons aus den Referenz-SVGs in V2/referenzen/icons/.
//   node tools/icons.js
//
// Website (Standard-Favicons, im Manager austauschbar):
//   website/assets/icons/favicon.svg, favicon-32.png, apple-touch-icon.png,
//   icon-192.png, icon-512.png   (+ alternative Variante unter alt/)
// Manager:
//   manager/shell/icon.png (256 px, Fensterbild), manager/build/icon.ico (16–256 px)
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

const ROOT = path.join(__dirname, '..');
const REF = path.join(ROOT, '..', 'referenzen', 'icons');
const SITE = path.join(ROOT, 'website', 'assets', 'icons');

const quellen = {
  favicon: path.join(REF, 'favicon standard@5x.svg'),
  manager: path.join(REF, 'managericon standard@5x.svg'),
  alt: path.join(REF, 'optionales favicon oder managericon@5x.svg'),
};

async function png(svgPfad, size) {
  return sharp(fs.readFileSync(svgPfad), { density: 300 }).resize(size, size).png({ compressionLevel: 9 }).toBuffer();
}

// ICO-Container mit PNG-Einträgen (seit Windows Vista erlaubt, auch für 256 px)
function ico(bilder) {
  const kopf = Buffer.alloc(6);
  kopf.writeUInt16LE(0, 0); kopf.writeUInt16LE(1, 2); kopf.writeUInt16LE(bilder.length, 4);
  const eintraege = [];
  let offset = 6 + 16 * bilder.length;
  for (const { size, buf } of bilder) {
    const e = Buffer.alloc(16);
    e.writeUInt8(size >= 256 ? 0 : size, 0);
    e.writeUInt8(size >= 256 ? 0 : size, 1);
    e.writeUInt8(0, 2); e.writeUInt8(0, 3);
    e.writeUInt16LE(1, 4); e.writeUInt16LE(32, 6);
    e.writeUInt32LE(buf.length, 8); e.writeUInt32LE(offset, 12);
    offset += buf.length;
    eintraege.push(e);
  }
  return Buffer.concat([kopf, ...eintraege, ...bilder.map((b) => b.buf)]);
}

async function satz(svg, ziel) {
  fs.mkdirSync(ziel, { recursive: true });
  fs.copyFileSync(svg, path.join(ziel, 'favicon.svg'));
  for (const [name, size] of [['favicon-32.png', 32], ['apple-touch-icon.png', 180], ['icon-192.png', 192], ['icon-512.png', 512]]) {
    fs.writeFileSync(path.join(ziel, name), await png(svg, size));
  }
}

(async () => {
  for (const [k, p] of Object.entries(quellen)) if (!fs.existsSync(p)) throw new Error('Referenz fehlt: ' + k + ' -> ' + p);
  await satz(quellen.favicon, SITE);
  await satz(quellen.alt, path.join(SITE, 'alt'));

  const shellDir = path.join(ROOT, 'manager', 'shell');
  const buildDir = path.join(ROOT, 'manager', 'build');
  fs.mkdirSync(buildDir, { recursive: true });
  fs.writeFileSync(path.join(shellDir, 'icon.png'), await png(quellen.manager, 256));
  const groessen = [16, 24, 32, 48, 64, 128, 256];
  const bilder = [];
  for (const size of groessen) bilder.push({ size, buf: await png(quellen.manager, size) });
  fs.writeFileSync(path.join(buildDir, 'icon.ico'), ico(bilder));
  // Auch fürs Manager-Fenster/Oberfläche
  const uiAssets = path.join(ROOT, 'manager', 'bundle', 'ui', 'assets');
  fs.mkdirSync(uiAssets, { recursive: true });
  fs.copyFileSync(quellen.manager, path.join(uiAssets, 'logo.svg'));
  console.log('Icons erzeugt: Website (Standard + alt), Manager (icon.png, icon.ico ' + groessen.join('/') + ' px)');
})().catch((e) => { console.error(e); process.exit(1); });
