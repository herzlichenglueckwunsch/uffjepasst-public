'use strict';
// Verbindung zur Website: /api/m/... mit dem Manager-Schlüssel.
// Der Schlüssel geht zweimal mit (Authorization und X-Sis-Token), weil manche
// Hoster den Authorization-Kopf nicht an PHP durchreichen.

const ZEIT = 25000;

function klartext(status, data) {
  if (data && data.message) return data.message;
  if (status === 401) return 'Der Manager-Schlüssel passt nicht zu dieser Website.';
  if (status === 404) return 'Adresse nicht gefunden – ist die Website installiert und die Domain richtig?';
  if (status === 503) return 'Die Website ist noch nicht eingerichtet.';
  if (status >= 500) return 'Fehler auf dem Server (' + status + ').';
  return 'Antwort ' + status;
}

/* Mit/ohne www. Nach dem Umstellen einer Domain zeigt der DNS-Speicher des
   Internetanbieters oft noch stundenlang auf die alte Adresse – die andere
   Variante läuft dann meist schon. Funktionierende Ersatzadresse merken. */
const ersatz = new Map();
function alternativ(baseUrl) {
  const m = String(baseUrl).match(/^(https?:\/\/)(www\.)?(.+)$/i);
  if (!m || /^[\d.:[\]]+$/.test(m[3]) || /^localhost/i.test(m[3])) return null;
  return m[1] + (m[2] ? '' : 'www.') + m[3];
}
function verbindungsFehler(e) {
  const code = String((e && e.cause && e.cause.code) || '');
  return /ECONNREFUSED|ENOTFOUND|EAI_AGAIN|ECONNRESET|CERT|ERR_TLS|UND_ERR_CONNECT/.test(code) || (e && e.name === 'TimeoutError');
}

async function request(baseUrl, token, method, pfad, body, opts = {}) {
  if (!baseUrl) throw new Error('Für dieses Projekt ist noch keine Website-Adresse eingetragen.');
  if (!token) throw new Error('Für dieses Projekt fehlt der Manager-Schlüssel (System → Website installieren oder Schlüssel einspielen).');
  baseUrl = baseUrl.replace(/\/+$/, '');
  try {
    return await requestAn(ersatz.get(baseUrl) || baseUrl, token, method, pfad, body, opts);
  } catch (e) {
    const alt = alternativ(baseUrl);
    if (!e.verbindung || !alt || ersatz.has(baseUrl)) throw e;
    try {
      const r = await requestAn(alt, token, method, pfad, body, opts);
      ersatz.set(baseUrl, alt);
      return r;
    } catch { throw e; }
  }
}

async function requestAn(baseUrl, token, method, pfad, body, opts) {
  const url = baseUrl + '/api/m' + pfad;
  const headers = { Authorization: 'Bearer ' + token, 'X-Sis-Token': token, Accept: 'application/json' };
  const init = { method, headers, cache: 'no-store', signal: AbortSignal.timeout(opts.timeout || ZEIT) };
  if (opts.form) init.body = opts.form;
  else if (body !== undefined && body !== null && method !== 'GET') { headers['Content-Type'] = 'application/json'; init.body = JSON.stringify(body); }
  let r;
  try { r = await fetch(url, init); } catch (e) {
    const grund = e && e.name === 'TimeoutError' ? 'Zeitüberschreitung' : String((e && e.cause && e.cause.code) || (e && e.message) || e);
    const err = new Error('Website nicht erreichbar (' + grund + '). Internet und Domain prüfen – nach einer frischen Domain-Umstellung kann es bei deinem Internetanbieter bis zu einigen Stunden dauern.');
    err.verbindung = verbindungsFehler(e);
    throw err;
  }
  const ct = r.headers.get('content-type') || '';
  if (opts.binary && r.ok && !ct.includes('application/json')) {
    return { buffer: Buffer.from(await r.arrayBuffer()), mime: ct.split(';')[0], name: (r.headers.get('content-disposition') || '').match(/filename="([^"]+)"/)?.[1] || '' };
  }
  let data = null;
  if (ct.includes('json')) { try { data = await r.json(); } catch { data = null; } }
  else { const t = await r.text(); data = { message: t.slice(0, 200) }; }
  if (!r.ok || (data && data.ok === false)) {
    const err = new Error(klartext(r.status, data));
    err.status = r.status; err.code = data && data.error;
    throw err;
  }
  return data;
}

/** Datei hochladen (Medien). buffer + Name + MIME */
async function upload(baseUrl, token, pfad, buffer, name, mime, felder = {}) {
  const form = new FormData();
  form.append('file', new Blob([buffer], { type: mime || 'application/octet-stream' }), name);
  for (const [k, v] of Object.entries(felder)) form.append(k, String(v));
  return request(baseUrl, token, 'POST', pfad, null, { form, timeout: 120000 });
}

/** Öffentliche Seite abrufen (für Prüfungen nach der Installation). */
async function probe(url, opts = {}) {
  try {
    const r = await fetch(url, { cache: 'no-store', redirect: opts.redirect || 'follow', signal: AbortSignal.timeout(opts.timeout || 15000) });
    const text = opts.text === false ? '' : await r.text();
    return { status: r.status, text, headers: Object.fromEntries(r.headers.entries()), url: r.url };
  } catch (e) {
    return { status: 0, text: '', fehler: String((e && e.cause && e.cause.code) || (e && e.message) || e) };
  }
}

module.exports = { request, upload, probe, alternativ };
