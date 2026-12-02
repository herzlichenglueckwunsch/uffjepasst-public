# Sicherheit

## Geheimnisse – nie ins Repo, nie in Issues/Chats

| Was | Wo | Folge bei Verlust/Leck |
|---|---|---|
| Update-Signaturschlüssel | `quelle/tools/schluessel/update-privat.pem` (nur beim Herausgeber) | Wer ihn hat, kann allen Managern Updates unterschieben. Verlust = keine Updates mehr über die Website. |
| Installations-Schlüssel | `_data/config.php` auf dem Server, im Manager verschlüsselt (Windows-Kontoschutz) | Ohne `enc_key` sind Meldungen unlesbar; mit dem Manager-Token hat man Vollzugriff auf die Website-API. |
| Schlüssel-Datei | `uffjepasst-schluessel-*.json (früher sicherissicher-schluessel-*.json)` (Export aus dem Manager) | wie oben |

Die `.gitignore` schließt diese Dateien aus. Vor jedem Commit kurz `git status` ansehen.

## Sicherheitslücke gefunden?

Bitte **nicht** als öffentliches Issue, sondern direkt an die Projektleitung.

## Was eingebaut ist

- Verschlüsselung sensibler Felder: XChaCha20-Poly1305 (sodium) bzw. AES-256-GCM (OpenSSL), jeweils mit Kontext (AAD).
- Fotos werden neu kodiert (Metadaten/Standort weg) und verschlüsselt abgelegt.
- Keine IP-Speicherung; Missbrauchsbremse über stündlich wechselnde HMAC-Prüfwerte, zusätzlich Obergrenze pro Event.
- Strenge Content-Security-Policy, HSTS, `X-Frame-Options: DENY`, `_app/` und `_data/` per `.htaccess` gesperrt (wird bei jeder Prüfung im Manager kontrolliert).
- Manager-Updates nur mit gültiger Ed25519-Signatur.
- Team-Login: Passwort-Hash (bcrypt), optional Zwei-Faktor (TOTP), Sitzungs-Cookie nur unter `/team`, `HttpOnly`, `SameSite=Strict`, Login-Bremse.
- E-Mail-Passwort (SMTP) und SMS-Zugangsdaten verschlüsselt in der Datenbank, werden nie an den Manager zurückgegeben.
