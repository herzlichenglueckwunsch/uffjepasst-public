# uffjepasst – Einrichtung Schritt für Schritt

Für Laien geschrieben. Du brauchst: einen Windows-Rechner, ein Hostinger-Paket
(Premium oder Business reicht) und eine oder mehrere Domains
(uffjepasst.de, safespaceforall.de, sicherissicher.de). Zeit: ca. 45 Minuten pro Domain.

> uffjepasst hieß bis Version 2.1 „sicherissicher“. Wer den alten Manager schon
> benutzt: einfach die neue Version drüber installieren – Projekte, Schlüssel und
> Flyer bleiben erhalten.

---

## 1. Hostinger vorbereiten (einmal pro Domain)

1. **Domain mit dem Hosting verbinden.** hPanel → *Websites* → *Website hinzufügen*
   → „Leere Website“ / „Eigene Website“ → Domain wählen. Bei Domains, die woanders
   gekauft wurden: dort die Nameserver von Hostinger eintragen (stehen im hPanel).
   Das kann bis zu 24 Stunden dauern.
2. **SSL einschalten.** hPanel → Website → *Sicherheit* → *SSL* → „Installieren“
   (kostenlos). Ohne SSL funktionieren Push-Benachrichtigungen nicht.
3. **PHP-Version.** hPanel → Website → *Erweitert* → *PHP-Konfiguration* →
   **8.2 oder neuer**. Unter „PHP-Erweiterungen“ sicherstellen, dass angehakt sind:
   `pdo_sqlite`, `openssl`, `gd`, `curl`, `mbstring`, `fileinfo`, am besten auch
   `sodium` (geht seit 2.1 auch ohne – der Manager prüft das später).
4. **FTP-Zugang.** hPanel → Website → *Dateien* → *FTP-Konten*. Notiere:
   FTP-IP oder Hostname, Benutzer (u123456789…), Port 21. Passwort dort setzen.

> Mehrere Domains? Entweder **getrennte Websites** (je ein Projekt im Manager,
> getrennte Daten) – oder eine Website und die anderen Domains im hPanel als
> **Alias / Weiterleitung** auf die erste. Beides geht; der Manager kann beides verwalten.
> Für **uffjepasst.de** empfiehlt sich ein eigenes Projekt mit dem Startdesign „uffjepasst“.

---

## 2. Manager installieren

`ABLIEFERUNG\1_MANAGER_INSTALLIEREN\uffjepasst-Manager-Setup-2.2.0.exe`
doppelklicken. Windows warnt evtl. („Unbekannter Herausgeber“), weil die Datei
nicht kostenpflichtig signiert ist → *Weitere Informationen* → *Trotzdem ausführen*.
Ohne Installation geht auch die `…-portable.exe` (z. B. vom USB-Stick).

Deine Daten (Projekte, Entwürfe, Flyer, Schlüssel) liegen danach unter
`%APPDATA%\sicherissicher Manager` – nicht im Programmordner. (Der Ordner behält den
alten Namen, damit gespeicherte Schlüssel lesbar bleiben.)

---

## 3. Projekt anlegen und Website installieren

1. Manager starten → **Erstes Projekt anlegen**: Name, Domain (ohne https://),
   Kontakt-E-Mail, Startdesign.
2. Bereich **System → Website & Installation**:
   - FTP-Daten eintragen → **Verbindung testen**.
   - Bei „Website installieren“ deinen Zugang für den Web-Admin festlegen
     (Benutzername + Passwort **notieren**) → **Jetzt installieren**.
   - Der Manager lädt alles hoch, erzeugt die geheimen Schlüssel, prüft die
     Website (Sperren, PHP, Schreibrechte) und legt deinen Inhaber-Zugang an.
3. **Schlüssel sichern** (Knopf erscheint nach der Installation): auf einen
   USB-Stick oder in deinen Passwortmanager. Ohne diese Datei sind Meldungen
   nach einem Rechnerverlust nicht mehr lesbar.
4. Unten links **Veröffentlichen** – jetzt stehen Startseite, /info,
   Impressum, Datenschutz, Kontakt, AGB und der Muster-AV-Vertrag (/avv) online.

*Kein FTP möglich?* System → „Ohne FTP installieren“: ZIP aus
`ABLIEFERUNG\2_WEBSITE_PAKET` im Hostinger-Dateimanager nach `public_html`
hochladen und entpacken, im Manager „Schlüsseldatei erzeugen“ und diese
`config.php` nach `public_html/_data/` hochladen.

**Zweite Domain:** oben links auf das Projekt klicken → *Neues Projekt* –
oder unter System → Manager & Projekte ein bestehendes **duplizieren**
(übernimmt Design und Seiten). Danach wie oben installieren.

---

## 4. Rechtliches ausfüllen (Pflicht!)

**Seiten → Rechtliches**: Name/Verein, ladungsfähige Anschrift, E-Mail,
SMS-Anbieter, Löschfrist → **Rechtsseiten neu erzeugen** → **Veröffentlichen**.
Rot markierte `[[…]]` bedeuten: hier fehlt noch etwas. Die Texte sind gute
Vorlagen, aber keine Rechtsberatung – einmal prüfen lassen.

---

## 5. Design und Seiten

- **Design**: Stil wählen (uffjepasst, Nacht, Tag, Lila Plakat, Layer, Weich,
  Klar lesbar, Beton, Glut), Farben (mit Lesbarkeits-Prüfung), Schriften (19 freie,
  eigene unter *Schrift → Eigene Schriften* hochladen), **Layout** (Hintergrund mit Verlauf, Muster oder Bild, Absperrband,
  Überschriften-, Knopf- und Linkstil, Kopfzeile, Abstände, Einblenden,
  automatisch hell/dunkel nach Gerät), Effekte (Körnung, Leuchten, Milchglas,
  Ebenen-Schatten), Favicon.
  „Farben aus einer Grafik übernehmen“ liest Farben aus deinem SVG.
- **Seiten**: Startseite, `/info` (Präsentation/Bewerbung), eigene Seiten.
  Aus Bausteinen (Aufmacher, Karten, Schritte, Preise, FAQ, Bild+Text,
  Laufband, Zahlen, Grafik groß …). Startseite und Info lassen sich per
  „Vorlage: uffjepasst-Stil“ auf den Hausstil mit Motiv, Sticker und Laufband setzen.
  Rechts siehst du sofort die Vorschau – genau so, wie es online aussieht.
- Alles ist erst ein **Entwurf**. Online erst nach **Veröffentlichen**.

---

## 6. Team und Alarm

**Team & Alarm → Zugänge**: Für jede Person einen Zugang anlegen (Rolle
„Team“ sieht nur zugewiesene Events). Die Person meldet sich unter
`deinedomain.de/team` an. Das ist auch dein **Web-Admin** für unterwegs.

**Push (kostenlos):** Jede Person öffnet `/team` am Handy, meldet sich an und
tippt „Benachrichtigungen einschalten“. iPhone: vorher *Teilen → Zum
Home-Bildschirm*, dann aus dem Symbol öffnen (ab iOS 16.4).

**SMS (optional, kostet pro SMS):**
- *Twilio*: twilio.com → Konto → Guthaben (z. B. 10 €) aufladen,
  **Auto-Aufladen aus lassen**. Account SID + Auth Token in den Manager.
  ~8 Cent/SMS nach Deutschland.
- *seven.io*: deutscher Anbieter, kein Abo, API-Schlüssel eintragen.
- *SMS Gateway for Android*: kostenlose App auf einem alten Android-Handy
  mit SIM-Karte (SMS-Flat = 0 €).
- **Tageslimit** setzen (Standard 60). Mit begrenztem Guthaben ist das
  Risiko gedeckelt. Dann „Zugang prüfen“ und „Test-SMS“.

**Eskalation:** Übernimmt niemand einen Notruf („Ich kümmere mich“ in der
Team-App), wird nach 3 Minuten das ganze Team erneut alarmiert (Team & Alarm →
Alarm & Push). Die meldende Person sieht, sobald jemand übernommen hat.
Damit das auch klappt, wenn gerade niemand die Website offen hat, im hPanel unter
*Erweitert → Cron Jobs* einen Job „jede Minute“ mit diesem Befehl anlegen:
`wget -q -O /dev/null "https://deinedomain.de/healthz?tick=1"`

**E-Mail (optional):** Team & Alarm → Alarm & Push → „Über eigenen Mailserver“.
Bei Hostinger ein Postfach anlegen (z. B. alarm@deinedomain.de), dann
`smtp.hostinger.com`, Port 465, SSL. „Test-Mail“ prüft es.

**Zwei-Faktor:** Jede*r kann in der Team-App unter ⚙ → Konto die Anmeldung mit
Authenticator-App einschalten. Für Inhaber und Leitung sehr empfohlen.

---

## 7. Ein Event durchführen

1. **Events → Neu**: Name, Event-Code (z. B. `sommerfest`), Datum. Unter
   *Englische Fassung* eigene englische Texte und Ortsnamen eintragen (sonst
   englische Standardtexte) – Gäste mit fremdsprachigem Handy sehen die Seite
   automatisch auf Englisch.
2. **Team im Dienst** eintragen (Name, Handynummer, Zugang für Push,
   immer / Schichtplan). **Alarm testen**.
3. **Flyer & QR**: Vorlage wählen (oder eigenes SVG hochladen), Texte,
   Farben, Schriften, Logos → **PNG**, **PDF**, **Druckbogen A4** (mehrere
   pro Blatt mit Schnittmarken) oder **Nur QR-Code**.
   *Canva:* PDF exportieren → in Canva „Importieren“ → Texte bleiben
   bearbeitbar. *Druckerei:* PDF mit „3 mm Beschnitt“ wählen.
4. Während des Events: Meldungen kommen im Manager (**Meldungen**, mit
   Desktop-Hinweis bei Notruf) und unter `/team` an.
5. Danach: Event **archivieren**. Meldungen löschen sich nach der Frist selbst.
   **System → Sicherung erstellen** nicht vergessen.

**Eigene Subdomain pro Event** (z. B. `sommerfest.safespaceforall.de`):
hPanel → *Domains* → *Subdomains* → Subdomain anlegen und als Ordner
`public_html` wählen (den gleichen wie die Hauptseite). Der Manager erkennt die
Subdomain automatisch. Im Flyer unter „Adresse“ dann *Subdomain* wählen.
Ohne Subdomain funktioniert immer `deinedomain.de/e/code`.

---

## 8. Updates – nur eine .exe

Der Manager aktualisiert sich selbst: Neue Versionen legst du (oder ich) als
Ordner nach `ABLIEFERUNG\3_MANAGER_UPDATES\<version>`. Im Manager
**System → Updates → Update-Ordner hochladen** – danach holen sich alle
Manager, die diese Website als Update-Quelle haben, die neue Version beim
Start selbst (mit Signaturprüfung). Neuer Website-Code wird danach unter
**System → Website & Installation → Website-Code aktualisieren** eingespielt.
Daten, Schlüssel und Bilder werden dabei nie angefasst.

---

## Wenn etwas hakt

| Problem | Lösung |
|---|---|
| „FTP-Anmeldung abgelehnt“ | Passwort im hPanel neu setzen, Benutzer genau so wie dort angezeigt |
| „Website nicht erreichbar“ | Domain zeigt noch nicht auf Hostinger (DNS, bis 24 h) oder SSL fehlt |
| Nur `www.…` geht, ohne www „ECONNREFUSED“ | Domain ist frisch umgestellt, dein Internetanbieter merkt sich noch die alte Adresse (meist bis 3 h). Ab 2.0.1 arbeitet der Manager so lange automatisch über www. |
| Prüfung: „Schlüsseldatei ist gesperrt“ rot | `.htaccess` wurde nicht hochgeladen – Code aktualisieren, sonst melden |
| PHP-Erweiterung fehlt | hPanel → PHP-Konfiguration → Erweiterungen |
| „Jemand anderes hat zwischendurch veröffentlicht“ | Ein zweiter Manager (anderer Rechner) hat veröffentlicht. „Stand der Website holen“, Änderungen neu machen, veröffentlichen. |
| Handy mit Authenticator verloren | Manager → Team & Alarm → Zugang bearbeiten → „Zwei-Faktor zurücksetzen“ |
| Push kommt nicht an | Seite über **https** öffnen, iPhone als Home-Bildschirm-App |
| Neuer Rechner | Manager installieren, Projekt anlegen, *Schlüssel-Datei einspielen* |
