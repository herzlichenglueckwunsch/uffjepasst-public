# Stand & offene Punkte (Version 2.3.0)

## Neu in 2.3.0 (Design uffjepasst)

| Was | Wo |
|---|---|
| **Eigenes Motiv und Logo**: Sprechblase mit Ausrufezeichen auf Absperrband (`/assets/art/uffjepasst-motiv.svg`), Logo und App-Icons (`uffjepasst-zeichen.svg`, PNG 32–512). Neue Projekte mit Startdesign „uffjepasst“ bekommen beides automatisch. | Website |
| **Vorlage „uffjepasst-Stil“** für Startseite und `/info`: Aufmacher mit Motiv daneben und rundem Sticker, schräges Laufband, nummerierte Schritte, dunkler Zahlen-Block, Notruf-Hinweis. Bestehende Seiten per Knopf umstellen (oder zurück auf „schlicht“). | Seiten → Startseite / Info → „Vorlage:“ |
| **Neue Bausteine**: *Laufband* (Text läuft als Band durch, schräg, 3 Tempi, steht still bei „Bewegung reduzieren“), *Zahlen* (große Kennzahlen), *Grafik groß* (Bild/Motiv mit Kippen und hartem Schatten). Aufmacher: neu *Bild daneben* und *Sticker*. | Seiten → Baustein hinzufügen |
| Leerer Sponsoren-Block wird auf der Website nicht mehr als leere Fläche angezeigt. | Website |

Alle neuen Teile funktionieren mit jedem Design (Farben kommen aus dem Preset).

## Neu in 2.2.0 („uffjepasst“)

| Was | Wo |
|---|---|
| **Name uffjepasst** – Manager heißt jetzt „uffjepasst Manager“, neuer Hausstil „uffjepasst“ (Signalgelb/Schwarz mit Absperrband). Einfach drüber installieren – Projekte und Schlüssel bleiben erhalten (mit den echten Daten geprüft). | Manager |
| **Notruf-Eskalation**: Übernimmt niemand einen Notruf innerhalb von 3 Minuten (einstellbar), wird das ganze Team des Events und die Leitung erneut alarmiert – einmal. | Team & Alarm → Alarm & Push |
| **Rückmeldung an die meldende Person**: Nach dem Notruf sieht sie „Warte auf Rückmeldung …“ und dann „Das Team hat deinen Alarm gesehen“. Sie kann über einen Link Standort/Infos nachreichen. | Meldeseite |
| **„Ich kümmere mich“** in Team-App und Manager – stoppt die Eskalation. | Team-App, Manager → Meldungen |
| **Englische Meldeseite** (automatisch nach Browsersprache, Umschalter oben rechts), eigene englische Texte und Ortsnamen möglich. | Events → Englische Fassung |
| **Zwei-Faktor-Anmeldung** (Authenticator-App) für den Team-Bereich; Manager kann sie zurücksetzen. | Team-App → Konto, Manager → Zugänge |
| **E-Mail über SMTP** inkl. Test-Mail (landet seltener im Spam). | Team & Alarm → Alarm & Push |
| **Schutz bei mehreren Managern**: Wer veröffentlicht, nachdem ein anderer Rechner veröffentlicht hat, wird gewarnt und kann den Stand der Website übernehmen. | Veröffentlichen |
| **Layout-Einstellungen**: Hintergrund (Verlauf, Muster, Bild), Absperrband/Linie, Überschriften-Akzent, Knopf- und Linkstil, Kopfzeile, Abstände, Kartenstil, sanftes Einblenden, **automatisch hell/dunkel** nach Gerät. | Design → Layout |
| **Hinweisleiste** im Manager: Website nicht erreichbar (mit Desktop-Benachrichtigung), alter Programmcode auf dem Server, Sicherung fällig. | Manager |
| **Flyer mit 3 mm Beschnitt** für Druckereien. | Flyer & QR → PDF |
| **Muster-AV-Vertrag** (Art. 28 DSGVO) als Seite `/avv`. | Seiten → Rechtliches |
| Fehler behoben: gelöschte Standard-Orte tauchten wieder auf; Team-Liste erschien nach schnellem Reiterwechsel doppelt. | |

Aus 2.1.0: Verschlüsselung ohne sodium, CDN-sichere Missbrauchsbremse, sitemap.xml, eigene Schriften.

## Bitte selbst testen (Betreiber)

1. **Website-Code auf 2.3.0 bringen – bei jeder Domain** (System → „Website-Code aktualisieren“). Danach Testmeldung und **Test-Notruf** auf einem Test-Event: Kommt die Rückmeldung „gesehen“, wenn du in der Team-App „Ich kümmere mich“ drückst? Kommt nach 3 Minuten ohne Übernahme die Eskalation?
2. **Echte Zustellung**: Push auf Android und iPhone, SMS mit echtem Anbieter, E-Mail über SMTP (Hostinger-Postfach).
3. **Zwei-Faktor** einmal mit deinem Handy einrichten und wieder anmelden.
4. Rechtstexte (inkl. `/avv`) prüfen lassen.
5. Neue Domain **uffjepasst.de**: im Manager als neues Projekt anlegen (Startdesign „uffjepasst“) und installieren.

## Noch offen / Ideen

- Die Eskalation läuft ohne Cron: geprüft wird, sobald jemand die Website aufruft (Team-App, Manager, wartende Person fragen alle paar Sekunden nach). Ist zu dem Zeitpunkt niemand auf der Seite, verzögert sie sich. Wer ganz sicher gehen will: im hPanel einen Cron-Job einrichten, der jede Minute `https://<domain>/healthz?tick=1` aufruft (siehe Einrichtung, Schritt 6).
- Weitere Sprachen der Meldeseite (Türkisch, Arabisch, Ukrainisch …) – Texte liegen zentral in `_app/i18n.php`.
- Barrierefreiheit von Fachleuten oder Betroffenen testen lassen (Screenreader, Tastatur).
- Code-Signatur der .exe (SmartScreen-Warnung), ca. 100–300 €/Jahr.
- Oberflächentests laufen nur lokal (Electron); Website- und Kern-Tests auch auf GitHub.
