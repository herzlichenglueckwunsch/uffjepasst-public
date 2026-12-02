'use strict';
// Schlüssel für eine neue Website-Installation und die daraus erzeugte
// _data/config.php. Wird vom Manager bei "Website installieren" benutzt –
// und von den automatischen Tests, damit beide garantiert gleich arbeiten.
const crypto = require('crypto');

const b64u = (buf) => Buffer.from(buf).toString('base64url');

/** Erzeugt alle Geheimnisse einer Installation. */
function makeSecrets() {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const jwk = publicKey.export({ format: 'jwk' });
  const raw = Buffer.concat([Buffer.from([4]), Buffer.from(jwk.x, 'base64url'), Buffer.from(jwk.y, 'base64url')]);
  const managerToken = b64u(crypto.randomBytes(32));
  return {
    encKey: crypto.randomBytes(32).toString('base64'),
    hmacKey: crypto.randomBytes(32).toString('base64'),
    managerToken,
    managerTokenHash: crypto.createHash('sha256').update(managerToken).digest('hex'),
    vapidPublic: b64u(raw),
    vapidPrivatePem: privateKey.export({ type: 'pkcs8', format: 'pem' }),
    created: new Date().toISOString(),
  };
}

/** PHP-Datei mit den Schlüsseln. Nur Werte, kein Code – als JSON eingebettet. */
function configPhp(s, extra = {}) {
  const daten = {
    enc_key: s.encKey,
    enc_key_old: s.encKeyOld || '',
    hmac_key: s.hmacKey,
    manager_token_hash: s.managerTokenHash,
    vapid_public: s.vapidPublic,
    vapid_private_pem: s.vapidPrivatePem,
    vapid_subject: extra.vapidSubject || 'mailto:kontakt@example.org',
    base_url: (extra.baseUrl || '').replace(/\/+$/, ''),
    cookie_secure: extra.cookieSecure !== false,
    ...(extra.raw || {}),
  };
  const json = JSON.stringify(daten, null, 2);
  if (json.includes('\nJSON')) throw new Error('Ungültiger Inhalt');
  return "<?php\n// Von uffjepasst Manager erzeugt. GEHEIM – nie weitergeben, nie öffentlich ablegen.\n"
    + "// Ohne enc_key sind alle Meldungen unlesbar: diese Datei zusätzlich sicher aufbewahren.\n"
    + "return json_decode(<<<'JSON'\n" + json + "\nJSON, true);\n";
}

module.exports = { makeSecrets, configPhp };
