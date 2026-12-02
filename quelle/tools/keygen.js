'use strict';
// Erzeugt das Schlüsselpaar für signierte Manager-Updates (Ed25519).
//   node tools/keygen.js
// Privat: tools/schluessel/update-privat.pem   (GEHEIM, sichern, nie hochladen)
// Öffentlich: manager/shell/pubkey.pem          (kommt in jede Installation)
// Achtung: Wer den privaten Schlüssel verliert, kann bestehenden Installationen
// keine Updates mehr schicken (nur über eine neue Installation).
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const priv = path.join(__dirname, 'schluessel', 'update-privat.pem');
const pub = path.join(__dirname, '..', 'manager', 'shell', 'pubkey.pem');
if (fs.existsSync(priv) && !process.argv.includes('--neu')) {
  console.log('Schlüssel existiert schon (tools/schluessel/update-privat.pem). Mit --neu überschreiben — Vorsicht, siehe Kommentar.');
  process.exit(0);
}
const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
fs.mkdirSync(path.dirname(priv), { recursive: true });
fs.writeFileSync(priv, privateKey.export({ type: 'pkcs8', format: 'pem' }));
fs.mkdirSync(path.dirname(pub), { recursive: true });
fs.writeFileSync(pub, publicKey.export({ type: 'spki', format: 'pem' }));
console.log('Schlüsselpaar erzeugt.');
