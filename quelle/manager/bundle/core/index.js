'use strict';
// Kern des App-Pakets: alle Befehle, die die Oberfläche über window.k.call()
// aufrufen kann. Die Hülle (shell/main.js) lädt diese Datei und reicht ctx herein.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const makeStore = require('./store');
const makeDeploy = require('./deploy');
const remote = require('./remote');
const Theme = require('../shared/theme');
const Blocks = require('../shared/blocks');
const Vorlagen = require('../shared/vorlagen');

const TEILE = ['site', 'seo', 'design', 'layout', 'icons', 'seiten', 'sponsoren'];

module.exports = function setup(ctx) {
  const store = makeStore(ctx);
  const deploy = makeDeploy(ctx, store);
  const siteDir = path.join(ctx.paths.bundle, 'site-code');
  const tmpDir = path.join(ctx.paths.userData, 'tmp');

  let katalogCache = null;
  function katalog() {
    if (!katalogCache) {
      try { katalogCache = JSON.parse(fs.readFileSync(path.join(siteDir, 'assets', 'fonts', 'katalog.json'), 'utf8')); } catch { katalogCache = { schriften: [] }; }
    }
    return katalogCache;
  }
  const hash = (v) => crypto.createHash('sha256').update(JSON.stringify(v === undefined ? null : v)).digest('hex').slice(0, 16);

  /* ------------------------------------------------ Eigene Schriften
     Liegen global im Benutzerordner (für alle Projekte):
     <userData>/schriften/liste.json + Schriftdateien. Beim Veröffentlichen
     werden benutzte eigene Schriften in die Medien der Website hochgeladen. */
  const schriftDir = path.join(ctx.paths.userData, 'schriften');
  const SCHRIFT_ART = { wOF2: 'woff2', wOFF: 'woff', OTTO: 'otf', true: 'ttf', '\u0000\u0001\u0000\u0000': 'ttf' };
  const SCHRIFT_MIME = { woff2: 'font/woff2', woff: 'font/woff', ttf: 'font/ttf', otf: 'font/otf' };
  function schriftListe() {
    try { return JSON.parse(fs.readFileSync(path.join(schriftDir, 'liste.json'), 'utf8')); } catch { return []; }
  }
  function schriftListeSpeichern(l) {
    fs.mkdirSync(schriftDir, { recursive: true });
    fs.writeFileSync(path.join(schriftDir, 'liste.json'), JSON.stringify(l, null, 2));
  }
  const fileUrl = (p) => 'file:///' + p.split(path.sep).join('/');
  /** Eingebaute + eigene Schriften; eigene mit Dateiadressen nach Wunsch (lokal oder Website). */
  function katalogVoll(adresse) {
    const eigene = schriftListe().map((s) => ({
      ...s, eigen: true,
      dateien: Object.fromEntries(Object.entries(s.dateien || {}).map(([w, d]) => [w, adresse ? adresse(s, w, d) : fileUrl(path.join(schriftDir, d))])),
    }));
    return { ...katalog(), schriften: [...(katalog().schriften || []), ...eigene] };
  }
  /** Für die Website: benutzte eigene Schriften hochladen (einmal je Datei) und Katalog mit Website-Adressen liefern. */
  async function katalogFuerWebsite(id, design) {
    const benutzt = new Set([design.fonts && design.fonts.head, design.fonts && design.fonts.body, design.fonts && design.fonts.mono]);
    const p = store.get(id);
    const hoch = { ...(p.schriftUploads || {}) };
    let geaendert = false;
    for (const s of schriftListe()) {
      if (!benutzt.has(s.id)) continue;
      for (const [w, datei] of Object.entries(s.dateien || {})) {
        const buf = fs.readFileSync(path.join(schriftDir, datei));
        const h2 = crypto.createHash('sha256').update(buf).digest('hex').slice(0, 16);
        const key = s.id + '@' + w;
        if (hoch[key] && hoch[key].hash === h2) continue;
        const sec = store.readSecrets(id);
        const r = await remote.upload(p.baseUrl, sec.managerToken, '/media', buf, datei, SCHRIFT_MIME[s.format] || 'application/octet-stream', { name: datei, kind: 'schrift' });
        hoch[key] = { hash: h2, url: r.url };
        geaendert = true;
      }
    }
    if (geaendert) store.save({ ...store.get(id), schriftUploads: hoch });
    return katalogVoll((s, w) => (hoch[s.id + '@' + w] || {}).url || '');
  }

  /* ------------------------------------------------ Entwürfe */
  function standardEntwurf(d) {
    const name = d.name || 'uffjepasst';
    const uff = d.preset === 'uffjepasst';
    const layout = Vorlagen.layout();
    if (uff) layout.logo = { url: '/assets/art/uffjepasst-zeichen.svg', w: 256, h: 256 };
    return {
      site: { name, tagline: 'Anonym melden. Schnell Hilfe bekommen.', contact_email: d.kontaktEmail || '', lang: 'de' },
      seo: { description: '', image: '' },
      design: Theme.normalize({ preset: d.preset || 'nacht' }),
      designExtra: '',
      layout,
      // Hausstil uffjepasst: Logo und Icons liegen schon im Website-Code (assets/art)
      icons: uff ? { svg: '/assets/art/uffjepasst-zeichen.svg', png32: '/assets/art/uffjepasst-32.png', apple: '/assets/art/uffjepasst-180.png', i192: '/assets/art/uffjepasst-192.png', i512: '/assets/art/uffjepasst-512.png' } : null,
      seiten: Vorlagen.seiten({ name, domain: d.domain, betreiber: { email: d.kontaktEmail }, stil: uff ? 'uffjepasst' : '' }),
      sponsoren: { title: 'Unterstützt von', items: [], donate: { text: 'Unterstützen', url: '' } },
      recht: { betreiber: { email: d.kontaktEmail || '' }, hoster: {} },
    };
  }
  function offen(p) {
    if (!p || !p.entwurf) return [];
    const v = p.veroeffentlicht || {};
    return TEILE.filter((t) => hash(teilFuerServer(p, t)) !== (v[t] || ''));
  }
  // Was beim Veröffentlichen eines Teils an den Server geht
  function teilFuerServer(p, teil) {
    const e = p.entwurf;
    switch (teil) {
      case 'site': return e.site;
      case 'seo': return e.seo;
      case 'design': return { json: e.design, extra: e.designExtra || '' };
      case 'layout': return e.layout;
      case 'icons': return e.icons || null;
      case 'seiten': return e.seiten;
      case 'sponsoren': return e.sponsoren;
      default: return null;
    }
  }
  function zusammenfassung(p) {
    return {
      id: p.id, name: p.name, domain: p.domain, baseUrl: p.baseUrl || deploy.baseUrlAus(p.domain), farbe: p.farbe || '',
      installiert: !!p.installiert, hatSchluessel: p.hatSchluessel, offen: offen(p), letztePruefung: p.letztePruefung || null,
    };
  }

  /* ------------------------------------------------ Veröffentlichen */
  async function veroeffentlichen(id, nurTeile, erzwingen) {
    const p = store.get(id);
    if (!p) throw new Error('Projekt nicht gefunden');
    const e = p.entwurf;
    const teile = (nurTeile && nurTeile.length ? nurTeile : offen(p));
    const api = (m, pf, b) => deploy.api(id, m, pf, b);
    // Hat seit unserem letzten Veröffentlichen ein anderer Manager veröffentlicht?
    let stand = null;
    try { stand = (await api('GET', '/stand')).stand; } catch { /* ältere Website ohne /stand */ }
    if (!erzwingen && stand && stand.rev && p.serverRev && stand.rev !== p.serverRev) {
      throw new Error('KONFLIKT:' + JSON.stringify({ am: stand.am, geraet: stand.geraet, teile: stand.teile }));
    }
    const erledigt = [];
    for (const t of teile) {
      ctx.emit('fortschritt', { projekt: id, schritt: 'veroeffentlichen', text: 'Veröffentliche ' + t + ' …', prozent: Math.round((erledigt.length / teile.length) * 100) });
      if (t === 'site') await api('PUT', '/settings/site', { value: e.site });
      if (t === 'seo') await api('PUT', '/settings/seo', { value: e.seo });
      if (t === 'design') {
        const css = Theme.toCss(e.design, await katalogFuerWebsite(id, e.design), { extra: e.designExtra || '' });
        await api('PUT', '/settings/design', { value: { json: e.design, css } });
      }
      if (t === 'layout') {
        await api('PUT', '/settings/layout', { value: { json: e.layout, header_html: Blocks.renderHeader(e.site, e.layout), footer_html: Blocks.renderFooter(e.site, e.layout) } });
      }
      if (t === 'icons') await api('PUT', '/settings/icons', { value: e.icons || null });
      if (t === 'sponsoren') await api('PUT', '/settings/sponsors', { value: e.sponsoren });
      if (t === 'seiten') {
        const server = (await api('GET', '/pages')).pages || [];
        const slugs = new Set();
        for (const s of e.seiten) {
          const r = Blocks.renderPage(s);
          slugs.add(s.slug);
          await api('PUT', '/pages/' + (s.slug === '' ? '_start' : s.slug), { title: s.title, kind: s.kind, html: r.html, css: r.css, blocks: s.blocks, meta: s.meta || {}, published: s.published !== false });
        }
        for (const s of server) if (!slugs.has(s.slug)) await api('DELETE', '/pages/' + (s.slug === '' ? '_start' : s.slug));
      }
      erledigt.push(t);
    }
    // Header/Footer hängen am Seitennamen: bei Namensänderung Layout mitschicken
    const frisch = store.get(id);
    const v = { ...(frisch.veroeffentlicht || {}) };
    for (const t of erledigt) v[t] = hash(teilFuerServer(frisch, t));
    v.am = new Date().toISOString();
    let rev = frisch.serverRev || null;
    try { rev = (await api('PUT', '/stand', { geraet: require('os').hostname(), teile: erledigt })).stand.rev; } catch { /* ältere Website */ }
    store.save({ ...frisch, veroeffentlicht: v, serverRev: rev });
    ctx.emit('fortschritt', { projekt: id, schritt: 'veroeffentlichen', text: 'Veröffentlicht.', prozent: 100 });
    return { ok: true, teile: erledigt };
  }

  /* ------------------------------------------------ Dateien */
  const MIME = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.json': 'application/json', '.pdf': 'application/pdf' };
  function dateiInfo(pfad) {
    const ext = path.extname(pfad).toLowerCase();
    const st = fs.statSync(pfad);
    const info = { pfad, name: path.basename(pfad), groesse: st.size, mime: MIME[ext] || 'application/octet-stream' };
    if (st.size <= 20 * 1024 * 1024) {
      const buf = fs.readFileSync(pfad);
      if (ext === '.svg' || ext === '.json' || ext === '.txt' || ext === '.md') info.text = buf.toString('utf8');
      if (info.mime.startsWith('image/')) info.dataUrl = 'data:' + info.mime + ';base64,' + buf.toString('base64');
    }
    return info;
  }
  function dataUrlZuBuffer(u) {
    const m = String(u || '').match(/^data:([^;,]+)?(;base64)?,(.*)$/s);
    if (!m) throw new Error('Ungültige Daten');
    return { mime: m[1] || 'application/octet-stream', buffer: m[2] ? Buffer.from(m[3], 'base64') : Buffer.from(decodeURIComponent(m[3])) };
  }
  async function speichernDialog(vorschlag, filter) {
    const r = await ctx.dialog.showSaveDialog(ctx.win(), { defaultPath: path.join(ctx.app.getPath('documents'), vorschlag || 'datei'), filters: filter || [] });
    return r.canceled ? null : r.filePath;
  }

  /* ------------------------------------------------ PDF & Druck */
  function druckDatei(html) {
    fs.mkdirSync(tmpDir, { recursive: true });
    const f = path.join(tmpDir, 'druck-' + Date.now() + '.html');
    // Schriften als echte Dateipfade, damit sie im versteckten Fenster laden
    const fontBase = 'file:///' + path.join(siteDir, 'assets', 'fonts').split(path.sep).join('/') + '/';
    fs.writeFileSync(f, String(html).split('%%FONTS%%').join(fontBase));
    return f;
  }
  async function versteckt(html) {
    const w = new ctx.BrowserWindow({ show: false, width: 1200, height: 1600, webPreferences: { sandbox: true, contextIsolation: true, javascript: false } });
    const f = druckDatei(html);
    await w.loadFile(f);
    await w.webContents.executeJavaScript('document.fonts ? document.fonts.ready.then(() => 1) : 1', true).catch(() => 1);
    await new Promise((r) => setTimeout(r, 300));
    return { w, f };
  }

  /* ------------------------------------------------ Befehle */
  const h = {
    'app.info': () => ({
      versions: ctx.versions, update: ctx.updater.state(), updateUrl: ctx.updater.url(),
      settings: store.settings(), projekte: store.list().map(zusammenfassung), sicher: store.sicher(),
      userData: ctx.paths.userData, katalog: katalogVoll(), presets: Theme.PRESETS,
      fontBase: 'file:///' + path.join(siteDir, 'assets', 'fonts').split(path.sep).join('/') + '/',
    }),
    'app.einstellungen': (patch) => store.saveSettings(patch || {}),
    'app.oeffnen': (url) => { if (/^https?:\/\//.test(url)) ctx.shell.openExternal(url); },
    'app.ordnerZeigen': (wo) => ctx.shell.openPath(wo === 'daten' ? ctx.paths.userData : wo),
    'app.siteCss': () => fs.readFileSync(path.join(siteDir, 'assets', 'css', 'site.css'), 'utf8'),

    'update.pruefen': () => ctx.updater.check(),
    'update.neustart': () => ctx.updater.relaunch(),
    'update.quelle': (id) => {
      const p = id ? store.get(id) : null;
      const url = p ? (p.baseUrl || deploy.baseUrlAus(p.domain)) + '/manager/' : '';
      store.saveSettings({ updateUrl: url, updateProjekt: id || '' });
      return url;
    },

    /* Projekte */
    'projekt.liste': () => store.list().map(zusammenfassung),
    'projekt.get': (id) => { const p = store.get(id); if (!p) throw new Error('Projekt nicht gefunden'); return { ...p, offen: offen(p) }; },
    'projekt.anlegen': (d) => {
      d = d || {};
      const domain = String(d.domain || '').trim().replace(/^https?:\/\//, '').replace(/\/+$/, '').toLowerCase();
      const p = store.create({ name: d.name || domain || 'Neues Projekt', domain, baseUrl: deploy.baseUrlAus(domain), farbe: d.farbe || '', kontaktEmail: d.kontaktEmail || '', ftp: { host: '', user: '', port: 21, pfad: 'public_html', secure: 'auto' }, entwurf: standardEntwurf({ ...d, domain }) });
      if (!store.settings().aktiv) store.saveSettings({ aktiv: p.id });
      if (!store.settings().updateUrl && p.baseUrl) h['update.quelle'](p.id);
      return zusammenfassung(p);
    },
    'projekt.duplizieren': (id, d) => {
      const alt = store.get(id);
      if (!alt) throw new Error('Projekt nicht gefunden');
      const domain = String((d && d.domain) || '').trim().replace(/^https?:\/\//, '').replace(/\/+$/, '').toLowerCase();
      const entwurf = JSON.parse(JSON.stringify(alt.entwurf));
      entwurf.site.name = (d && d.name) || entwurf.site.name;
      entwurf.icons = null; // Bilder liegen auf der alten Website
      const p = store.create({ name: (d && d.name) || alt.name + ' (Kopie)', domain, baseUrl: deploy.baseUrlAus(domain), farbe: alt.farbe, ftp: { ...alt.ftp, pfad: alt.ftp ? alt.ftp.pfad : 'public_html' }, entwurf });
      return zusammenfassung(p);
    },
    'projekt.speichern': (id, patch) => {
      const p = store.get(id);
      if (!p) throw new Error('Projekt nicht gefunden');
      const erlaubt = ['name', 'farbe', 'ftp', 'kontaktEmail', 'notizen'];
      const neu = { ...p };
      for (const k of erlaubt) if (patch && k in patch) neu[k] = patch[k];
      if (patch && patch.domain !== undefined && !p.installiert) {
        neu.domain = String(patch.domain).trim().replace(/^https?:\/\//, '').replace(/\/+$/, '').toLowerCase();
        neu.baseUrl = deploy.baseUrlAus(neu.domain);
      }
      if (patch && patch.baseUrl !== undefined && /^https?:\/\//.test(patch.baseUrl)) neu.baseUrl = patch.baseUrl.replace(/\/+$/, '');
      if (patch && patch.ftpPass) store.patchSecrets(id, { ftpPass: patch.ftpPass });
      return zusammenfassung(store.save(neu));
    },
    'projekt.loeschen': (id) => {
      const ziel = store.remove(id);
      if (store.settings().aktiv === id) store.saveSettings({ aktiv: (store.list()[0] || {}).id || '' });
      return { ok: true, papierkorb: ziel };
    },
    'projekt.aktiv': (id) => store.saveSettings({ aktiv: id }),

    /* Entwürfe */
    'entwurf.speichern': (id, teil, wert) => {
      const p = store.get(id);
      if (!p) throw new Error('Projekt nicht gefunden');
      if (!['site', 'seo', 'design', 'designExtra', 'layout', 'icons', 'seiten', 'sponsoren', 'recht'].includes(teil)) throw new Error('Unbekannter Teil: ' + teil);
      p.entwurf[teil] = wert;
      const s = store.save(p);
      return { offen: offen(s) };
    },
    'entwurf.verwerfen': async (id, teil) => {
      // Stand vom Server holen
      const p = store.get(id);
      if (teil === 'seiten') {
        const pages = (await deploy.api(id, 'GET', '/pages')).pages || [];
        p.entwurf.seiten = pages.map((x) => ({ slug: x.slug, title: x.title, kind: x.kind, blocks: x.blocks || [], css: '', meta: x.meta || {}, published: !!x.published }));
      } else {
        const s = (await deploy.api(id, 'GET', '/settings')).settings;
        if (teil === 'site') p.entwurf.site = s.site;
        if (teil === 'seo') p.entwurf.seo = s.seo;
        if (teil === 'design' && s.design && s.design.json) p.entwurf.design = s.design.json;
        if (teil === 'layout' && s.layout && s.layout.json) p.entwurf.layout = s.layout.json;
        if (teil === 'icons') p.entwurf.icons = s.icons;
        if (teil === 'sponsoren') p.entwurf.sponsoren = s.sponsors;
      }
      store.save(p);
      return h['projekt.get'](id);
    },
    'entwurf.standardseiten': (id, nurSlug, stil) => {
      const p = store.get(id);
      const r = p.entwurf.recht || {};
      const neu = Vorlagen.seiten({ name: p.entwurf.site.name, domain: p.domain, betreiber: r.betreiber, hoster: r.hoster, sms: r.sms, aufbewahrung: r.aufbewahrung, stil: stil || '' }, nurSlug);
      return neu;
    },
    'veroeffentlichen': (id, teile, erzwingen) => veroeffentlichen(id, teile, erzwingen),

    /* Website / API */
    'api': (id, method, pfad, body) => deploy.api(id, method || 'GET', pfad, body),
    'api.binaer': async (id, pfad) => {
      const r = await deploy.api(id, 'GET', pfad, null, { binary: true, timeout: 60000 });
      return { mime: r.mime, base64: r.buffer.toString('base64') };
    },
    'api.herunterladen': async (id, pfad, vorschlag, filter) => {
      const ziel = await speichernDialog(vorschlag, filter);
      if (!ziel) return null;
      const r = await deploy.api(id, 'GET', pfad, null, { binary: true, timeout: 180000 });
      fs.writeFileSync(ziel, r.buffer || JSON.stringify(r, null, 2));
      return ziel;
    },
    'medien.hochladen': async (id, d) => {
      let buffer, mime, name = d.name || 'bild';
      if (d.dataUrl) ({ buffer, mime } = dataUrlZuBuffer(d.dataUrl));
      else if (d.pfad) { buffer = fs.readFileSync(d.pfad); mime = MIME[path.extname(d.pfad).toLowerCase()]; name = d.name || path.basename(d.pfad); }
      else if (d.text) { buffer = Buffer.from(d.text); mime = d.mime || 'image/svg+xml'; }
      const p = store.get(id);
      const sec = store.readSecrets(id);
      return remote.upload(p.baseUrl, sec.managerToken, '/media', buffer, name, mime, { name, kind: d.kind || 'bild' });
    },
    'site.pruefen': (id) => deploy.pruefen(id),
    'site.ftpTesten': (id, passwort) => deploy.testen(id, passwort),
    'site.installieren': (id, opts) => deploy.installieren(id, opts || {}),
    'site.codeVergleich': (id) => deploy.codeVergleich(id),
    'site.codeAktualisieren': (id) => deploy.codeAktualisieren(id),
    'site.domainWechseln': (id, domain) => deploy.domainWechseln(id, domain),
    // Ohne FTP: Schlüssel erzeugen und config.php zum Hochladen per Dateimanager speichern
    'site.manuellVorbereiten': async (id) => {
      const p = store.get(id);
      const baseUrl = (p.baseUrl || deploy.baseUrlAus(p.domain)).replace(/\/+$/, '');
      if (!baseUrl) throw new Error('Bitte zuerst die Domain eintragen.');
      const ziel = await speichernDialog('config.php', [{ name: 'PHP', extensions: ['php'] }]);
      if (!ziel) return null;
      let sec = store.readSecrets(id);
      if (!sec.managerToken) sec = store.patchSecrets(id, { ...require('./secrets').makeSecrets(), baseUrl });
      fs.writeFileSync(ziel, require('./secrets').configPhp(sec, { baseUrl, cookieSecure: baseUrl.startsWith('https://'), vapidSubject: 'mailto:' + (p.kontaktEmail || 'kontakt@' + new URL(baseUrl).hostname) }));
      store.save({ ...store.get(id), baseUrl, installiert: store.get(id).installiert || new Date().toISOString(), codeStand: store.get(id).codeStand || { version: ctx.versions.bundle, hashes: deploy.codeManifest(siteDir), am: new Date().toISOString(), manuell: true } });
      return ziel;
    },
    'site.managerUpdateHochladen': async (id, ordner) => {
      if (!ordner) {
        const r = await ctx.dialog.showOpenDialog(ctx.win(), { title: 'Update-Ordner wählen (enthält manifest.json)', properties: ['openDirectory'] });
        if (r.canceled) return null;
        ordner = r.filePaths[0];
      }
      return deploy.managerUpdateHochladen(id, ordner);
    },

    /* Schlüssel */
    'schluessel.exportieren': async (id) => {
      const p = store.get(id);
      const sec = { ...store.readSecrets(id) };
      delete sec.ftpPass;
      if (!sec.managerToken) throw new Error('Für dieses Projekt sind keine Schlüssel gespeichert.');
      const ziel = await speichernDialog('uffjepasst-schluessel-' + p.id + '.json', [{ name: 'Schlüssel', extensions: ['json'] }]);
      if (!ziel) return null;
      fs.writeFileSync(ziel, JSON.stringify({ typ: 'sicherissicher-schluessel', version: 2, erstellt: new Date().toISOString(), projekt: { name: p.name, domain: p.domain, baseUrl: p.baseUrl }, schluessel: sec }, null, 2));
      return ziel;
    },
    'schluessel.importieren': async (id) => {
      const r = await ctx.dialog.showOpenDialog(ctx.win(), { title: 'Schlüssel-Datei wählen', filters: [{ name: 'Schlüssel', extensions: ['json'] }], properties: ['openFile'] });
      if (r.canceled) return null;
      const d = JSON.parse(fs.readFileSync(r.filePaths[0], 'utf8'));
      if (!['sicherissicher-schluessel', 'uffjepasst-schluessel'].includes(d.typ) || !d.schluessel || !d.schluessel.managerToken) throw new Error('Das ist keine Schlüssel-Datei von uffjepasst.');
      let pid = id;
      if (!pid) pid = h['projekt.anlegen']({ name: d.projekt.name, domain: d.projekt.domain }).id;
      store.patchSecrets(pid, d.schluessel);
      const p = store.get(pid);
      store.save({ ...p, baseUrl: d.projekt.baseUrl || p.baseUrl, installiert: p.installiert || d.erstellt });
      return { id: pid };
    },
    'schluessel.token': (id, token, baseUrl) => {
      // Verbinden nur mit Manager-Schlüssel (z. B. zweiter Rechner ohne Schlüssel-Datei)
      if (!/^[A-Za-z0-9_-]{30,}$/.test(String(token || ''))) throw new Error('Der Schlüssel sieht nicht richtig aus.');
      store.patchSecrets(id, { managerToken: token });
      const p = store.get(id);
      store.save({ ...p, baseUrl: baseUrl ? baseUrl.replace(/\/+$/, '') : p.baseUrl, installiert: p.installiert || new Date().toISOString() });
      return deploy.pruefen(id);
    },
    'schluessel.zeigen': (id) => {
      const s = store.readSecrets(id);
      return s.managerToken ? { token: s.managerToken, erstellt: s.created || '' } : null;
    },

    /* Sicherung */
    'sicherung.erstellen': async (id) => {
      const r = await ctx.dialog.showOpenDialog(ctx.win(), { title: 'Ordner für die Sicherung wählen', properties: ['openDirectory', 'createDirectory'] });
      if (r.canceled) return null;
      const p = store.get(id);
      const ziel = path.join(r.filePaths[0], 'sicherung-' + p.id + '-' + new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-'));
      fs.mkdirSync(ziel, { recursive: true });
      const sec = { ...store.readSecrets(id) }; delete sec.ftpPass;
      fs.writeFileSync(path.join(ziel, 'schluessel.json'), JSON.stringify({ typ: 'sicherissicher-schluessel', version: 2, erstellt: new Date().toISOString(), projekt: { name: p.name, domain: p.domain, baseUrl: p.baseUrl }, schluessel: sec }, null, 2));
      const kopie = { ...p }; delete kopie.hatSchluessel; delete kopie.hatFtpPasswort;
      fs.writeFileSync(path.join(ziel, 'projekt.json'), JSON.stringify(kopie, null, 2));
      fs.cpSync(path.join(store.dir(id), 'flyer'), path.join(ziel, 'flyer'), { recursive: true });
      let db = 'nicht geladen';
      if (sec.managerToken) {
        try {
          const b = await deploy.api(id, 'GET', '/backup', null, { binary: true, timeout: 300000 });
          fs.writeFileSync(path.join(ziel, 'datenbank.sqlite'), b.buffer);
          db = Math.round(b.buffer.length / 1024) + ' KB';
        } catch (e) { db = 'Fehler: ' + e.message; }
      }
      fs.writeFileSync(path.join(ziel, 'LIES MICH.txt'), 'Sicherung von ' + p.name + ' (' + p.domain + ')\r\n\r\n'
        + 'schluessel.json  – GEHEIM. Ohne diese Datei sind Meldungen in der Datenbank unlesbar.\r\n'
        + 'datenbank.sqlite – alle Daten der Website (Inhalte verschlüsselt)\r\n'
        + 'projekt.json     – Entwürfe, Design, Seiten aus dem Manager\r\n'
        + 'flyer/           – gespeicherte Flyer\r\n\r\nGut wegschließen (z. B. verschlüsselter USB-Stick).\r\n');
      store.save({ ...store.get(id), letzteSicherung: new Date().toISOString() });
      return { ordner: ziel, datenbank: db };
    },

    /* Dateien */
    'datei.waehlen': async (o) => {
      o = o || {};
      const r = await ctx.dialog.showOpenDialog(ctx.win(), { title: o.titel || 'Datei wählen', filters: o.filter || [], properties: o.mehrere ? ['openFile', 'multiSelections'] : ['openFile'] });
      if (r.canceled) return [];
      return r.filePaths.map(dateiInfo);
    },
    'datei.lesen': (pfad) => dateiInfo(pfad),
    'datei.speichern': async (o) => {
      const ziel = o.ziel || await speichernDialog(o.vorschlag, o.filter);
      if (!ziel) return null;
      if (o.dataUrl) fs.writeFileSync(ziel, dataUrlZuBuffer(o.dataUrl).buffer);
      else if (o.base64) fs.writeFileSync(ziel, Buffer.from(o.base64, 'base64'));
      else fs.writeFileSync(ziel, String(o.text || ''));
      return ziel;
    },
    'datei.zeigen': (pfad) => ctx.shell.showItemInFolder(pfad),
    'schriften.liste': () => schriftListe(),
    'schriften.hinzufuegen': (o) => {
      // o = { pfad, name, gewicht (400|700), kategorie }
      const buf = fs.readFileSync(o.pfad);
      const format = SCHRIFT_ART[buf.subarray(0, 4).toString('latin1')];
      if (!format) throw new Error('Das ist keine Schriftdatei (erlaubt: WOFF2, WOFF, TTF, OTF).');
      if (buf.length > 8 * 1024 * 1024) throw new Error('Schriftdatei zu groß (max. 8 MB).');
      const name = String(o.name || '').trim().slice(0, 60);
      if (!name) throw new Error('Bitte einen Namen angeben.');
      const id = 'eigen-' + name.toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
      if ((katalog().schriften || []).some((s) => s.name.toLowerCase() === name.toLowerCase())) throw new Error('So heißt schon eine eingebaute Schrift – bitte anderen Namen wählen.');
      const gewicht = Number(o.gewicht) === 700 ? 700 : 400;
      const datei = id + '-' + gewicht + '.' + format;
      fs.mkdirSync(schriftDir, { recursive: true });
      fs.writeFileSync(path.join(schriftDir, datei), buf);
      const liste = schriftListe();
      let s = liste.find((x) => x.id === id);
      if (!s) { s = { id, name, kategorie: o.kategorie || 'eigene', weights: [], dateien: {}, format, lizenz: 'eigene Schrift', stack: 'system-ui, sans-serif', beschreibung: 'Eigene Schrift (im Manager hinzugefügt)' }; liste.push(s); }
      s.dateien[gewicht] = datei;
      s.weights = Object.keys(s.dateien).map(Number).sort();
      s.format = format;
      // Handschriften haben meist lange Ober-/Unterlängen: mehr Zeilenabstand in Überschriften
      if (o.kategorie) s.kategorie = o.kategorie;
      if (s.kategorie === 'hand') s.zeilenhoehe = 1.3; else delete s.zeilenhoehe;
      schriftListeSpeichern(liste);
      return { id, liste };
    },
    'schriften.entfernen': (id) => {
      const liste = schriftListe();
      const s = liste.find((x) => x.id === id);
      if (s) for (const d of Object.values(s.dateien || {})) fs.rmSync(path.join(schriftDir, d), { force: true });
      schriftListeSpeichern(liste.filter((x) => x.id !== id));
      return schriftListe();
    },
    'schriften.eingebettet': (ids) => {
      // @font-face mit eingebetteten Daten (für SVG-Export, damit die Datei überall gleich aussieht)
      const kat = katalog();
      let css = '';
      for (const s of schriftListe()) {
        if (!(ids || []).includes(s.id)) continue;
        for (const [w, d] of Object.entries(s.dateien || {})) {
          const datei = path.join(schriftDir, d);
          if (!fs.existsSync(datei)) continue;
          const fmt = { ttf: 'truetype', otf: 'opentype' }[s.format] || s.format;
          css += '@font-face{font-family:"' + s.name + '";src:url(data:' + (SCHRIFT_MIME[s.format] || 'font/woff2') + ';base64,' + fs.readFileSync(datei).toString('base64') + ') format("' + fmt + '");font-weight:' + w + ';font-style:normal}';
        }
      }
      for (const id of [...new Set(ids || [])]) {
        const f = (kat.schriften || []).find((x) => x.id === id);
        if (!f) continue;
        for (const w of f.weights || [400]) {
          const datei = path.join(siteDir, 'assets', 'fonts', f.id + '-' + w + '.woff2');
          if (!fs.existsSync(datei)) continue;
          css += '@font-face{font-family:"' + f.name + '";src:url(data:font/woff2;base64,' + fs.readFileSync(datei).toString('base64') + ') format("woff2");font-weight:' + w + ';font-style:normal}';
        }
        if (f.zusatz) {
          const z = path.join(siteDir, 'assets', 'fonts', f.zusatz + '.woff2');
          if (fs.existsSync(z)) css += '@font-face{font-family:"' + f.name + '";src:url(data:font/woff2;base64,' + fs.readFileSync(z).toString('base64') + ') format("woff2");font-weight:400;unicode-range:U+0038}';
        }
      }
      return css;
    },
    'pdf.erzeugen': async (o) => {
      const ziel = o.ziel || await speichernDialog(o.vorschlag || 'flyer.pdf', [{ name: 'PDF', extensions: ['pdf'] }]);
      if (!ziel) return null;
      const { w, f } = await versteckt(o.html);
      try {
        const pdf = await w.webContents.printToPDF({ printBackground: true, pageSize: { width: o.breiteMm / 25.4, height: o.hoeheMm / 25.4 }, margins: { marginType: 'none' }, preferCSSPageSize: true });
        fs.writeFileSync(ziel, pdf);
      } finally { w.destroy(); fs.rmSync(f, { force: true }); }
      return ziel;
    },
    'drucken': async (o) => {
      const { w, f } = await versteckt(o.html);
      return new Promise((resolve) => {
        w.webContents.print({ silent: false, printBackground: true }, (ok, grund) => { w.destroy(); fs.rmSync(f, { force: true }); resolve({ ok, grund }); });
      });
    },

    /* Flyer */
    'flyer.liste': (id) => store.flyerList(id),
    'flyer.speichern': (id, fl) => store.flyerSave(id, fl),
    'flyer.loeschen': (id, fid) => store.flyerDelete(id, fid),
    'vorlagen.liste': () => store.vorlagenList(),
    'vorlagen.speichern': (meta, svg) => store.vorlageSave(meta, svg),
    'vorlagen.loeschen': (vid) => store.vorlageDelete(vid),

    /* Vorschau einer Seite als vollständiges HTML (gleiche Bausteine wie die Website) */
    'vorschau.seite': (id, slug) => {
      const p = store.get(id);
      const seite = p.entwurf.seiten.find((s) => s.slug === slug) || p.entwurf.seiten[0];
      return Blocks.previewDocument({ site: p.entwurf.site, layout: p.entwurf.layout, page: seite, basis: (p.baseUrl || 'https://example.org') + '/', siteCss: fs.readFileSync(path.join(siteDir, 'assets', 'css', 'site.css'), 'utf8'), themeCss: Theme.toCss(p.entwurf.design, katalogVoll(), { fontBase: h['app.info']().fontBase, extra: p.entwurf.designExtra || '' }) });
    },

    __beforeClose: () => !store.list().some((p) => offen(p).length && p.hatSchluessel),
  };
  return h;
};
