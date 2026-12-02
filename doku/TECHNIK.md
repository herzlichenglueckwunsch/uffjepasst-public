# uffjepasst (V2) – Technik

## Aufbau

```
V2/
  ABLIEFERUNG/            fertige Dateien (exe, Website-ZIP, Manager-Updates)
  doku/                   EINRICHTUNG.md (Laien), TECHNIK.md (dieses Dokument)
  referenzen/icons/       Original-Icons (Favicon / Manager-Icon / Alternative)
  quelle/
    website/              PHP-Website (Quelle der Wahrheit für den Website-Code)
      index.php           einziger Einstieg (Front-Controller)
      _app/               Logik (gesperrt per .htaccess)
      _data/              config.php (Schlüssel) + sis.sqlite (gesperrt)
      assets/             CSS, JS, Schriften (selbst gehostet), Icons, media/ (Uploads)
    manager/
      shell/              Electron-Hülle: Fenster, signiertes Selbst-Update
      bundle/             App-Paket (wird per Update ausgetauscht)
        core/             Node-Logik: Projekte, FTP, API, Veröffentlichen, PDF
        shared/           läuft in Kern UND Oberfläche: theme, blocks, vorlagen, flyer
        ui/               Oberfläche (Vanilla JS, kein Build)
        site-code/        Kopie von website/ (automatisch, nicht von Hand ändern)
    tools/
      prepare-bundle.js   website/ -> bundle/site-code/
      release.js          signiertes Manager-Update bauen
      keygen.js           Update-Schlüsselpaar (schon erzeugt)
      schluessel/         update-privat.pem – GEHEIM, nie hochladen
      icons.js            Icons aus referenzen/ erzeugen
      theme-default.js    Standard-theme.css + Kontrastprüfung
      tests/              site.test.js, manager-core.test.js, ui/run.js
```

## Website
- PHP 8.1+ (getestet 8.3), SQLite (WAL), keine Composer-Pakete, kein Cron
  (Wartung läuft stündlich beim ersten Aufruf).
- Meldungen, Telefonnummern, Push-Abos, SMS-Zugangsdaten: XChaCha20-Poly1305
  (libsodium) mit Zweckbindung (AAD); fehlt sodium beim Hoster, AES-256-GCM über
  OpenSSL (Format `x2.`/`SIS3`). Fotos werden neu kodiert (EXIF weg).
- Keine IP-Speicherung: Rate-Limit über stündlich wechselnden HMAC-Prüfwert
  (Adresse aus X-Forwarded-For, weil Hostingers CDN davor hängt) plus Obergrenze pro Event,
  Statistik als Tageszähler, Besucher-Hash mit Tagessalz (nur Infoseiten).
- Web Push ohne Fremdbibliothek (RFC 8291/8292), SMS über Twilio oder
  frei konfigurierbaren HTTP-Anbieter, Tageslimit serverseitig.
- Manager-API `/api/m/*` mit Bearer-Token (nur SHA-256 im config.php),
  Team-Bereich `/team` mit Session-Cookie (Pfad /team, HttpOnly, SameSite=Strict).
- Strenge CSP (`script-src 'self'`, `style-src 'self'`) – deshalb erzeugt der
  Seitenbaukasten nur Klassen, keine Inline-Stile.

## Manager
- Electron 33, Hülle + App-Paket. Updates: `manifest.json` + Ed25519-Signatur
  (`manifest.sig`) + Dateien als `b/<sha256>.bin` unter `<website>/manager/`.
  Öffentlicher Schlüssel steckt in der Hülle (`shell/pubkey.pem`).
- Mehrere Projekte (= Websites) mit eigenen Entwürfen; Geheimnisse mit
  Windows-Kontoschutz (DPAPI via safeStorage) in `geheim.bin`.
- Ein Renderer: Design-CSS und Seiten-HTML entstehen im Manager
  (`shared/theme.js`, `shared/blocks.js`) – Vorschau = Website.
- Flyer: `shared/flyer.js` (7 Vorlagen, 8 Formate, QR als Vektor, Erkennung
  eigener SVG-Vorlagen über Namen/Platzhalter/Heuristik). PDF über Chromium
  (`printToPDF`, Schriften eingebettet, Text bleibt Text).

## Befehle

```
cd V2/quelle
node tools/tests/site.test.js            # Website (PHP nötig)
node tools/tests/manager-core.test.js    # Kern inkl. echter FTP-Installation
node tools/tests/ui/run.js               # Oberfläche, Bildschirmfotos in tools/tests/ui/ausgabe
cd manager && npm start                  # Manager im Entwicklungsmodus
cd manager && npm run bauen              # exe nach manager/dist
node tools/release.js 2.2.1 "Was neu ist"  # Update nach ABLIEFERUNG/3_MANAGER_UPDATES/2.2.1
```

Neue Hülle (`shell/`) nötig? Dann `minShell` in `bundle/bundle.json` erhöhen und
neue exe verteilen – alles andere geht über Updates.

## Neu in 2.2 (Technik)
- Migration 2: `reports.ack_at/ack_by/eskaliert_at/lang`, `accounts.totp_enc`.
- Eskalation `al_eskalation_tick()` bei jedem Aufruf (und per `/healthz?tick=1` für Cron);
  markiert vor dem Senden (`UPDATE … WHERE eskaliert_at IS NULL`), damit parallel nichts doppelt rausgeht.
- Sprache: `_app/i18n.php` (Browsersprache, `?lang=`), Texte für JS als `data-t`-Attribut (CSP).
- TOTP (RFC 6238, SHA-1, 6 Stellen, ±30 s) in `_app/auth.php`; Geheimnis verschlüsselt mit AAD `accounts.totp:<id>`.
- SMTP-Client in `_app/mail.php` (SSL/STARTTLS/ohne, AUTH LOGIN).
- `/api/m/stand` (rev-Kennung) gegen gegenseitiges Überschreiben mehrerer Manager.
- Design: `design.stil` → `stilCss()` in `shared/theme.js` (nur Selektoren, keine Inline-Stile).
- Manager-Name: sichtbar „uffjepasst Manager“ (`build.productName`), **intern bleibt `productName` = „sicherissicher Manager“**. Der interne Name bestimmt Datenordner und Windows-Schlüsselschutz (safeStorage liest seinen Schlüssel aus „Local State“ des Standardordners, schon bevor `main.js` läuft) – ein neuer Name machte alle gespeicherten Schlüssel unlesbar. Auch die appId bleibt, damit das Setup die alte Version ersetzt.

- Hausstil-Grafiken liegen in `website/assets/art/` (SVG-Quellen, PNG-Icons mit sharp gerendert). Die Seitenvorlagen im Stil stehen in `shared/vorlagen.js` (`STILE.uffjepasst`), ausgewählt über `stil` beim Erzeugen; die Manager-Vorschau biegt `/assets/art/` auf die gebündelten Dateien um.

## Stand der Tests (Version 2.3.0)
- Website: 155/155 – mit und ohne sodium (`SIS_OHNE=sodium`).
- Manager-Kern: 68/68 (FTP-Installation, Veröffentlichen, Konflikt mehrerer Manager, Layout-CSS,
  AV-Vertrag, Medien, eigene Schriften, uffjepasst-Vorlage + neue Bausteine ohne Inline-Stile,
  Code-Update, Domainwechsel, Sicherung, signierte Updates).
- Oberfläche: alle Bereiche, neue Bereiche (Layout, Englisch, Eskalation/SMTP, Übernahme, Stil-Vorlage `schritte-stil.js`), Exporte, gebaute exe.
- **Nicht getestet:** echte SMS, echte Push-Zustellung, echter SMTP-Server, Authenticator-App am Handy.

Offene Punkte und Vorschläge: [OFFENE-PUNKTE.md](OFFENE-PUNKTE.md).
