'use strict';
// Website per FTP installieren und aktualisieren.
//
// Installieren: Programmcode hochladen, Schlüssel erzeugen, _data/config.php
// schreiben, prüfen (läuft PHP? sind _app/_data gesperrt?), Inhaber-Zugang anlegen.
// Aktualisieren: nur geänderte Dateien hochladen. _data/ (Datenbank, Schlüssel)
// und assets/media/ (hochgeladene Bilder) werden dabei NIE angefasst.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { makeSecrets, configPhp } = require('./secrets');
const remote = require('./remote');

const GESCHUETZT = [/^_data\/(?!\.htaccess$)/, /^assets\/media\/(?!\.htaccess$)/];

function sha(buf) { return crypto.createHash('sha256').update(buf).digest('hex'); }

function walk(dir, basis = dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, basis, out);
    else out.push(path.relative(basis, p).split(path.sep).join('/'));
  }
  return out;
}

/** Alle Dateien des mitgebrachten Website-Codes mit Prüfsumme. */
function codeManifest(siteDir) {
  const files = {};
  for (const rel of walk(siteDir)) {
    if (GESCHUETZT.some((re) => re.test(rel))) continue;
    if (rel === '_data/config.php' || /\.sqlite/.test(rel)) continue;
    files[rel] = sha(fs.readFileSync(path.join(siteDir, rel)));
  }
  return files;
}

function baseUrlAus(domain) {
  let d = String(domain || '').trim().replace(/\/+$/, '');
  if (!d) return '';
  if (!/^https?:\/\//i.test(d)) d = 'https://' + d;
  return d;
}

module.exports = function makeDeploy(ctx, store) {
  const siteDir = path.join(ctx.paths.bundle, 'site-code');
  const ftpLib = () => ctx.require('basic-ftp');

  function meld(projektId, schritt, text, prozent) {
    ctx.emit('fortschritt', { projekt: projektId, schritt, text, prozent });
  }

  async function verbinde(p, passwort) {
    const ftp = p.ftp || {};
    if (!ftp.host || !ftp.user) throw new Error('FTP-Zugang unvollständig (Server und Benutzer eintragen).');
    const pw = passwort || store.readSecrets(p.id).ftpPass;
    if (!pw) throw new Error('FTP-Passwort fehlt.');
    const { Client } = ftpLib();
    const client = new Client(30000);
    const opts = { host: ftp.host.trim(), port: Number(ftp.port) || 21, user: ftp.user.trim(), password: pw };
    const modus = ftp.secure || 'auto';
    try {
      await client.access({ ...opts, secure: modus === 'aus' ? false : true, secureOptions: { rejectUnauthorized: false } });
    } catch (e) {
      if (modus !== 'auto') { client.close(); throw uebersetze(e); }
      // Manche Server können kein FTPS – dann unverschlüsselt (Hinweis in der Oberfläche)
      try { client.close(); } catch { /* egal */ }
      const c2 = new Client(30000);
      try { await c2.access({ ...opts, secure: false }); } catch (e2) { c2.close(); throw uebersetze(e2); }
      c2.unverschluesselt = true;
      await inPfad(c2, ftp.pfad);
      c2.wurzel = await c2.pwd();
      return c2;
    }
    await inPfad(client, ftp.pfad);
    client.wurzel = await client.pwd();
    return client;
  }
  async function inPfad(client, pfad) {
    const ziel = String(pfad || '').trim();
    if (ziel && ziel !== '/' && ziel !== '.') {
      try { await client.cd(ziel); } catch { throw new Error('Ordner „' + ziel + '“ gibt es auf dem Server nicht. Bei Hostinger heißt er meist public_html.'); }
    }
  }
  function uebersetze(e) {
    const m = String((e && e.message) || e);
    if (/530|Login|authentication/i.test(m)) return new Error('FTP-Anmeldung abgelehnt: Benutzer oder Passwort falsch.');
    if (/ENOTFOUND|EAI_AGAIN/.test(m)) return new Error('FTP-Server nicht gefunden – Adresse prüfen (bei Hostinger z. B. ftp.deinedomain.de oder die IP aus hPanel).');
    if (/ETIMEDOUT|Timeout/i.test(m)) return new Error('FTP-Server antwortet nicht (Zeitüberschreitung).');
    if (/ECONNREFUSED/.test(m)) return new Error('FTP-Verbindung abgelehnt – Port prüfen (meist 21).');
    return new Error('FTP: ' + m);
  }

  async function existiert(client, rel) {
    try { await client.size(rel); return true; } catch { return false; }
  }

  async function hochladen(client, dateien, projektId, schritt, von, bis) {
    const ordner = new Set();
    let i = 0;
    // index.php zuletzt: so läuft während des Hochladens noch der alte Stand
    dateien.sort((a, b) => (a === 'index.php') - (b === 'index.php') || a.localeCompare(b));
    for (const rel of dateien) {
      const dir = path.posix.dirname(rel);
      if (dir !== '.' && !ordner.has(dir)) {
        await client.ensureDir(dir); // wechselt hinein – zurück zur Projektwurzel
        await zurueck(client);
        ordner.add(dir);
      }
      await client.uploadFrom(path.join(siteDir, rel), rel);
      i++;
      if (i % 5 === 0 || i === dateien.length) meld(projektId, schritt, 'Lade hoch: ' + i + ' / ' + dateien.length, Math.round(von + (bis - von) * (i / dateien.length)));
    }
  }
  async function zurueck(client) { await client.cd(client.wurzel || '/'); }

  async function textHoch(client, rel, text) {
    const { Readable } = require('stream');
    await client.uploadFrom(Readable.from([Buffer.from(text)]), rel);
  }

  /* ------------------------------------------------ Verbindung testen */
  async function testen(projektId, passwort) {
    const p = store.get(projektId);
    const client = await verbinde(p, passwort);
    try {
      const liste = await client.list();
      const namen = liste.map((x) => x.name);
      return {
        ok: true, pfad: await client.pwd(), unverschluesselt: !!client.unverschluesselt,
        dateien: namen.slice(0, 40),
        installiert: namen.includes('_data') && await existiert(client, '_data/config.php'),
        fremd: namen.filter((n) => !['.', '..', '.htaccess', 'index.php', '_app', '_data', 'assets', 'robots.txt', 'manager', 'default.php', 'cgi-bin', '.well-known'].includes(n)).slice(0, 10),
      };
    } finally { client.close(); }
  }

  /* ------------------------------------------------ Installieren */
  async function installieren(projektId, opts = {}) {
    let p = store.get(projektId);
    const baseUrl = (p.baseUrl || baseUrlAus(p.domain)).replace(/\/+$/, '');
    if (!baseUrl) throw new Error('Bitte zuerst die Domain eintragen.');
    if (!fs.existsSync(siteDir)) throw new Error('Website-Code fehlt im Manager (site-code).');
    if (opts.ftpPass) store.patchSecrets(projektId, { ftpPass: opts.ftpPass });
    meld(projektId, 'verbinden', 'Verbinde mit dem Server …', 2);
    const client = await verbinde(p);
    const ergebnis = { schritte: [], warnungen: [] };
    try {
      const schonDa = await existiert(client, '_data/config.php');
      let sec = store.readSecrets(projektId);
      if (schonDa && !opts.ueberschreiben) {
        if (!sec.managerToken) throw new Error('Auf dem Server ist schon eine Installation, aber dieser Manager hat ihren Schlüssel nicht. Schlüssel-Datei einspielen (System → Schlüssel) oder „Neu installieren“ wählen (alle Daten auf dem Server werden dann unlesbar).');
        ergebnis.schritte.push('Bestehende Installation gefunden – nur Programmcode wird aktualisiert.');
      }
      // 1) Programmcode
      const man = codeManifest(siteDir);
      meld(projektId, 'hochladen', 'Lade Programmdateien hoch …', 5);
      await hochladen(client, Object.keys(man), projektId, 'hochladen', 5, 80);
      ergebnis.schritte.push(Object.keys(man).length + ' Dateien hochgeladen');
      // 2) Schlüssel + config.php (nur bei neuer Installation)
      if (!schonDa || opts.ueberschreiben) {
        meld(projektId, 'schluessel', 'Erzeuge Schlüssel …', 82);
        const neu = makeSecrets();
        sec = store.patchSecrets(projektId, { ...neu, baseUrl });
        await client.ensureDir('_data'); await zurueck(client);
        if (opts.ueberschreiben) { try { await client.remove('_data/sis.sqlite'); } catch { /* war nicht da */ } }
        await textHoch(client, '_data/config.php', configPhp(sec, { baseUrl, cookieSecure: baseUrl.startsWith('https://'), vapidSubject: 'mailto:' + (p.kontaktEmail || 'kontakt@' + new URL(baseUrl).hostname) }));
        ergebnis.schritte.push('Schlüssel erzeugt und _data/config.php geschrieben');
      }
      await client.ensureDir('assets/media'); await zurueck(client);
      p = store.save({ ...store.get(projektId), baseUrl, codeStand: { version: ctx.versions.bundle, hashes: man, am: new Date().toISOString() }, installiert: new Date().toISOString() });
    } finally { client.close(); }

    // 3) Prüfen
    meld(projektId, 'pruefen', 'Prüfe die Website …', 88);
    const pr = await pruefen(projektId);
    ergebnis.pruefung = pr;
    if (!pr.ok) {
      ergebnis.ok = false;
      if (opts.inhaber && opts.inhaber.username) ergebnis.warnungen.push('Dein Inhaber-Zugang wurde noch nicht angelegt, weil die Website nicht erreichbar war. Sobald die Prüfung grün ist: Team & Alarm → Zugänge → Zugang anlegen (Rolle Inhaber).');
      meld(projektId, 'fertig', 'Installiert, aber die Prüfung zeigt Probleme.', 100);
      return ergebnis;
    }

    // 4) Inhaber-Zugang für den Web-Admin (/team)
    if (opts.inhaber && opts.inhaber.username && opts.inhaber.password) {
      meld(projektId, 'zugang', 'Lege Inhaber-Zugang an …', 94);
      try {
        await api(projektId, 'POST', '/accounts', { username: opts.inhaber.username, password: opts.inhaber.password, display_name: opts.inhaber.name || opts.inhaber.username, role: 'owner' });
        ergebnis.schritte.push('Inhaber-Zugang „' + opts.inhaber.username + '“ angelegt');
      } catch (e) { ergebnis.warnungen.push('Inhaber-Zugang: ' + e.message); }
    }
    ergebnis.ok = true;
    meld(projektId, 'fertig', 'Fertig.', 100);
    return ergebnis;
  }

  /* ------------------------------------------------ Prüfen */
  async function pruefen(projektId) {
    const p = store.get(projektId);
    let base = (p.baseUrl || baseUrlAus(p.domain)).replace(/\/+$/, '');
    const punkte = [];
    const add = (name, ok, hinweis) => punkte.push({ name, ok: !!ok, hinweis: ok ? '' : hinweis || '' });
    let h = await remote.probe(base + '/healthz');
    const alt = remote.alternativ(base);
    if (h.status === 0 && alt) {
      // Domain hier am Rechner noch nicht umgestellt? Dann über www (bzw. ohne www) weiterprüfen
      const h2 = await remote.probe(alt + '/healthz');
      if (h2.status === 200 && h2.text.trim() === 'ok') {
        add('Domain ' + base.replace(/^https?:\/\//, '') + ' von diesem Rechner aus erreichbar', false,
          'Noch nicht – aber ' + alt.replace(/^https?:\/\//, '') + ' funktioniert schon. Der DNS-Speicher deines Internetanbieters kennt die neue Adresse noch nicht (dauert meist bis zu 3 Stunden, selten bis 24). Der Manager arbeitet so lange über ' + alt.replace(/^https?:\/\//, '') + '.');
        base = alt; h = h2;
      }
    }
    add('Website antwortet', h.status === 200 && h.text.trim() === 'ok',
      h.status === 0 ? 'Nicht erreichbar (' + (h.fehler || '') + '). Zeigt die Domain schon auf den Hoster? SSL-Zertifikat aktiv?' : 'Antwort ' + h.status + ' – PHP läuft nicht oder die .htaccess fehlt.');
    let ping = null;
    try { ping = await api(projektId, 'GET', '/ping'); } catch (e) { add('Manager-Schlüssel wird angenommen', false, e.message); }
    if (ping) {
      add('Manager-Schlüssel wird angenommen', true);
      // sodium ist ab Website 2.0.1 verzichtbar (AES-GCM über OpenSSL als Ersatz)
      const ersetzbar = (k) => k === 'sodium' && ping.crypto === 'openssl';
      const fehlt = Object.entries(ping.extensions || {}).filter(([k, v]) => !v && !ersetzbar(k)).map(([k]) => k);
      add('PHP ' + ping.php + ' mit allen Erweiterungen', !fehlt.length && /^8\.[1-9]/.test(ping.php), 'Fehlt: ' + (fehlt.join(', ') || 'PHP 8.1 oder neuer') + ' – im hPanel unter „PHP-Konfiguration“ einschalten.'
        + (fehlt.includes('sodium') && !ping.crypto ? ' Ohne sodium können auf dieser Website-Version keine Meldungen gespeichert werden – „Website-Code aktualisieren“ behebt das.' : ''));
      add('Verschlüsselung der Meldungen', ping.crypto === 'sodium' || ping.crypto === 'openssl',
        ping.crypto === 'keins' ? 'Weder sodium noch OpenSSL/AES-GCM verfügbar – Hoster fragen.' : 'Unbekannt – Website-Code aktualisieren.');
      add('Datenordner beschreibbar', ping.data_writable && ping.media_writable, '_data/ oder assets/media/ sind nicht beschreibbar (Rechte 755).');
      add('Bildverarbeitung (WebP)', ping.webp, 'GD ohne WebP – Fotos werden trotzdem angenommen, aber größer gespeichert.');
    }
    const geheim = await remote.probe(base + '/_data/config.php');
    add('Schlüsseldatei ist gesperrt', geheim.status === 403 || geheim.status === 404, 'Antwort ' + geheim.status + ' – die .htaccess-Regeln greifen nicht. Bitte melden, bevor echte Daten eingehen.');
    const db = await remote.probe(base + '/_data/sis.sqlite', { text: false });
    add('Datenbank ist gesperrt', db.status === 403 || db.status === 404, 'Antwort ' + db.status);
    const app = await remote.probe(base + '/_app/bootstrap.php');
    add('Programmordner ist gesperrt', app.status === 403 || app.status === 404, 'Antwort ' + app.status);
    if (base.startsWith('https://')) {
      const http = await remote.probe(base.replace('https://', 'http://') + '/healthz', { redirect: 'manual' });
      add('http leitet auf https um', http.status === 301 || http.status === 302 || http.status === 308 || http.status === 0, 'Antwort ' + http.status);
    }
    const ok = punkte.every((x) => x.ok || /WebP|https um|von diesem Rechner/.test(x.name));
    store.save({ ...store.get(projektId), letztePruefung: { am: new Date().toISOString(), ok, punkte } });
    return { ok, punkte, ping };
  }

  /* ------------------------------------------------ Code aktualisieren */
  async function codeAktualisieren(projektId) {
    const p = store.get(projektId);
    const neu = codeManifest(siteDir);
    const alt = (p.codeStand && p.codeStand.hashes) || {};
    const geaendert = Object.keys(neu).filter((k) => neu[k] !== alt[k]);
    const weg = Object.keys(alt).filter((k) => !(k in neu) && !GESCHUETZT.some((re) => re.test(k)));
    if (!geaendert.length && !weg.length) return { ok: true, hochgeladen: 0, geloescht: 0, hinweis: 'Die Website ist schon auf dem Stand dieses Managers.' };
    meld(projektId, 'verbinden', 'Verbinde …', 2);
    const client = await verbinde(p);
    try {
      if (!(await existiert(client, '_data/config.php'))) throw new Error('Auf dem Server ist keine Installation. Bitte „Website installieren“ benutzen.');
      await hochladen(client, geaendert, projektId, 'hochladen', 5, 90);
      for (const rel of weg) { try { await client.remove(rel); } catch { /* schon weg */ } }
    } finally { client.close(); }
    store.save({ ...store.get(projektId), codeStand: { version: ctx.versions.bundle, hashes: neu, am: new Date().toISOString() } });
    meld(projektId, 'fertig', 'Fertig.', 100);
    const pr = await pruefen(projektId);
    return { ok: pr.ok, hochgeladen: geaendert.length, geloescht: weg.length, pruefung: pr };
  }

  /** Was würde eine Aktualisierung ändern? (ohne Verbindung) */
  function codeVergleich(projektId) {
    const p = store.get(projektId);
    const neu = codeManifest(siteDir);
    const alt = (p.codeStand && p.codeStand.hashes) || {};
    return {
      serverVersion: p.codeStand ? p.codeStand.version : null, managerVersion: ctx.versions.bundle,
      geaendert: Object.keys(neu).filter((k) => neu[k] !== alt[k]).length,
      geloescht: Object.keys(alt).filter((k) => !(k in neu)).length,
      nieInstalliert: !p.codeStand,
    };
  }

  /* ------------------------------------------------ Domain wechseln */
  async function domainWechseln(projektId, neueDomain) {
    const p = store.get(projektId);
    const baseUrl = baseUrlAus(neueDomain);
    if (!/^https?:\/\/([a-z0-9.-]+\.[a-z]{2,}|localhost|\d+\.\d+\.\d+\.\d+)(:\d+)?$/i.test(baseUrl)) throw new Error('Ungültige Domain.');
    const sec = store.readSecrets(projektId);
    if (!sec.encKey) throw new Error('Ohne die Schlüssel dieser Installation lässt sich die Domain nicht umstellen.');
    const client = await verbinde(p);
    try {
      await textHoch(client, '_data/config.php', configPhp(sec, { baseUrl, cookieSecure: baseUrl.startsWith('https://'), vapidSubject: 'mailto:' + (p.kontaktEmail || 'kontakt@' + new URL(baseUrl).hostname) }));
    } finally { client.close(); }
    store.patchSecrets(projektId, { baseUrl });
    store.save({ ...store.get(projektId), domain: neueDomain.replace(/^https?:\/\//, '').replace(/\/+$/, ''), baseUrl, domainAlt: p.domain });
    return pruefen(projektId);
  }

  /* ------------------------------------------------ Manager-Update auf die Website legen */
  async function managerUpdateHochladen(projektId, ordner) {
    const manFile = path.join(ordner, 'manifest.json');
    if (!fs.existsSync(manFile) || !fs.existsSync(path.join(ordner, 'manifest.sig'))) throw new Error('In diesem Ordner liegt kein Update-Paket (manifest.json + manifest.sig fehlen).');
    const man = JSON.parse(fs.readFileSync(manFile, 'utf8'));
    const pub = path.join(__dirname, 'update-pubkey.pem');
    const sig = Buffer.from(fs.readFileSync(path.join(ordner, 'manifest.sig'), 'utf8').trim(), 'base64');
    if (fs.existsSync(pub) && !crypto.verify(null, fs.readFileSync(manFile), fs.readFileSync(pub, 'utf8'), sig)) throw new Error('Die Signatur des Update-Pakets passt nicht zu diesem Manager.');
    const p = store.get(projektId);
    const client = await verbinde(p);
    try {
      await client.ensureDir('manager/b'); await zurueck(client);
      let i = 0;
      for (const f of man.files) {
        const quelle = path.join(ordner, 'b', f.h + '.bin');
        if (!fs.existsSync(quelle)) throw new Error('Datei fehlt im Paket: ' + f.p);
        if (!(await existiert(client, 'manager/b/' + f.h + '.bin'))) await client.uploadFrom(quelle, 'manager/b/' + f.h + '.bin');
        i++;
        if (i % 10 === 0) meld(projektId, 'hochladen', 'Update-Dateien: ' + i + ' / ' + man.files.length, Math.round((i / man.files.length) * 90));
      }
      // Signatur und Liste zuletzt – erst dann sehen andere Manager das Update
      await client.uploadFrom(path.join(ordner, 'manifest.sig'), 'manager/manifest.sig');
      await client.uploadFrom(manFile, 'manager/manifest.json');
    } finally { client.close(); }
    meld(projektId, 'fertig', 'Update ' + man.version + ' liegt auf der Website.', 100);
    return { ok: true, version: man.version, dateien: man.files.length };
  }

  /* ------------------------------------------------ API mit Projekt-Schlüssel */
  function api(projektId, method, pfad, body, opts) {
    const p = store.get(projektId);
    if (!p) throw new Error('Projekt nicht gefunden');
    const sec = store.readSecrets(projektId);
    return remote.request(p.baseUrl || baseUrlAus(p.domain), sec.managerToken, method, pfad, body, opts);
  }

  return { testen, installieren, pruefen, codeAktualisieren, codeVergleich, domainWechseln, managerUpdateHochladen, api, baseUrlAus, codeManifest };
};
