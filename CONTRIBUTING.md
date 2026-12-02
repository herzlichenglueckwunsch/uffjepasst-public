# Mitmachen

## Ablauf

1. Eigenen Branch anlegen (`git switch -c kurz-beschreibung`).
2. Ändern, dabei die bestehende Schreibweise beibehalten: deutsche Namen und Kommentare, kein Framework, kein Build-Schritt für die Oberfläche.
3. Tests laufen lassen (siehe README). Neue Funktionen bekommen einen Prüfpunkt in `site.test.js` bzw. `manager-core.test.js`.
4. Pull Request mit kurzer Beschreibung: *was*, *warum*, *wie getestet*. Bei Oberfläche gern ein Bildschirmfoto aus `tools/tests/ui/run.js`.

## Wo was liegt

| Thema | Datei |
|---|---|
| Einstieg / Routing | `quelle/website/index.php`, `_app/routes_*.php` |
| Verschlüsselung | `_app/crypto.php` (sodium, Ersatz AES-256-GCM) |
| Meldungen, Fotos, Antwort-Link | `_app/reports.php` |
| Alarm (Push/SMS/E-Mail) | `_app/alarm.php`, `push.php`, `sms.php` |
| Statistik ohne Cookies | `_app/stats.php` |
| Manager-Logik | `quelle/manager/bundle/core/` |
| Design-, Seiten-, Flyer-Engine (Kern **und** Oberfläche) | `quelle/manager/bundle/shared/` |
| Oberfläche | `quelle/manager/bundle/ui/` |

## Grundsätze, die bitte erhalten bleiben

- **Keine personenbezogenen Daten mehr als nötig.** Keine IP-Adressen speichern, keine Cookies auf öffentlichen Seiten, keine Fremd-Skripte, keine externen Schriften/CDNs.
- **Sensibles nur verschlüsselt** (`enc()`/`dec()` mit Kontext-AAD).
- **Meldende nicht wiedererkennbar machen** – auch nicht über Statistik.
- **Notruf darf nie an einer Spam-Bremse scheitern**, die nicht wirklich Spam ist.

## Neue Version herausgeben (nur Herausgeber)

```bash
node quelle/tools/release.js 2.1.1 "Was neu ist"   # braucht tools/schluessel/update-privat.pem
cd quelle/manager && npm run bauen                 # neue .exe (nur bei Änderungen an shell/)
```
