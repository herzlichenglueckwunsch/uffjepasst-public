'use strict';
// Lokale Ablage des Managers (im Benutzerordner, nicht im Programmordner):
//
//   <userData>/settings.json            globale Einstellungen (Update-Quelle, aktives Projekt)
//   <userData>/projekte/<id>/projekt.json   Name, Domain, FTP (ohne Passwort), Entwürfe
//   <userData>/projekte/<id>/geheim.bin     Schlüssel der Installation + FTP-Passwort,
//                                           mit Windows-Kontoschutz (DPAPI) verschlüsselt
//   <userData>/projekte/<id>/flyer/…        gespeicherte Flyer und eigene SVG-Vorlagen
//
// Jedes Projekt ist eine eigene Website mit eigenen Einstellungen.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

module.exports = function makeStore(ctx) {
  const base = ctx.paths.userData;
  const projDir = path.join(base, 'projekte');
  fs.mkdirSync(projDir, { recursive: true });
  const settingsFile = path.join(base, 'settings.json');

  function readJson(f, fallback) { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return fallback; } }
  function writeJson(f, data) {
    fs.mkdirSync(path.dirname(f), { recursive: true });
    const tmp = f + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
    fs.renameSync(tmp, f);
  }

  /* ------------------------------------------------ globale Einstellungen */
  function settings() { return readJson(settingsFile, {}) || {}; }
  function saveSettings(patch) {
    const s = { ...settings(), ...patch };
    writeJson(settingsFile, s);
    return s;
  }

  /* ------------------------------------------------ Geheimnisse */
  const sicher = () => { try { return ctx.safeStorage && ctx.safeStorage.isEncryptionAvailable(); } catch { return false; } };
  function secretsFile(id) { return path.join(projDir, id, 'geheim.bin'); }
  function readSecrets(id) {
    let raw;
    try { raw = fs.readFileSync(secretsFile(id)); } catch { return {}; }
    try {
      if (raw.slice(0, 4).toString() === 'SIS0') return JSON.parse(raw.slice(4).toString('utf8'));
      return JSON.parse(ctx.safeStorage.decryptString(raw));
    } catch { return {}; }
  }
  function writeSecrets(id, data) {
    const json = JSON.stringify(data);
    // Ohne Kontoschutz (sehr selten) unverschlüsselt, aber erkennbar markiert
    const buf = sicher() ? ctx.safeStorage.encryptString(json) : Buffer.concat([Buffer.from('SIS0'), Buffer.from(json)]);
    fs.mkdirSync(path.dirname(secretsFile(id)), { recursive: true });
    fs.writeFileSync(secretsFile(id), buf);
  }
  function patchSecrets(id, patch) { const s = { ...readSecrets(id), ...patch }; writeSecrets(id, s); return s; }

  /* ------------------------------------------------ Projekte */
  function file(id) { return path.join(projDir, id, 'projekt.json'); }
  function validId(id) { return /^[a-z0-9-]{1,60}$/.test(String(id || '')); }
  function list() {
    let ids = [];
    try { ids = fs.readdirSync(projDir).filter(validId); } catch { /* leer */ }
    return ids.map(get).filter(Boolean).sort((a, b) => String(a.created).localeCompare(String(b.created)));
  }
  function get(id) {
    if (!validId(id)) return null;
    const p = readJson(file(id), null);
    if (!p) return null;
    const sec = readSecrets(id);
    p.hatSchluessel = !!sec.managerToken;
    p.hatFtpPasswort = !!sec.ftpPass;
    return p;
  }
  function save(p) {
    const copy = { ...p };
    delete copy.hatSchluessel; delete copy.hatFtpPasswort;
    copy.updated = new Date().toISOString();
    writeJson(file(p.id), copy);
    return get(p.id);
  }
  function create(data) {
    let id = String(data.id || data.domain || data.name || 'projekt').toLowerCase()
      .replace(/^https?:\/\//, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'projekt';
    let n = 2; const stamm = id;
    while (fs.existsSync(path.join(projDir, id))) id = stamm + '-' + n++;
    const p = { id, created: new Date().toISOString(), ...data, id };
    fs.mkdirSync(path.join(projDir, id, 'flyer'), { recursive: true });
    return save(p);
  }
  function remove(id) {
    if (!validId(id)) return;
    // Nicht endgültig: in den Papierkorb-Ordner verschieben (Schlüssel!)
    const ziel = path.join(base, 'papierkorb', id + '-' + Date.now());
    fs.mkdirSync(path.dirname(ziel), { recursive: true });
    fs.renameSync(path.join(projDir, id), ziel);
    return ziel;
  }
  function dir(id) { return path.join(projDir, id); }

  /* ------------------------------------------------ Flyer & eigene Vorlagen */
  function flyerDir(id) { const d = path.join(projDir, id, 'flyer'); fs.mkdirSync(d, { recursive: true }); return d; }
  function flyerList(id) {
    const d = flyerDir(id);
    return fs.readdirSync(d).filter((f) => f.endsWith('.json')).map((f) => readJson(path.join(d, f), null)).filter(Boolean)
      .sort((a, b) => String(b.updated).localeCompare(String(a.updated)));
  }
  function flyerSave(id, fl) {
    if (!fl.id) fl.id = 'f' + crypto.randomBytes(5).toString('hex');
    if (!/^[a-z0-9]{2,20}$/.test(fl.id)) throw new Error('Ungültige Flyer-Kennung');
    fl.updated = new Date().toISOString();
    writeJson(path.join(flyerDir(id), fl.id + '.json'), fl);
    return fl;
  }
  function flyerDelete(id, fid) { if (/^[a-z0-9]{2,20}$/.test(fid)) fs.rmSync(path.join(flyerDir(id), fid + '.json'), { force: true }); }
  // Eigene SVG-Vorlagen gelten für alle Projekte (liegen global)
  const vorlagenDir = path.join(base, 'vorlagen');
  function vorlagenList() {
    fs.mkdirSync(vorlagenDir, { recursive: true });
    return fs.readdirSync(vorlagenDir).filter((f) => f.endsWith('.json')).map((f) => {
      const m = readJson(path.join(vorlagenDir, f), null);
      if (!m) return null;
      try { m.svg = fs.readFileSync(path.join(vorlagenDir, m.id + '.svg'), 'utf8'); } catch { return null; }
      return m;
    }).filter(Boolean);
  }
  function vorlageSave(meta, svg) {
    fs.mkdirSync(vorlagenDir, { recursive: true });
    if (!meta.id) meta.id = 'v' + crypto.randomBytes(5).toString('hex');
    if (!/^[a-z0-9]{2,20}$/.test(meta.id)) throw new Error('Ungültige Vorlagen-Kennung');
    if (svg !== undefined) fs.writeFileSync(path.join(vorlagenDir, meta.id + '.svg'), svg);
    const m = { ...meta }; delete m.svg;
    m.updated = new Date().toISOString();
    writeJson(path.join(vorlagenDir, meta.id + '.json'), m);
    return m;
  }
  function vorlageDelete(vid) {
    if (!/^[a-z0-9]{2,20}$/.test(vid)) return;
    fs.rmSync(path.join(vorlagenDir, vid + '.json'), { force: true });
    fs.rmSync(path.join(vorlagenDir, vid + '.svg'), { force: true });
  }

  return {
    settings, saveSettings, readSecrets, writeSecrets, patchSecrets, sicher,
    list, get, save, create, remove, dir,
    flyerList, flyerSave, flyerDelete, vorlagenList, vorlageSave, vorlageDelete,
  };
};
