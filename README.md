# uffjepasst

*(früher „sicherissicher“ / „safe space for all“)*

Erste Version (Node.js-Server, v0.1.0): [herzlichenglueckwunsch/sicherissicher](https://github.com/herzlichenglueckwunsch/sicherissicher)

Anonyme Meldestelle und Notruf-Alarm für Awareness-Teams auf Veranstaltungen.
Gäste scannen einen QR-Code, melden anonym (ohne Konto, ohne Cookies, ohne
IP-Speicherung) – das Awareness-Team bekommt es per Push und SMS aufs Handy.

Domains: uffjepasst.de (geplant) · [sicherissicher.de](https://sicherissicher.de) · [safespaceforall.de](https://safespaceforall.de)

## Bestandteile

| Teil | Technik | Wo |
|---|---|---|
| **Website** – Startseite, Info, Rechtliches, Meldeseite pro Event (`/e/<code>`, Deutsch/Englisch), Team-Bereich (`/team`, mit Zwei-Faktor) | PHP 8.1+, SQLite, kein Framework, kein Composer | [`quelle/website`](quelle/website) |
| **Manager** („uffjepasst Manager“) – Windows-Programm: Projekte (Domains), Events, Meldungen, Flyer & QR, Seitenbaukasten, Design, Statistik, Zugänge, SMS, Installation per FTP, Updates | Electron 33, Vanilla JS, kein Build-Schritt für die Oberfläche | [`quelle/manager`](quelle/manager) |
| **Werkzeuge & Tests** | Node 20+ | [`quelle/tools`](quelle/tools) |
| **Doku** | | [`doku/EINRICHTUNG.md`](doku/EINRICHTUNG.md) (für Laien) · [`doku/TECHNIK.md`](doku/TECHNIK.md) · [`doku/OFFENE-PUNKTE.md`](doku/OFFENE-PUNKTE.md) |

## Schnellstart für Entwickler*innen (Windows)

Voraussetzungen: Node 20+, PHP 8.3 (z. B. `winget install PHP.PHP.8.3`).

```bash
cd quelle/tools && npm ci && cd ../..
cd quelle/tools/tests/ftp && npm ci && cd ../../../..
cd quelle/manager && npm ci && cd ../..

node quelle/tools/tests/site.test.js          # Website
node quelle/tools/tests/manager-core.test.js  # Manager-Kern inkl. FTP-Installation
node quelle/tools/tests/ui/run.js             # Oberfläche, Bildschirmfotos in tools/tests/ui/ausgabe/
cd quelle/manager && npm start                # Manager starten
```

Ohne sodium testen (wie bei manchen Hostern): `SIS_OHNE=sodium node quelle/tools/tests/site.test.js`.
Auf GitHub laufen Website- und Kern-Tests bei jedem Push ([`.github/workflows/tests.yml`](.github/workflows/tests.yml)).

## Wichtig

- **Die Quelle des Website-Codes ist `quelle/website`.** `manager/bundle/site-code` wird daraus erzeugt (`node quelle/tools/prepare-bundle.js`) und ist nicht im Repo.
- **Geheimnisse gehören nie ins Repo:** `tools/schluessel/update-privat.pem` (signiert Manager-Updates), `_data/config.php` (Schlüssel einer Installation), Schlüssel-Dateien aus dem Manager. Die `.gitignore` schließt sie aus – siehe [SECURITY.md](SECURITY.md).
- **Strenge CSP** auf der Website (`script-src 'self'`, `style-src 'self'`): keine Inline-Skripte oder `style=""` im ausgelieferten HTML.
- Interne Kürzel heißen noch `sis`/`SIS_` (Cookie `sis_team`, Konstanten) – bewusst, damit bestehende Installationen weiterlaufen.
- Schriften: alle OFL-lizenziert (siehe `quelle/website/assets/fonts/lizenzen`). Eigene Schriften lassen sich im Manager unter Design → Schrift hochladen.

## Mitmachen

Siehe [CONTRIBUTING.md](CONTRIBUTING.md). Kurz: Branch anlegen, Tests grün halten, Pull Request.

## Lizenz

[GNU Affero General Public License v3.0](LICENSE) – nutzen, verändern und weitergeben erlaubt. Wer eine veränderte Fassung betreibt (auch nur als Website), muss deren Quelltext ebenfalls offenlegen.
