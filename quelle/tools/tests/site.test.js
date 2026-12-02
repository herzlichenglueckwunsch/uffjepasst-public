'use strict';
// Website-Tests: echter PHP-Server, Wegwerf-Daten, Mock-Server für Push und SMS.
//   node tools/tests/site.test.js
const fs = require('fs');
const path = require('path');
const http = require('http');
const crypto = require('crypto');
const { startSite, protokoll, phpExe, phpArgs } = require('./lib');

const sharp = require(path.join(__dirname, '..', 'node_modules', 'sharp'));

/* ---------- Mock-Server (Push-Dienst, Twilio) ---------- */
function mock(antwort) {
  const calls = [];
  const server = http.createServer((req, res) => {
    const teile = [];
    req.on('data', (c) => teile.push(c));
    req.on('end', () => {
      const call = { method: req.method, url: req.url, headers: req.headers, body: Buffer.concat(teile) };
      calls.push(call);
      const a = typeof antwort === 'function' ? antwort(call) : { status: 201, body: '{}' };
      res.writeHead(a.status, { 'Content-Type': 'application/json' });
      res.end(a.body || '');
    });
  });
  return new Promise((r) => server.listen(0, '127.0.0.1', () => r({ port: server.address().port, calls, close: () => new Promise((x) => server.close(x)) })));
}

/* ---------- Push entschlüsseln wie ein Browser (RFC 8291) ---------- */
const hmac = (k, d) => crypto.createHmac('sha256', k).update(d).digest();
function pushEntschluesseln(body, ecdh, uaPub, auth) {
  const salt = body.subarray(0, 16);
  const idlen = body.readUInt8(20);
  const asPub = body.subarray(21, 21 + idlen);
  const ct = body.subarray(21 + idlen);
  const shared = ecdh.computeSecret(asPub);
  const ikm = hmac(hmac(auth, shared), Buffer.concat([Buffer.from('WebPush: info\0'), uaPub, asPub, Buffer.from([1])]));
  const prk = hmac(salt, ikm);
  const cek = hmac(prk, Buffer.concat([Buffer.from('Content-Encoding: aes128gcm\0'), Buffer.from([1])])).subarray(0, 16);
  const nonce = hmac(prk, Buffer.concat([Buffer.from('Content-Encoding: nonce\0'), Buffer.from([1])])).subarray(0, 12);
  const d = crypto.createDecipheriv('aes-128-gcm', cek, nonce);
  d.setAuthTag(ct.subarray(ct.length - 16));
  let p = Buffer.concat([d.update(ct.subarray(0, ct.length - 16)), d.final()]);
  let end = p.length - 1;
  while (end >= 0 && p[end] === 0) end--;
  if (p[end] === 2 || p[end] === 1) end--;
  return JSON.parse(p.subarray(0, end + 1).toString('utf8'));
}
function vapidPruefen(authHeader, vapidPublic) {
  const m = String(authHeader || '').match(/t=([\w.-]+)\s*,\s*k=([\w-]+)/);
  if (!m || m[2] !== vapidPublic) return null;
  const [h, p, sig] = m[1].split('.');
  const spki = Buffer.concat([Buffer.from('3059301306072a8648ce3d020106082a8648ce3d030107034200', 'hex'), Buffer.from(vapidPublic, 'base64url')]);
  const key = crypto.createPublicKey({ key: spki, format: 'der', type: 'spki' });
  const ok = crypto.verify('sha256', Buffer.from(h + '.' + p), { key, dsaEncoding: 'ieee-p1363' }, Buffer.from(sig, 'base64url'));
  return ok ? JSON.parse(Buffer.from(p, 'base64url').toString()) : null;
}

const warte = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const P = protokoll('Website (PHP) – Gesamttest');
  const pushDienst = await mock((c) => ({ status: c.url.includes('/weg') ? 410 : 201 }));
  const twilio = await mock((c) => (c.method === 'GET' ? { status: 200, body: JSON.stringify({ friendly_name: 'Testkonto', status: 'active', type: 'Trial' }) } : { status: 201, body: '{"sid":"SM1"}' }));
  const site = await startSite({ config: { twilio_api_base: 'http://127.0.0.1:' + twilio.port } });
  const B = site.base;
  const api = site.api;
  let cookie = '';
  async function team(method, pfad, body, csrf) {
    const init = { method, headers: { Cookie: cookie } };
    if (body !== undefined) { init.headers['Content-Type'] = 'application/json'; init.body = JSON.stringify(body); }
    if (csrf) init.headers['X-CSRF-Token'] = csrf;
    const r = await fetch(B + '/team/api' + pfad, init);
    return { status: r.status, data: await r.json().catch(() => ({})), headers: r.headers };
  }

  try {
    /* ---------------- Grundlagen ---------------- */
    P.abschnitt('Grundlagen & Absicherung');
    const ping = await api('GET', '/ping');
    P.check('Manager-Verbindung (ping) klappt', ping.status === 200 && ping.data.ok, ping.data);
    P.check('Alle nötigen PHP-Erweiterungen da', Object.entries(ping.data.extensions).every(([k, v]) => v || (k === 'sodium' && ping.data.crypto === 'openssl')), ping.data.extensions);
    const erwartet = String(process.env.SIS_OHNE || '').includes('sodium') ? 'openssl' : 'sodium';
    P.check('Verschlüsselung über ' + erwartet, ping.data.crypto === erwartet, ping.data.crypto);
    P.check('Manager-Schnittstelle ohne Schlüssel gesperrt', (await fetch(B + '/api/m/ping')).status === 401);
    P.check('Falscher Schlüssel wird abgelehnt', (await fetch(B + '/api/m/ping', { headers: { Authorization: 'Bearer falsch' } })).status === 401);
    P.check('Ersatzheader X-Sis-Token funktioniert (für Hoster ohne Authorization)', (await fetch(B + '/api/m/ping', { headers: { 'X-Sis-Token': site.secrets.managerToken } })).status === 200);
    P.check('_data/ (Schlüssel, Datenbank) gesperrt', (await fetch(B + '/_data/config.php')).status === 403 && (await fetch(B + '/_data/sis.sqlite')).status === 403);
    P.check('_app/ (Programmcode) gesperrt', (await fetch(B + '/_app/bootstrap.php')).status === 403);
    for (const f of ['_app/.htaccess', '_data/.htaccess', 'assets/media/.htaccess', '.htaccess']) {
      P.check('Sperrdatei vorhanden: ' + f, fs.existsSync(path.join(site.dir, f)));
    }
    const home = await fetch(B + '/');
    const homeHtml = await home.text();
    P.check('Startseite (Ersatzseite) lädt', home.status === 200 && homeHtml.includes('Event-Code'));
    P.check('Keine Cookies auf öffentlichen Seiten', !home.headers.get('set-cookie'));
    P.check('Strenge Sicherheitsrichtlinie (CSP) gesetzt', /script-src 'self'/.test(home.headers.get('content-security-policy') || ''));
    P.check('Startseite verlinkt Design (theme.css)', homeHtml.includes('/theme.css'));
    const themeDef = await (await fetch(B + '/theme.css')).text();
    P.check('Standard-Design wird ausgeliefert', themeDef.includes('--accent') && themeDef.includes('@font-face'));

    /* ---------------- Events ---------------- */
    P.abschnitt('Events');
    let r = await api('POST', '/events', { name: 'Sommerfest Test', slug: 'sommerfest', venue: 'Halle 1' });
    P.check('Event anlegen', r.status === 200 && r.data.event.slug === 'sommerfest', r.data);
    const ev = r.data.event;
    r = await api('POST', '/events', { name: 'Doppelt', slug: 'sommerfest' });
    P.check('Doppeltes Kürzel wird abgelehnt', r.status === 400, r.data);
    r = await api('POST', '/events', { name: 'Team', slug: 'team' });
    P.check('Reservierte Kürzel (team, api, info …) werden abgelehnt', r.status === 400);
    const ev2 = (await api('POST', '/events', { name: 'Zweites Fest', slug: 'zweites-fest' })).data.event;
    P.check('Mehrere Events gleichzeitig', (await api('GET', '/events')).data.events.length === 2);
    const evSeite = await fetch(B + '/e/sommerfest');
    const evHtml = await evSeite.text();
    P.check('Meldeseite des Events lädt', evSeite.status === 200 && evHtml.includes('Sommerfest Test') && evHtml.includes('Meldung absenden'));
    P.check('Meldeseite hat Notfall-Knopf', evHtml.includes('btn-notfall'));
    P.check('Meldeseite wird nicht indexiert', /noindex/.test(evHtml));
    const go = await fetch(B + '/go?code=Sommerfest', { redirect: 'manual' });
    P.check('Event-Code auf der Startseite führt zum Event (auch Großschreibung)', go.status === 302 && go.headers.get('location') === '/e/sommerfest');
    P.check('Unbekannter Code -> freundliche 404', (await fetch(B + '/go?code=gibtsnicht')).status === 404);
    const qr = await fetch(B + '/e/sommerfest?q=1', { redirect: 'manual' });
    P.check('QR-Aufruf wird gezählt und auf saubere Adresse umgeleitet', qr.status === 302 && qr.headers.get('location') === '/e/sommerfest');
    // fetch() lässt den Host-Header nicht zu – darum direkt über http.get
    const subText = await new Promise((resolve, reject) => {
      http.get({ host: '127.0.0.1', port: site.port, path: '/', headers: { Host: 'sommerfest.127.0.0.1:' + site.port } }, (res) => {
        let t = ''; res.on('data', (c) => { t += c; }); res.on('end', () => resolve(t));
      }).on('error', reject);
    });
    P.check('Subdomain (sommerfest.<domain>) zeigt das Event', subText.includes('Sommerfest Test'));

    /* ---------------- Meldung ---------------- */
    P.abschnitt('Meldung mit Foto');
    let pub = (await (await fetch(B + '/api/e/sommerfest')).json());
    P.check('Öffentliche Event-Daten + Formular-Token', pub.ok && pub.formToken && pub.event.locations.length > 0);
    let fd = new FormData();
    fd.set('formToken', pub.formToken); fd.set('message', 'zu schnell');
    r = await fetch(B + '/api/e/sommerfest/report', { method: 'POST', body: fd });
    P.check('Zu schnelles Absenden (Bot) wird abgelehnt', r.status === 400 && (await r.json()).reason === 'too_fast');
    await warte(2200);
    const MARKER = 'EXIFMARKER' + crypto.randomBytes(3).toString('hex');
    const jpg = await sharp({ create: { width: 160, height: 120, channels: 3, background: '#93278f' } })
      .withExif({ IFD0: { Copyright: MARKER, Artist: MARKER }, IFD3: { GPSLatitudeRef: 'N' } }).jpeg().toBuffer();
    P.check('Testbild enthält wirklich EXIF', jpg.toString('latin1').includes(MARKER));
    const GEHEIM = 'GEHEIMTEXT-' + crypto.randomBytes(4).toString('hex');
    fd = new FormData();
    fd.set('formToken', pub.formToken); fd.set('message', GEHEIM); fd.set('location', 'Bar'); fd.set('person', 'rote Jacke');
    for (let i = 0; i < 5; i++) fd.append('photos[]', new Blob([jpg], { type: 'image/jpeg' }), 'b' + i + '.jpg');
    r = await fetch(B + '/api/e/sommerfest/report', { method: 'POST', body: fd });
    const meldung = await r.json();
    P.check('Meldung wird angenommen', r.status === 200 && /^M-[A-Z0-9]{6}$/.test(meldung.ref || ''), meldung);
    P.check('Höchstens 3 Fotos werden übernommen (5 geschickt)', meldung.photos === 3, meldung.photos);
    P.check('Privater Rückfrage-Link wird ausgegeben', /\/e\/sommerfest\/r\/[A-Za-z0-9_-]{20,}$/.test(meldung.reply_url || ''));
    fd = new FormData();
    fd.set('formToken', pub.formToken); fd.set('message', 'Spam spam'); fd.set('website', 'http://spam');
    r = await fetch(B + '/api/e/sommerfest/report', { method: 'POST', body: fd });
    P.check('Honeypot: Bot bekommt "ok", aber nichts wird gespeichert', r.status === 200);
    const liste = (await api('GET', '/reports?event=' + ev.id)).data.reports;
    P.check('Genau eine echte Meldung im Event', liste.length === 1, liste.length);
    const rid = liste[0].id;
    const det = (await api('GET', '/reports/' + rid)).data.report;
    P.check('Manager liest die Meldung entschlüsselt', det.message === GEHEIM && det.location === 'Bar' && det.person === 'rote Jacke');
    const foto = await api('GET', '/photos/' + det.photos[0].id);
    const fotoBuf = Buffer.from(foto.data);
    const meta = await sharp(fotoBuf).metadata();
    P.check('Foto wird ausgeliefert (WebP)', foto.status === 200 && meta.format === 'webp', meta.format);
    P.check('Foto hat KEIN EXIF mehr', !meta.exif && !fotoBuf.toString('latin1').includes(MARKER));
    const fotoDateien = fs.readdirSync(path.join(site.dir, '_data', 'photos'));
    const roh = fotoDateien.map((f) => fs.readFileSync(path.join(site.dir, '_data', 'photos', f)));
    P.check('Fotos liegen verschlüsselt auf der Platte (kein Bildformat erkennbar)', roh.length === 3 && roh.every((b) => ['SIS2', 'SIS3'].includes(b.subarray(0, 4).toString()) && !b.includes(Buffer.from('WEBP')) && !b.includes(Buffer.from([0xff, 0xd8, 0xff]))));
    const dbRoh = Buffer.concat(['sis.sqlite', 'sis.sqlite-wal'].map((f) => path.join(site.dir, '_data', f)).filter(fs.existsSync).map((f) => fs.readFileSync(f))).toString('latin1');
    P.check('Meldungstext steht nicht im Klartext in der Datenbank', !dbRoh.includes(GEHEIM));
    P.check('Personenbeschreibung nicht im Klartext', !dbRoh.includes('rote Jacke'));

    /* ---------------- Rückfrage-Faden ---------------- */
    P.abschnitt('Anonymer Rückfrage-Faden (ersetzt das E-Mail-Relay)');
    const tok = meldung.reply_url.split('/').pop();
    let faden = await (await fetch(B + '/api/r/' + tok)).json();
    P.check('Meldende Person öffnet ihren Faden', faden.ok && faden.ref === meldung.ref && faden.messages.length === 0);
    r = await api('POST', '/reports/' + rid + '/reply', { body: 'Kannst du sagen, wann genau?' });
    P.check('Team antwortet (Manager)', r.status === 200);
    faden = await (await fetch(B + '/api/r/' + tok)).json();
    P.check('Antwort erscheint im Faden der meldenden Person', faden.messages.length === 1 && faden.messages[0].side === 'team' && faden.messages[0].author === 'Awareness-Team');
    r = await fetch(B + '/api/r/' + tok, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ message: 'So gegen 1 Uhr.' }) });
    P.check('Meldende Person antwortet', r.status === 200);
    P.check('Neue Antwort wird im Team markiert', (await api('GET', '/reports?event=' + ev.id)).data.reports[0].unread_reply === true);
    P.check('Falscher Link -> 404', (await fetch(B + '/api/r/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAA')).status === 404);
    P.check('Rückfrage-Seite lädt', (await (await fetch(B + meldung.reply_url.replace(B, ''))).text()).includes('Deine Meldung'));

    /* ---------------- Team, Notfall, Push, SMS ---------------- */
    P.abschnitt('Notfall-Alarm: Dienstplan, SMS, Push');
    r = await api('POST', '/accounts', { username: 'anna', password: 'passwort-anna-1', display_name: 'Anna', role: 'crew', events: [ev.id] });
    const anna = r.data.id;
    P.check('Web-Zugang für Crew anlegen (nur Event 1)', r.status === 200 && anna > 0, r.data);
    await api('POST', '/events/' + ev.id + '/members', { name: 'Anna', phone: '0170 1234567', account_id: anna, duty: 'on' });
    await api('POST', '/events/' + ev.id + '/members', { name: 'Bo', phone: '+49 171 7654321', duty: 'off' });
    await api('POST', '/events/' + ev.id + '/members', { name: 'Cem', duty: 'on' });
    const mitglieder = (await api('GET', '/events/' + ev.id + '/members')).data.members;
    P.check('Telefonnummer normalisiert und nur als Hinweis sichtbar', mitglieder[0].phone_hint === '…4567' && !JSON.stringify(mitglieder).includes('1234567'));
    P.check('Dienststatus wird berechnet', mitglieder.filter((m) => m.on_duty).length === 2);
    // Push-Abo wie ein Browser
    const ecdh = crypto.createECDH('prime256v1'); ecdh.generateKeys();
    const uaPub = ecdh.getPublicKey(); const authS = crypto.randomBytes(16);
    // Login als Anna
    r = await fetch(B + '/team/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: 'anna', password: 'passwort-anna-1' }) });
    const sc = r.headers.get('set-cookie') || '';
    cookie = sc.split(';')[0];
    P.check('Team-Login klappt', r.status === 200 && cookie.startsWith('sis_team='));
    P.check('Team-Cookie: HttpOnly, SameSite=Strict, nur unter /team', /httponly/i.test(sc) && /samesite=strict/i.test(sc) && /path=\/team/i.test(sc));
    let me = await team('GET', '/me');
    const csrf = me.data.csrf;
    P.check('Sitzung erkannt', me.data.account.username === 'anna');
    r = await team('POST', '/push/subscribe', { subscription: { endpoint: 'http://127.0.0.1:' + pushDienst.port + '/push/anna', keys: { p256dh: uaPub.toString('base64url'), auth: authS.toString('base64url') } } });
    P.check('Ohne CSRF-Token wird nichts gespeichert', r.status === 403);
    r = await team('POST', '/push/subscribe', { subscription: { endpoint: 'http://127.0.0.1:' + pushDienst.port + '/push/anna', keys: { p256dh: uaPub.toString('base64url'), auth: authS.toString('base64url') } } }, csrf);
    P.check('Push-Abo speichern', r.status === 200 && r.data.geraete === 1, r.data);
    P.check('Push-Abo steht nicht im Klartext in der DB', !fs.readFileSync(path.join(site.dir, '_data', 'sis.sqlite')).toString('latin1').includes('/push/anna'));
    // SMS einrichten (Twilio, Testserver)
    r = await api('PUT', '/settings/sms', { value: { provider: 'twilio', twilio: { sid: 'ACtest', token: 'geheimes-token', from: '+4915100000000', msid: '' }, daily_limit: 60, text: 'AWARENESS-ALARM' } });
    P.check('SMS-Einstellungen speichern', r.status === 200);
    P.check('SMS-Token wird maskiert zurückgegeben', r.data.value.twilio.token === '••••');
    P.check('SMS-Token nicht im Klartext in der DB', !fs.readFileSync(path.join(site.dir, '_data', 'sis.sqlite')).toString('latin1').includes('geheimes-token'));
    r = await api('POST', '/sms/verify');
    P.check('Twilio-Zugang prüfen ohne SMS zu senden', r.data.result.ok && /Trial/.test(r.data.result.hinweis || '') && twilio.calls.at(-1).method === 'GET', r.data);
    // Notfall auslösen
    const vorher = { push: pushDienst.calls.length, sms: twilio.calls.length };
    r = await fetch(B + '/api/e/sommerfest/emergency', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ message: 'Typ bedrängt jemanden', location: 'Bar' }) });
    const nf = await r.json();
    P.check('Notfall-Knopf löst aus', r.status === 200 && nf.ok && nf.reached >= 2, nf);
    const smsCalls = twilio.calls.slice(vorher.sms).filter((c) => c.method === 'POST');
    P.check('SMS nur an Personen im Dienst MIT Nummer (Anna, nicht Bo/Cem)', smsCalls.length === 1, smsCalls.length);
    const smsP = new URLSearchParams(smsCalls[0].body.toString());
    P.check('SMS geht an +491701234567', smsP.get('To') === '+491701234567', smsP.get('To'));
    P.check('SMS-Text nennt Event, Ort, Auszug, Kennung', /Sommerfest Test/.test(smsP.get('Body')) && /Bar/.test(smsP.get('Body')) && /bedrängt/.test(smsP.get('Body')) && /Ref M-/.test(smsP.get('Body')));
    P.check('Twilio bekommt Basic-Auth mit SID:Token', Buffer.from(smsCalls[0].headers.authorization.replace('Basic ', ''), 'base64').toString() === 'ACtest:geheimes-token');
    const pc = pushDienst.calls.slice(vorher.push).find((c) => c.url === '/push/anna');
    P.check('Push erreicht Annas Gerät', !!pc);
    const claims = vapidPruefen(pc.headers.authorization, site.secrets.vapidPublic);
    P.check('VAPID-Signatur (ES256, in PHP erzeugt) ist gültig', !!claims && claims.aud === 'http://127.0.0.1:' + pushDienst.port && claims.sub === 'mailto:test@example.org', claims);
    P.check('Dringlichkeit "high" und aes128gcm', pc.headers.urgency === 'high' && pc.headers['content-encoding'] === 'aes128gcm');
    let nutz = null;
    try { nutz = pushEntschluesseln(pc.body, ecdh, uaPub, authS); } catch (e) { P.check('Push-Nutzlast entschlüsselbar', false, e.message); }
    P.check('Push-Nutzlast (in PHP verschlüsselt) lässt sich wie im Browser entschlüsseln', !!nutz && /NOTFALL/.test(nutz.title) && nutz.emergency === true && /\/team\/e\/sommerfest/.test(nutz.url), nutz);
    // Tageslimit
    await api('PUT', '/settings/sms', { value: { provider: 'twilio', twilio: { sid: 'ACtest', token: '', from: '+4915100000000', msid: '' }, daily_limit: 1, text: 'AWARENESS-ALARM' } });
    const vorSms = twilio.calls.length;
    await fetch(B + '/api/e/sommerfest/emergency', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    P.check('SMS-Tageslimit greift (Limit 1, schon verbraucht)', twilio.calls.length === vorSms);
    P.check('Leeres Token-Feld behält das alte Token', (await api('POST', '/sms/verify')).data.result.ok);
    P.check('Push geht trotz SMS-Limit raus', pushDienst.calls.length > vorher.push + 1);
    // abgelaufenes Abo
    await team('POST', '/push/subscribe', { subscription: { endpoint: 'http://127.0.0.1:' + pushDienst.port + '/weg', keys: { p256dh: uaPub.toString('base64url'), auth: authS.toString('base64url') } } }, csrf);
    await api('POST', '/push/test', { account_id: anna });
    P.check('Abgelaufenes Push-Abo (410) wird entfernt', (await team('GET', '/me')).data.push_geraete === 1);

    /* ---------------- Team-Bereich ---------------- */
    P.abschnitt('Team-Bereich im Browser (Rechte)');
    P.check('Team-Oberfläche lädt', (await (await fetch(B + '/team/')).text()).includes('/assets/js/team.js'));
    P.check('Team-App installierbar (Manifest)', (await (await fetch(B + '/team/manifest.webmanifest')).json()).scope === '/team/');
    P.check('Service Worker mit Scope /team/', (await fetch(B + '/team/sw.js')).headers.get('service-worker-allowed') === '/team/');
    let evs = await team('GET', '/events');
    P.check('Crew sieht nur ihr Event', evs.data.events.length === 1 && evs.data.events[0].slug === 'sommerfest' && evs.data.darf_anlegen === false);
    P.check('Crew kommt nicht an fremdes Event', (await team('GET', '/events/' + ev2.id + '/reports')).status === 404);
    P.check('Crew darf kein Event anlegen', (await team('POST', '/events', { name: 'x' }, csrf)).status === 403);
    const rl = await team('GET', '/events/' + ev.id + '/reports');
    P.check('Crew sieht Meldungen (Notfall oben)', rl.data.reports.length === 3 && rl.data.reports[0].kind === 'emergency');
    r = await team('PUT', '/reports/' + rid, { status: 'in_progress' }, csrf);
    P.check('Crew setzt Status', r.status === 200 && r.data.report.status === 'in_progress');
    r = await team('POST', '/reports/' + rid + '/notes', { body: 'Bar-Personal informiert' }, csrf);
    P.check('Crew schreibt interne Notiz', r.status === 200 && r.data.report.notes.length === 1);
    P.check('Notiz NICHT im Faden der meldenden Person', !JSON.stringify(await (await fetch(B + '/api/r/' + tok)).json()).includes('Bar-Personal'));
    const bo = mitglieder.find((m) => m.name === 'Bo');
    r = await team('PUT', '/members/' + bo.id, { duty: 'on', phone: '+4900000' }, csrf);
    P.check('Crew schaltet Dienst um (nur Dienst, Nummer bleibt)', r.status === 200 && r.data.member.duty === 'on' && r.data.member.phone_hint === '…4321');
    P.check('Crew darf keine Meldung löschen', (await team('DELETE', '/reports/' + rid, undefined, csrf)).status === 403);
    P.check('Crew darf keinen Test-Alarm', (await team('POST', '/events/' + ev.id + '/alarm-test', {}, csrf)).status === 403);
    P.check('Foto über Team-Bereich abrufbar', (await fetch(B + '/team/api/photos/' + det.photos[0].id, { headers: { Cookie: cookie } })).status === 200);
    P.check('Foto ohne Anmeldung nicht abrufbar', (await fetch(B + '/team/api/photos/' + det.photos[0].id)).status === 401);
    r = await team('POST', '/logout', {}, csrf);
    P.check('Abmelden beendet die Sitzung', r.status === 200 && (await team('GET', '/me')).status === 401);
    let gesperrt = false;
    for (let i = 0; i < 10; i++) {
      const x = await fetch(B + '/team/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: 'anna', password: 'falsch' + i }) });
      if (x.status === 429) { gesperrt = true; break; }
    }
    P.check('Login-Bremse nach zu vielen Fehlversuchen', gesperrt);

    /* ---------------- Seiten & Design ---------------- */
    P.abschnitt('Seiten, Design, Medien');
    r = await api('PUT', '/pages/info', { title: 'Info', kind: 'info', html: '<section class="blk"><div class="blk-inner"><h1>Für Veranstaltende</h1><!--sis:sponsoren--><!--sis:spenden--></div></section>', css: '.blk h1{letter-spacing:-.04em}', published: true, blocks: [{ typ: 'hero' }] });
    P.check('Seite /info speichern', r.status === 200);
    await api('PUT', '/settings/sponsors', { value: { items: [{ id: 'sp1', name: 'Club Mate', link: 'https://example.org', placements: ['info'], active: true }], donate: { text: 'Unterstützen', url: 'https://example.org/spenden' } } });
    let info = await (await fetch(B + '/info')).text();
    P.check('/info zeigt den Inhalt aus dem Manager', info.includes('Für Veranstaltende'));
    P.check('Sponsoren-Platzhalter wird gefüllt', info.includes('href="/s/sp1"') && info.includes('rel="sponsored'));
    P.check('Spenden-Knopf wird gefüllt', info.includes('https://example.org/spenden'));
    P.check('Seiten-CSS wird verlinkt und ausgeliefert', /\/pcss\/info\.css/.test(info) && (await (await fetch(B + '/pcss/info.css')).text()).includes('letter-spacing'));
    const klick = await fetch(B + '/s/sp1', { redirect: 'manual' });
    P.check('Sponsor-Klick wird gezählt und weitergeleitet', klick.status === 302 && klick.headers.get('location') === 'https://example.org');
    await api('PUT', '/settings/design', { value: { json: { preset: 'tag' }, css: ':root{--accent:#123456}' } });
    P.check('Eigenes Design wird ausgeliefert', (await (await fetch(B + '/theme.css')).text()).includes('#123456'));
    // Medien
    const png = await sharp({ create: { width: 32, height: 32, channels: 4, background: '#22b573' } }).png().toBuffer();
    let mf = new FormData(); mf.set('file', new Blob([png], { type: 'image/png' }), 'logo.png'); mf.set('name', 'Mein Logo');
    r = await fetch(B + '/api/m/media', { method: 'POST', headers: { Authorization: 'Bearer ' + site.secrets.managerToken }, body: mf });
    const media = await r.json();
    P.check('Bild hochladen', media.ok && /^\/assets\/media\/mein-logo-[a-f0-9]{12}\.png$/.test(media.url), media);
    P.check('Hochgeladenes Bild ist erreichbar', (await fetch(B + media.url)).status === 200);
    const boeseSvg = '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script><rect onload="alert(2)" width="10" height="10"/><a href="javascript:alert(3)"><text>x</text></a></svg>';
    mf = new FormData(); mf.set('file', new Blob([boeseSvg], { type: 'image/svg+xml' }), 'boese.svg');
    const svgRes = await (await fetch(B + '/api/m/media', { method: 'POST', headers: { Authorization: 'Bearer ' + site.secrets.managerToken }, body: mf })).json();
    const svgInhalt = fs.readFileSync(path.join(site.dir, svgRes.url.replace(/^\//, '')), 'utf8');
    P.check('SVG wird entschärft (Skripte, Event-Handler, javascript:-Links raus)', !/script|onload|javascript:/i.test(svgInhalt) && svgInhalt.includes('<rect'), svgInhalt);
    mf = new FormData(); mf.set('file', new Blob(['<?php echo 1; ?>'], { type: 'image/png' }), 'x.php');
    P.check('PHP-Datei als "Bild" wird abgelehnt', (await fetch(B + '/api/m/media', { method: 'POST', headers: { Authorization: 'Bearer ' + site.secrets.managerToken }, body: mf })).status === 400);
    const woff = fs.readFileSync(path.join(site.dir, 'assets', 'fonts', 'inter-400.woff2'));
    mf = new FormData(); mf.set('file', new Blob([woff]), 'hausschrift.woff2'); mf.set('kind', 'schrift');
    const fontRes = await (await fetch(B + '/api/m/media', { method: 'POST', headers: { Authorization: 'Bearer ' + site.secrets.managerToken }, body: mf })).json();
    P.check('Eigene Schrift (WOFF2) hochladen', fontRes.ok && /\.woff2$/.test(fontRes.url) && fontRes.mime === 'font/woff2', fontRes);
    // Suchmaschinen
    await api('PUT', '/settings/seo', { value: { description: 'Anonym melden auf Events.', image: '' } });
    await api('PUT', '/pages/info', { title: 'Info', kind: 'info', html: '<p>x</p>', css: '', published: true, blocks: [], meta: { description: '' } });
    P.check('Leere Seitenbeschreibung fällt auf die allgemeine zurück', (await (await fetch(B + '/info')).text()).includes('content="Anonym melden auf Events."'));
    const sm = await (await fetch(B + '/sitemap.xml')).text();
    P.check('sitemap.xml mit Infoseiten, ohne Rechtliches', sm.includes('<urlset') && sm.includes(B + '/info') && !sm.includes('/impressum'), sm.slice(0, 200));

    /* ---------------- Statistik ---------------- */
    P.abschnitt('Statistik ohne Cookies');
    await fetch(B + '/info', { headers: { 'User-Agent': 'Mozilla/5.0 (iPhone)', Referer: 'https://instagram.com/x' } });
    await fetch(B + '/info', { headers: { 'User-Agent': 'Mozilla/5.0 (iPhone)' } });
    await fetch(B + '/info', { headers: { 'User-Agent': 'Googlebot/2.1' } });
    const st = (await api('GET', '/stats')).data.rows;
    const wert = (scope, k, metric) => (st.find((x) => x.scope === scope && x.k === k && x.metric === metric) || {}).n || 0;
    P.check('Seitenaufrufe gezählt', wert('page', 'info', 'view') >= 3, wert('page', 'info', 'view'));
    P.check('Bots werden nicht gezählt', wert('page', 'info', 'view') === wert('page', 'info', 'dev:mobil') + wert('page', 'info', 'dev:desktop'));
    P.check('Herkunft (Referrer) gezählt', wert('page', 'info', 'ref:instagram.com') === 1);
    P.check('Besucher pro Tag geschätzt (gleiches Gerät = 1)', wert('page', 'info', 'visitor') >= 1);
    P.check('QR-Scans pro Event gezählt', wert('event', String(ev.id), 'qr') === 1);
    P.check('Meldungen/Notfälle pro Event gezählt', wert('event', String(ev.id), 'report') === 1 && wert('event', String(ev.id), 'emergency') === 2);
    P.check('Sponsor: Anzeigen und Klicks gezählt', wert('sponsor', 'sp1', 'click') === 1 && wert('sponsor', 'sp1', 'view') >= 1);
    const uniq = fs.readFileSync(path.join(site.dir, '_data', 'sis.sqlite')).toString('latin1');
    P.check('Für Event-Seiten werden keine Besucher-Hashes angelegt', !(await api('GET', '/stats')).data.rows.some((x) => x.scope === 'event' && x.metric === 'visitor'));
    P.check('Keine IP-Adresse in der Datenbank', !uniq.includes('127.0.0.1'));

    /* ---------------- Export, Backup, Löschfrist ---------------- */
    P.abschnitt('Export, Sicherung, Löschfrist');
    const csv = await fetch(B + '/api/m/export?format=csv&event=' + ev.id, { headers: { Authorization: 'Bearer ' + site.secrets.managerToken } });
    const csvText = await csv.text();
    P.check('CSV-Export enthält die Meldung', csvText.includes(meldung.ref) && csvText.includes(GEHEIM));
    const bk = await api('GET', '/backup');
    P.check('Datenbank-Sicherung herunterladbar', bk.status === 200 && Buffer.from(bk.data).subarray(0, 15).toString() === 'SQLite format 3');
    P.check('Sicherung enthält keinen Klartext', !Buffer.from(bk.data).toString('latin1').includes(GEHEIM));
    await api('PUT', '/settings/retention', { value: { days: 1 } });
    // Meldung künstlich altern lassen: direkt in der SQLite-Datei per PHP
    const { execFileSync } = require('child_process');
    const { phpExe, phpArgs } = require('./lib');
    execFileSync(phpExe(), [...phpArgs(), '-r', '$p=new PDO("sqlite:' + path.join(site.dir, '_data', 'sis.sqlite').replace(/\\/g, '/') + '");$p->exec("UPDATE reports SET created_at=\'2000-01-01T00:00:00Z\' WHERE id=' + rid + '");']);
    r = await api('POST', '/maintenance');
    P.check('Löschfrist räumt alte Meldung ab', r.data.geloescht === 1, r.data);
    P.check('Fotodateien sind mit gelöscht', fs.readdirSync(path.join(site.dir, '_data', 'photos')).length === 0);
    P.check('Rückfrage-Link danach ungültig', (await fetch(B + '/api/r/' + tok)).status === 404);
    P.check('Audit-Log schreibt mit (ohne IP)', (await api('GET', '/audit')).data.entries.length > 5);

    /* ---------------- Event pausieren / archivieren ---------------- */
    P.abschnitt('Notruf: Rückmeldung, Übernahme, Eskalation');
    const sql = (befehl) => require('child_process').execFileSync(phpExe(), [...phpArgs(), '-r',
      '$p=new PDO("sqlite:' + path.join(site.dir, '_data', 'sis.sqlite').split(path.sep).join('/') + '");echo json_encode($p->query(' + JSON.stringify(befehl) + ')->fetchAll(PDO::FETCH_ASSOC));']).toString();
    await api('POST', '/events', { name: 'Eskalation', slug: 'eskal', status: 'active' });
    await api('PUT', '/settings/alarm', { value: { fallback_all: true, eskalation_min: 1, eskalation_auch_aus: false } });
    let nr = await (await fetch(B + '/api/e/eskal/emergency', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ message: 'Hilfe', lang: 'en' }) })).json();
    P.check('Notruf liefert privaten Link (Sprache bleibt)', /\/e\/eskal\/r\/[A-Za-z0-9_-]{20,}\?lang=en$/.test(nr.reply_url || ''), nr);
    const nrTok = nr.reply_url.split('/r/')[1].split('?')[0];
    P.check('Meldende Person sieht: noch nicht übernommen', (await (await fetch(B + '/api/r/' + nrTok)).json()).gesehen === false);
    const nrId = JSON.parse(sql("SELECT id FROM reports WHERE ref = '" + nr.ref + "'"))[0].id;
    await fetch(B + '/info');
    P.check('Vor Ablauf der Frist keine Eskalation', !JSON.parse(sql('SELECT eskaliert_at FROM reports WHERE id = ' + nrId))[0].eskaliert_at);
    sql("UPDATE reports SET created_at = '2000-01-01T00:00:00Z' WHERE id = " + nrId);
    await fetch(B + '/healthz?tick=1'); await fetch(B + '/healthz?tick=1');   // Cron-Aufruf
    const esk = JSON.parse(sql("SELECT COUNT(*) AS n FROM audit WHERE action = 'alarm.eskalation'"))[0].n;
    P.check('Nicht übernommener Notruf wird genau einmal eskaliert (auch per Cron-Aufruf)', Number(esk) === 1 && !!JSON.parse(sql('SELECT eskaliert_at FROM reports WHERE id = ' + nrId))[0].eskaliert_at, esk);
    r = await api('POST', '/reports/' + nrId + '/quittieren', {});
    P.check('Manager übernimmt den Notruf', r.status === 200 && r.data.report.ack_by === 'Manager');
    P.check('Meldende Person sieht: Team hat es gesehen', (await (await fetch(B + '/api/r/' + nrTok)).json()).gesehen === true);
    P.check('Status offener, nicht übernommener Notrufe', typeof (await api('GET', '/status')).data.zahlen.notfaelle_unquittiert === 'number');
    await api('PUT', '/settings/alarm', { value: { fallback_all: true, eskalation_min: 3, eskalation_auch_aus: false } });

    P.abschnitt('Englische Meldeseite');
    await api('POST', '/events', { name: 'Festival', slug: 'festival', status: 'active', settings: { locations: ['Bühne', 'Zelt'], locations_en: ['Stage', ''], intro_en: 'Hello festival people.' } });
    const deSeite = await (await fetch(B + '/e/festival', { headers: { 'Accept-Language': 'de-DE,de;q=0.9' } })).text();
    const enSeite = await (await fetch(B + '/e/festival', { headers: { 'Accept-Language': 'fr-FR,fr;q=0.9,en;q=0.8' } })).text();
    P.check('Deutsch bei deutschem Browser', deSeite.includes('Meldung absenden') && deSeite.includes('<html lang="de"'));
    P.check('Englisch bei anderem Browser', enSeite.includes('Send report') && enSeite.includes('<html lang="en"') && enSeite.includes('Hello festival people.'));
    P.check('Orte übersetzt, Wert bleibt deutsch', enSeite.includes('<option value="Bühne">Stage</option>') && enSeite.includes('<option value="Zelt">Zelt</option>'));
    P.check('Sprachwahl per Link', (await (await fetch(B + '/e/festival?lang=de', { headers: { 'Accept-Language': 'en' } })).text()).includes('Meldung absenden'));
    const festEv = (await api('GET', '/events')).data.events.find((x) => x.slug === 'festival');
    P.check('Gelöschte Standard-Orte kommen nicht zurück', JSON.stringify(festEv.settings.locations) === '["Bühne","Zelt"]', festEv.settings.locations);
    const enTok = (await (await fetch(B + '/api/e/festival')).json()).formToken;
    await warte(2200);
    const enFd = new FormData(); enFd.set('formToken', enTok); enFd.set('message', 'Someone was groped near the stage'); enFd.set('lang', 'en'); enFd.set('location', 'Bühne');
    const enM = await (await fetch(B + '/api/e/festival/report', { method: 'POST', body: enFd, headers: { 'X-Forwarded-For': '192.0.2.77' } })).json();
    P.check('Englische Meldung: Link führt zur englischen Antwortseite', /\?lang=en$/.test(enM.reply_url || ''), enM);
    P.check('Antwortseite auf Englisch', (await (await fetch(enM.reply_url)).text()).includes('Your report'));

    P.abschnitt('Zwei-Faktor-Anmeldung');
    await api('POST', '/accounts', { username: 'chef', password: 'passwort-chef-1', display_name: 'Chef', role: 'admin' });
    const login = (body) => fetch(B + '/team/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '192.0.2.' + Math.floor(Math.random() * 200) }, body: JSON.stringify(body) });
    let lr = await login({ username: 'chef', password: 'passwort-chef-1' });
    const chefCookie = (lr.headers.get('set-cookie') || '').split(';')[0];
    const chef = async (m, p, b) => { const meR = await (await fetch(B + '/team/api/me', { headers: { Cookie: chefCookie } })).json(); const x = await fetch(B + '/team/api' + p, { method: m, headers: { Cookie: chefCookie, 'Content-Type': 'application/json', 'X-CSRF-Token': meR.csrf }, body: JSON.stringify(b || {}) }); return { status: x.status, data: await x.json() }; };
    const neu2fa = await chef('POST', '/2fa/neu');
    P.check('Geheimnis und QR-Adresse für die App', /^[A-Z2-7]{32}$/.test(neu2fa.data.geheim) && neu2fa.data.uri.startsWith('otpauth://totp/'));
    const totp = (b32, d = 0) => {
      const abc = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'; let bits = '';
      for (const c of b32) bits += abc.indexOf(c).toString(2).padStart(5, '0');
      const key = Buffer.from(bits.match(/.{8}/g).map((x) => parseInt(x, 2)));
      const t = Buffer.alloc(8); t.writeUInt32BE(Math.floor(Date.now() / 30000) + d, 4);
      const hm = crypto.createHmac('sha1', key).update(t).digest(); const o = hm[19] & 15;
      return String(((hm.readUInt32BE(o) & 0x7fffffff) % 1000000)).padStart(6, '0');
    };
    P.check('Falscher Code wird beim Einschalten abgelehnt', (await chef('POST', '/2fa/an', { geheim: neu2fa.data.geheim, code: '000000' })).status === 400);
    P.check('Zwei-Faktor einschalten', (await chef('POST', '/2fa/an', { geheim: neu2fa.data.geheim, code: totp(neu2fa.data.geheim) })).status === 200);
    lr = await login({ username: 'chef', password: 'passwort-chef-1' });
    P.check('Ohne Code: Anmeldung fragt nach dem Code', lr.status === 401 && (await lr.json()).totp === true);
    lr = await login({ username: 'chef', password: 'passwort-chef-1', code: '123456' });
    P.check('Falscher Code wird abgelehnt', lr.status === 401);
    lr = await login({ username: 'chef', password: 'passwort-chef-1', code: totp(neu2fa.data.geheim) });
    P.check('Mit richtigem Code angemeldet', lr.status === 200);
    const chefKonto = (await api('GET', '/accounts')).data.accounts.find((a) => a.username === 'chef');
    P.check('Manager sieht 2FA am Zugang', !!Number(chefKonto.totp));
    await api('PUT', '/accounts/' + chefKonto.id, { totp_aus: true });
    P.check('Manager setzt 2FA zurück (Handy verloren)', (await login({ username: 'chef', password: 'passwort-chef-1' })).status === 200);
    P.check('Geheimnis liegt verschlüsselt in der Datenbank', !sql('SELECT totp_enc FROM accounts').includes(neu2fa.data.geheim));

    P.abschnitt('E-Mail über SMTP');
    const smtpLog = [];
    const smtp = require('net').createServer((sock) => {
      let daten = false, puffer = '';
      sock.write('220 test ESMTP\r\n');
      sock.on('data', (d) => {
        puffer += d.toString();
        let i;
        while ((i = puffer.indexOf('\r\n')) >= 0) {
          const zeile = puffer.slice(0, i); puffer = puffer.slice(i + 2);
          smtpLog.push(zeile);
          if (daten) { if (zeile === '.') { daten = false; sock.write('250 OK queued\r\n'); } continue; }
          if (/^EHLO/.test(zeile)) sock.write('250-test\r\n250 AUTH LOGIN\r\n');
          else if (zeile === 'AUTH LOGIN') sock.write('334 VXNlcm5hbWU6\r\n');
          else if (smtpLog[smtpLog.length - 2] === 'AUTH LOGIN') sock.write('334 UGFzc3dvcmQ6\r\n');
          else if (smtpLog.length >= 3 && smtpLog[smtpLog.length - 3] === 'AUTH LOGIN') sock.write('235 ok\r\n');
          else if (/^(MAIL|RCPT)/.test(zeile)) sock.write('250 ok\r\n');
          else if (zeile === 'DATA') { daten = true; sock.write('354 go\r\n'); }
          else if (zeile === 'QUIT') { sock.end('221 bye\r\n'); }
        }
      });
    });
    await new Promise((x) => smtp.listen(0, '127.0.0.1', x));
    await api('PUT', '/settings/notify', { value: { emails: 'team@example.org', on_report: false, on_emergency: true, smtp: { host: '127.0.0.1', port: smtp.address().port, secure: 'none', user: 'alarm@example.org', pass: 'smtp-geheim', from: '' } } });
    const notifyPub = (await api('GET', '/settings/notify')).data.value;
    P.check('SMTP-Passwort wird nicht zurückgegeben', notifyPub.smtp.pass === '••••');
    r = await api('POST', '/mail/test', { to: 'leitung@example.org' });
    P.check('Test-Mail über SMTP', r.data.result && r.data.result.ok && r.data.result.weg === 'smtp', r.data);
    P.check('Anmeldung beim Mailserver mit gespeichertem Passwort', smtpLog.includes(Buffer.from('smtp-geheim').toString('base64')));
    P.check('Empfänger und Betreff korrekt', smtpLog.includes('RCPT TO:<leitung@example.org>') && smtpLog.some((z) => z.startsWith('Subject: =?UTF-8?B?')));
    smtp.close();
    await api('PUT', '/settings/notify', { value: { emails: '', on_report: false, on_emergency: true, smtp: { host: '' } } });

    P.abschnitt('Mehrere Manager');
    const st1 = (await api('PUT', '/stand', { geraet: 'Laptop', teile: ['design'] })).data.stand;
    const st2 = (await api('GET', '/stand')).data.stand;
    P.check('Stand-Kennung wird gespeichert', st1.rev && st2.rev === st1.rev && st2.geraet === 'Laptop');

    P.abschnitt('Missbrauchsbremse hinter einem CDN');
    await api('POST', '/events', { name: 'CDN Test', slug: 'cdntest', status: 'active' });
    const cdnTok = (await (await fetch(B + '/api/e/cdntest')).json()).formToken;
    await warte(2200);
    const melde = (ip) => { const f = new FormData(); f.set('formToken', cdnTok); f.set('message', 'Gast ' + ip); return fetch(B + '/api/e/cdntest/report', { method: 'POST', body: f, headers: ip ? { 'X-Forwarded-For': ip + ', 10.9.9.9' } : {} }); };
    const viele = [];
    for (let i = 1; i <= 9; i++) viele.push((await melde('203.0.113.' + i)).status);
    P.check('9 Gäste hinter derselben CDN-Adresse können alle melden', viele.every((s) => s === 200), viele);
    const einer = [];
    for (let i = 0; i < 7; i++) einer.push((await melde('198.51.100.7')).status);
    P.check('Ein einzelnes Gerät wird nach 6 Meldungen gebremst', einer.slice(0, 6).every((s) => s === 200) && einer[6] === 429, einer);

    P.abschnitt('Event-Status');
    await api('PUT', '/events/' + ev.id, { ...ev, status: 'paused' });
    pub = await (await fetch(B + '/api/e/sommerfest')).json();
    fd = new FormData(); fd.set('formToken', pub.formToken); fd.set('message', 'Test pausiert');
    await warte(2100);
    r = await fetch(B + '/api/e/sommerfest/report', { method: 'POST', body: fd });
    P.check('Pausiertes Event nimmt keine Meldungen an', r.status === 409);
    P.check('Pausiertes Event: kein Notfall-Knopf', pub.event.emergency === false);
    await api('DELETE', '/events/' + ev.id);
    P.check('Archiviertes Event ist offline', (await fetch(B + '/e/sommerfest')).status === 404);
  } catch (e) {
    P.check('Test lief ohne Absturz durch', false, e.stack);
    console.log(site.phpLog().slice(-3000));
  } finally {
    await site.stop(); await pushDienst.close(); await twilio.close();
  }
  return P.ende();
}

if (require.main === module) main().then((r) => process.exit(r.bad ? 1 : 0));
module.exports = main;
