/* Standardseiten als Bausteine: Startseite, /info (Präsentation), Impressum,
   Datenschutz, Kontakt, AGB. Werden beim Anlegen eines Projekts erzeugt und
   lassen sich im Manager unter "Seiten" frei umbauen. Die Rechtstexte sind
   sorgfältige Vorlagen, aber keine Rechtsberatung – vor dem Start prüfen
   lassen. Fehlende Angaben stehen als [[…]] im Text und werden im Manager
   rot markiert. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SisVorlagen = factory();
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var LEER = function (v, platzhalter) { return v && String(v).trim() ? String(v).trim() : '[[' + platzhalter + ']]'; };

  /* d = { name, domain, betreiber: {name, anschrift, email, telefon, verantwortlich, ustid},
           hoster: {name, anschrift}, sms: 'none'|'twilio'|'seven'|'gateway'|'http', aufbewahrung: 90 } */
  function daten(d) {
    d = d || {};
    var b = d.betreiber || {};
    var h = d.hoster || {};
    return {
      name: d.name || 'uffjepasst',
      domain: d.domain || '[[Domain]]',
      bName: LEER(b.name, 'Name / Verein'),
      bAnschrift: LEER(b.anschrift, 'Straße Nr., PLZ Ort'),
      bMail: LEER(b.email, 'E-Mail-Adresse'),
      bTel: b.telefon ? String(b.telefon).trim() : '',
      bVerantwortlich: LEER(b.verantwortlich || b.name, 'verantwortliche Person'),
      bUst: b.ustid ? String(b.ustid).trim() : '',
      hName: h.name || 'Hostinger International Ltd.',
      hAnschrift: h.anschrift || '61 Lordou Vironos Street, 6023 Larnaca, Zypern',
      sms: d.sms || 'none',
      tage: Number(d.aufbewahrung) || 90,
    };
  }

  function rt(titel, text) { return { typ: 'rechtstext', titel: titel, text: text }; }

  function impressum(x) {
    return [rt('Impressum',
      '## Angaben gemäß § 5 DDG\n' + x.bName + '\n' + x.bAnschrift.replace(/,\s*/g, '\n') + '\n\n'
      + '## Kontakt\nE-Mail: ' + x.bMail + (x.bTel ? '\nTelefon: ' + x.bTel : '') + '\n\n'
      + (x.bUst ? '## Umsatzsteuer-ID\nUmsatzsteuer-Identifikationsnummer gemäß § 27a UStG: ' + x.bUst + '\n\n' : '')
      + '## Verantwortlich für den Inhalt nach § 18 Abs. 2 MStV\n' + x.bVerantwortlich + '\n' + x.bAnschrift.replace(/,\s*/g, '\n') + '\n\n'
      + '## Verbraucherstreitbeilegung\nWir sind nicht bereit und nicht verpflichtet, an Streitbeilegungsverfahren vor einer Verbraucherschlichtungsstelle teilzunehmen.\n\n'
      + '## Haftung für Links\nUnsere Seiten enthalten Links zu externen Websites. Auf deren Inhalte haben wir keinen Einfluss; verantwortlich ist der jeweilige Anbieter. Bei Bekanntwerden von Rechtsverletzungen entfernen wir solche Links umgehend.')];
  }

  function datenschutz(x) {
    var smsText = {
      none: '',
      twilio: 'Für den SMS-Versand nutzen wir **Twilio** (Twilio Ireland Ltd., 25-28 North Wall Quay, Dublin 1, Irland; Muttergesellschaft Twilio Inc., USA). Übermittelt werden nur die Telefonnummer des Team-Mitglieds und der Alarmtext. Twilio ist nach dem EU-US Data Privacy Framework zertifiziert; zusätzlich gelten die Standardvertragsklauseln der EU-Kommission.',
      seven: 'Für den SMS-Versand nutzen wir **seven.io** (sms77 io GmbH, Tibarg 32, 22459 Hamburg). Übermittelt werden nur die Telefonnummer des Team-Mitglieds und der Alarmtext. Die Verarbeitung erfolgt in Deutschland.',
      gateway: 'SMS werden über ein eigenes Android-Telefon des Betreibers verschickt. Dabei werden Telefonnummer und Alarmtext an dieses Gerät und von dort über das Mobilfunknetz übertragen.',
      http: 'Für den SMS-Versand nutzen wir einen externen SMS-Dienst. Übermittelt werden nur die Telefonnummer des Team-Mitglieds und der Alarmtext. Den Anbieter nennen wir auf Anfrage.',
    }[x.sms] || '';
    return [rt('Datenschutzerklärung',
      '## Kurz gesagt\n'
      + '- Auf den öffentlichen Seiten setzen wir **keine Cookies** und binden **keine Tracking- oder Werbedienste** ein.\n'
      + '- **Wir speichern keine IP-Adressen.** Unser Hosting-Anbieter protokolliert technisch bedingt Zugriffe (siehe „Hosting“).\n'
      + '- Meldungen werden **verschlüsselt** gespeichert und nach spätestens ' + x.tage + ' Tagen automatisch gelöscht.\n'
      + '- Du musst keinen Namen, keine E-Mail-Adresse und keine Telefonnummer angeben, um etwas zu melden.\n\n'
      + '## Verantwortlich\n' + x.bName + '\n' + x.bAnschrift + '\nE-Mail: ' + x.bMail + '\n\n'
      + '## Hosting\nDiese Website liegt bei ' + x.hName + ', ' + x.hAnschrift + '. Beim Aufruf jeder Website übermittelt dein Browser technisch notwendig Daten wie IP-Adresse, Zeitpunkt, aufgerufene Adresse und Browsertyp. Der Hosting-Anbieter speichert diese in Server-Protokollen, um den Betrieb und die Sicherheit zu gewährleisten, und löscht sie nach kurzer Zeit. Wir selbst werten diese Protokolle nicht aus und legen keine IP-Adressen in unserer Datenbank ab. Rechtsgrundlage ist Art. 6 Abs. 1 lit. f DSGVO (sicherer Betrieb). Mit dem Anbieter besteht ein Vertrag zur Auftragsverarbeitung.\n\n'
      + '## Meldungen über die Event-Seiten\nWenn du über eine Event-Seite etwas meldest, speichern wir: deinen Text, freiwillige Angaben zu Ort, Zeit und beteiligten Personen, freiwillig hochgeladene Fotos sowie den Zeitpunkt. Fotos werden vor dem Speichern neu berechnet; dabei gehen Metadaten wie Standort und Kameradaten verloren. Alle Inhalte werden verschlüsselt abgelegt und sind nur für das Awareness-Team des jeweiligen Events lesbar.\n\n'
      + 'Meldungen können besonders schutzwürdige Angaben enthalten (z. B. zu Gesundheit oder sexueller Belästigung). Du entscheidest selbst, was du schreibst. Rechtsgrundlage ist deine Einwilligung durch das Absenden (Art. 6 Abs. 1 lit. a, Art. 9 Abs. 2 lit. a DSGVO) sowie unser berechtigtes Interesse, Menschen auf Veranstaltungen zu schützen (Art. 6 Abs. 1 lit. f DSGVO). Meldungen werden nach spätestens ' + x.tage + ' Tagen automatisch gelöscht, früher, wenn das Team sie abschließt und löscht.\n\n'
      + '## Notruf-Knopf\nDer Notruf-Knopf alarmiert das Awareness-Team vor Ort, auf Wunsch mit dem angegebenen Ort. Er ersetzt nicht den Notruf: **Bei Lebensgefahr wähle 112, bei einer Straftat 110.**\n\n'
      + '## Antwort-Link\nNach einer Meldung bekommst du einen geheimen Link. Wer ihn kennt, kann die Antworten des Teams lesen und schreiben. Wir speichern nur einen nicht umkehrbaren Prüfwert des Links. Bewahre ihn gut auf und gib ihn nicht weiter.\n\n'
      + '## Missbrauchsschutz ohne IP-Speicherung\nUm massenhafte Fehlmeldungen zu verhindern, zählen wir Anfragen kurzzeitig über einen Prüfwert, der aus der IP-Adresse und einem stündlich wechselnden Geheimnis gebildet wird. Die IP-Adresse selbst wird nicht gespeichert; der Prüfwert ist nach spätestens zwei Stunden nicht mehr zuordenbar und wird gelöscht.\n\n'
      + '## Statistik ohne Cookies\nWir zählen Seitenaufrufe pro Tag, um zu sehen, ob die Seiten genutzt werden. Dabei entsteht kein Profil: Es werden keine Cookies gesetzt, keine IP-Adressen gespeichert und keine Daten an Dritte gegeben. Auf den Meldeseiten der Events gibt es nur reine Zähler (Aufrufe, Scans, Meldungen). Auf den allgemeinen Seiten bilden wir, um Besuche nicht doppelt zu zählen, für einen Tag einen Prüfwert aus IP-Adresse, Browserkennung und einem täglich neuen Geheimnis; am Folgetag ist er nicht mehr zuordenbar. Rechtsgrundlage ist Art. 6 Abs. 1 lit. f DSGVO.\n\n'
      + '## Team-Bereich\nDer Team-Bereich unter /team ist nur für Mitglieder des Awareness-Teams. Für die Anmeldung setzen wir dort ein technisch notwendiges Cookie (§ 25 Abs. 2 TDDDG), das beim Abmelden oder nach spätestens 24 Stunden ungültig wird. Wir speichern Benutzername, Anzeigename, Passwort (nur als Prüfwert) und die Zuordnung zu Events.\n\n'
      + '## Alarmierung des Teams\nFür Alarme speichern wir die Telefonnummern der Team-Mitglieder verschlüsselt. Push-Benachrichtigungen laufen über den Push-Dienst des jeweiligen Browsers (z. B. Google, Mozilla oder Apple); übertragen wird nur eine verschlüsselte Nachricht. '
      + (smsText ? smsText + ' ' : '') + 'Rechtsgrundlage ist Art. 6 Abs. 1 lit. b und f DSGVO.\n\n'
      + '## Sponsoren und Spenden\nLogos von Unterstützenden werden von unserem eigenen Server geladen. Klickst du darauf, leiten wir dich weiter und zählen den Klick ohne Personenbezug. Für die verlinkten Seiten gelten deren eigene Datenschutzerklärungen.\n\n'
      + '## Deine Rechte\nDu hast das Recht auf Auskunft, Berichtigung, Löschung, Einschränkung der Verarbeitung, Datenübertragbarkeit und Widerspruch (Art. 15–21 DSGVO) sowie das Recht, eine Einwilligung jederzeit für die Zukunft zu widerrufen. Da Meldungen anonym sind, können wir sie dir oft nicht zuordnen – nenne uns dann die Referenznummer oder nutze deinen Antwort-Link.\n\n'
      + 'Du kannst dich bei einer Datenschutz-Aufsichtsbehörde beschweren, zum Beispiel bei der für unseren Sitz zuständigen.\n\n'
      + '## Kontakt zum Datenschutz\n' + x.bMail + '\n\nStand: ' + new Date().toLocaleDateString('de-DE', { month: 'long', year: 'numeric' }))];
  }

  function kontakt(x) {
    return [
      { typ: 'kontakt', titel: 'Kontakt', text: 'Fragen zu ' + x.name + ', zu einer Zusammenarbeit oder zu deinen Daten? Schreib uns.\n\n**Akute Notlage?** Bitte nicht hier – wähle **112** (Rettung) oder **110** (Polizei).', email: x.bMail.indexOf('[[') === 0 ? '' : x.bMail, telefon: x.bTel },
    ];
  }

  function agb(x) {
    return [rt('Allgemeine Geschäftsbedingungen',
      '## 1. Geltungsbereich\nDiese Bedingungen gelten für die Nutzung von ' + x.name + ' (' + x.domain + ') durch Veranstaltende, die für ihre Veranstaltung eine Melde- und Alarmseite einrichten lassen. Abweichende Bedingungen gelten nur, wenn wir ihnen schriftlich zustimmen.\n\n'
      + '## 2. Leistung\nWir stellen für die vereinbarte Dauer eine Event-Seite mit QR-Code bereit, über die Gäste anonym Meldungen abgeben und das Awareness-Team alarmieren können, sowie einen Team-Bereich zur Bearbeitung. Der Funktionsumfang ergibt sich aus dem gewählten Paket.\n\n'
      + '## 3. Kein Ersatz für Notruf und Sicherheitsdienst\nDer Dienst unterstützt das Awareness-Team. Er ersetzt weder Rettungsdienst, Polizei noch Sicherheits- oder Sanitätsdienst. Auf allen Seiten wird auf die Notrufnummern 112 und 110 hingewiesen.\n\n'
      + '## 4. Verfügbarkeit\nWir bemühen uns um einen störungsfreien Betrieb. Ausfälle durch Wartung, Störungen beim Hosting-, Mobilfunk-, SMS- oder Push-Anbieter oder höhere Gewalt sind nicht vollständig auszuschließen. Die Zustellung von SMS und Push-Nachrichten kann nicht garantiert werden; Veranstaltende sorgen für eine zusätzliche Erreichbarkeit vor Ort.\n\n'
      + '## 5. Pflichten der Veranstaltenden\nVeranstaltende benennen ein erreichbares Team, halten die Zugangsdaten geheim, informieren ihr Team über den Umgang mit Meldungen und nutzen die Daten nur zum Schutz der Gäste. Meldungen dürfen nicht an Unbefugte weitergegeben werden.\n\n'
      + '## 6. Datenschutz\nSoweit wir personenbezogene Daten im Auftrag der Veranstaltenden verarbeiten, schließen wir einen Vertrag zur Auftragsverarbeitung nach Art. 28 DSGVO (Muster unter /avv). Meldungen werden verschlüsselt gespeichert und nach der vereinbarten Frist gelöscht.\n\n'
      + '## 7. Vergütung\nEs gelten die bei Auftrag vereinbarten Preise. Kosten für SMS können nach Verbrauch gesondert berechnet werden. Rechnungen sind innerhalb von 14 Tagen ohne Abzug fällig.\n\n'
      + '## 8. Haftung\nWir haften unbeschränkt bei Vorsatz, grober Fahrlässigkeit und bei Verletzung von Leben, Körper oder Gesundheit. Bei leichter Fahrlässigkeit haften wir nur bei Verletzung wesentlicher Vertragspflichten und begrenzt auf den vorhersehbaren, vertragstypischen Schaden.\n\n'
      + '## 9. Laufzeit und Kündigung\nDie Laufzeit ergibt sich aus dem Auftrag. Das Recht zur Kündigung aus wichtigem Grund bleibt unberührt.\n\n'
      + '## 10. Schlussbestimmungen\nEs gilt deutsches Recht. Sollte eine Bestimmung unwirksam sein, bleibt der Rest wirksam.\n\nStand: ' + new Date().toLocaleDateString('de-DE', { month: 'long', year: 'numeric' }))];
  }

  /* Muster-Auftragsverarbeitungsvertrag (Art. 28 DSGVO) für Veranstaltende.
     Wird als Seite /avv veröffentlicht (nicht im Menü, nicht in Suchmaschinen). */
  function avv(x) {
    return [rt('Vertrag zur Auftragsverarbeitung (Muster)',
      'Zwischen der veranstaltenden Stelle (**Verantwortliche**) und ' + x.bName + ', ' + x.bAnschrift + ' (**Auftragsverarbeiter**). Die Felder in eckigen Klammern beim Abschluss ausfüllen; ein Exemplar je Partei.\n\n'
      + '## 1. Gegenstand und Dauer\nDer Auftragsverarbeiter stellt für die Veranstaltung [Name, Datum, Ort] eine Melde- und Alarmseite von ' + x.name + ' bereit. Der Vertrag gilt für die Dauer der Nutzung und endet mit der Löschung aller Daten (Ziffer 9).\n\n'
      + '## 2. Art und Zweck der Verarbeitung\nEntgegennahme, Speicherung und Weitergabe an das Awareness-Team von anonymen Meldungen und Notrufen der Gäste sowie Alarmierung des Teams (Push, SMS, E-Mail). Zweck ist der Schutz von Gästen vor Belästigung, Diskriminierung und Gewalt.\n\n'
      + '## 3. Art der Daten und betroffene Personen\n- Gäste, die melden: Meldungstext, freiwillige Angaben zu Ort, Zeit und beteiligten Personen, freiwillige Fotos (ohne Metadaten). Keine Namen oder Kontaktdaten, keine IP-Adressen.\n- In Meldungen beschriebene Personen: Beschreibungen, die Meldende freiwillig angeben (kann besondere Kategorien nach Art. 9 DSGVO betreffen).\n- Team-Mitglieder: Name, Benutzername, Handynummer, Dienstzeiten, Push-Abos.\n\n'
      + '## 4. Weisungen\nDer Auftragsverarbeiter verarbeitet die Daten nur auf dokumentierte Weisung der Verantwortlichen. Die Einstellungen der Veranstaltung (u. a. Löschfrist ' + x.tage + ' Tage, abgefragte Felder) gelten als Weisung. Hält er eine Weisung für rechtswidrig, teilt er das unverzüglich mit.\n\n'
      + '## 5. Vertraulichkeit\nZugriff haben nur Personen, die zur Vertraulichkeit verpflichtet sind. Das Awareness-Team benennt die Verantwortliche selbst; sie verpflichtet ihr Team zur Vertraulichkeit.\n\n'
      + '## 6. Technische und organisatorische Maßnahmen\n- Verschlüsselung aller Meldungsinhalte, Fotos und Telefonnummern (XChaCha20-Poly1305 bzw. AES-256-GCM), Übertragung nur per HTTPS.\n- Keine Speicherung von IP-Adressen, keine Cookies auf den Meldeseiten, keine Tracking- oder Werbedienste.\n- Zugriff für das Team nur mit persönlichem Konto, Rollen pro Veranstaltung, optional Zwei-Faktor-Anmeldung; Protokoll der Zugriffe ohne IP-Adressen.\n- Automatische Löschung nach der Frist; Sicherungskopien verschlüsselt.\n\n'
      + '## 7. Unterauftragsverarbeiter\nDie Verantwortliche stimmt folgenden Unterauftragsverarbeitern zu: ' + x.hName + ' (Hosting), ' + ({ twilio: 'Twilio Ireland Ltd. (SMS)', seven: 'sms77 io GmbH / seven.io (SMS)', gateway: 'keiner für SMS (eigenes Gerät)', http: '[SMS-Anbieter]' }[x.sms] || 'keine für SMS') + ', die Push-Dienste der Browserhersteller (nur verschlüsselte Benachrichtigungen ohne Inhalt der Meldung). Neue Unterauftragsverarbeiter werden vorher angekündigt; die Verantwortliche kann widersprechen.\n\n'
      + '## 8. Unterstützung\nDer Auftragsverarbeiter unterstützt bei Anfragen Betroffener (Art. 12–22 DSGVO), bei Datenpannen (Meldung an die Verantwortliche ohne schuldhaftes Zögern, spätestens binnen 24 Stunden nach Kenntnis) und bei einer Datenschutz-Folgenabschätzung, soweit nötig.\n\n'
      + '## 9. Löschung und Rückgabe\nNach Ende der Veranstaltung werden die Daten mit Ablauf der Löschfrist automatisch gelöscht. Auf Wunsch erhält die Verantwortliche vorher einen Export (CSV/JSON).\n\n'
      + '## 10. Nachweise und Kontrollen\nDer Auftragsverarbeiter weist die Einhaltung dieses Vertrags auf Anfrage nach (z. B. durch Beschreibung der Maßnahmen). Kontrollen vor Ort nach Absprache.\n\n'
      + '## Unterschriften\nOrt, Datum: ____________________\n\nVerantwortliche: ____________________\n\nAuftragsverarbeiter (' + x.bName + '): ____________________\n\n*Muster ohne Gewähr – keine Rechtsberatung.*')];
  }

  function start(x) {
    return [
      { typ: 'hero', eyebrow: 'Awareness auf Veranstaltungen', titel: x.name, text: 'Etwas ist nicht okay? Melde es anonym – das Awareness-Team vor Ort bekommt es sofort.', codeFeld: true, knoepfe: [], stil: { ausr: 'links' } },
      { typ: 'karten', titel: 'So funktioniert es', items: [
        { symbol: '📱', titel: 'QR-Code scannen', text: 'Auf der Veranstaltung hängen Aushänge mit QR-Code. Oder Event-Code oben eingeben.' },
        { symbol: '✍️', titel: 'Anonym melden', text: 'Kein Name, kein Konto, keine Telefonnummer. Fotos sind freiwillig.' },
        { symbol: '🛟', titel: 'Hilfe kommt', text: 'Das Team bekommt die Meldung sofort aufs Handy – im Notfall per Alarm.' },
      ] },
      { typ: 'text', titel: 'Akute Gefahr?', text: 'Bei Lebensgefahr wähle **112**, bei einer Straftat **110**. Diese Seite ersetzt keinen Notruf.', stil: { ton: 'flaeche' } },
      { typ: 'sponsoren', titel: '' },
    ];
  }

  function info(x) {
    return [
      { typ: 'hero', eyebrow: 'Für Veranstaltende', titel: 'Awareness, die in jede Hosentasche passt.', text: x.name + ' gibt deinem Event eine anonyme Meldestelle mit QR-Code und alarmiert dein Awareness-Team in Sekunden – ohne App, ohne Konto, ohne Tracking.', knoepfe: [{ text: 'Anfragen', link: '/kontakt', art: 'primary' }, { text: 'So funktioniert es', link: '#ablauf', art: 'normal' }] },
      { typ: 'karten', titel: 'Was dein Event bekommt', items: [
        { symbol: '🔳', titel: 'Eigene Event-Seite', text: 'Mit QR-Code, Logo und euren Farben. Flyer und Aushänge druckfertig.' },
        { symbol: '🔒', titel: 'Wirklich anonym', text: 'Keine Cookies, keine IP-Speicherung, Meldungen verschlüsselt und nach Frist gelöscht.' },
        { symbol: '🚨', titel: 'Alarm aufs Handy', text: 'Push und SMS an das Team im Dienst – mit Ort und Kurztext.' },
        { symbol: '💬', titel: 'Rückfragen möglich', text: 'Über einen geheimen Antwort-Link, ohne dass jemand Kontaktdaten preisgibt.' },
        { symbol: '👥', titel: 'Team-Bereich', text: 'Meldungen sehen, Status setzen, Notizen, Dienstplan – im Browser, auch am Handy.' },
        { symbol: '📊', titel: 'Auswertung', text: 'Wie viele Scans, Meldungen und Notrufe – ohne Personenbezug.' },
      ] },
      { typ: 'schritte', titel: 'Ablauf', items: [
        { titel: 'Anfragen', text: 'Kurz schreiben, wann und wo euer Event ist.' },
        { titel: 'Einrichten', text: 'Wir legen euer Event an, ihr bekommt Zugänge fürs Team.' },
        { titel: 'Aushängen', text: 'QR-Codes drucken und gut sichtbar aufhängen.' },
        { titel: 'Feiern', text: 'Euer Team wird alarmiert, wenn jemand Hilfe braucht.' },
      ] },
      { typ: 'preise', titel: 'Pakete', text: 'Preise sind Beispiele – im Manager unter „Seiten“ anpassen.', items: [
        { name: 'Einzel-Event', betrag: 'ab 49 €', hinweis: 'pro Veranstaltung', punkte: 'Event-Seite mit QR-Code\nTeam-Bereich\nPush-Alarm\nFlyer-Vorlagen', knopfText: 'Anfragen', knopfLink: '/kontakt' },
        { name: 'Festival', betrag: 'ab 149 €', hinweis: 'bis 5 Tage', punkte: 'Alles aus Einzel-Event\nSMS-Alarm inklusive Kontingent\nMehrere Orte und Schichten\nAuswertung danach', knopfText: 'Anfragen', knopfLink: '/kontakt', hervor: true },
        { name: 'Location', betrag: 'auf Anfrage', hinweis: 'dauerhaft', punkte: 'Für Clubs und Räume\nEigene Subdomain\nUnbegrenzt Events', knopfText: 'Anfragen', knopfLink: '/kontakt' },
      ] },
      { typ: 'faq', titel: 'Häufige Fragen', items: [
        { frage: 'Brauchen Gäste eine App?', antwort: 'Nein. QR-Code scannen, Seite öffnet sich im Browser.' },
        { frage: 'Ist das wirklich anonym?', antwort: 'Wir setzen keine Cookies, speichern keine IP-Adressen und fragen keine Kontaktdaten ab. Inhalte werden verschlüsselt gespeichert.' },
        { frage: 'Was passiert bei einem Notfall?', antwort: 'Der Notruf-Knopf alarmiert sofort das Team im Dienst. Für Lebensgefahr gilt immer: 112.' },
        { frage: 'Wie lange werden Meldungen gespeichert?', antwort: 'Höchstens ' + x.tage + ' Tage, danach werden sie automatisch gelöscht.' },
      ] },
      { typ: 'cta', titel: 'Euer nächstes Event sicherer machen?', text: 'Schreib uns – wir melden uns in der Regel innerhalb von zwei Tagen.', knoepfe: [{ text: 'Kontakt aufnehmen', link: '/kontakt', art: 'primary' }], stil: { ton: 'akzent', ausr: 'mitte' } },
    ];
  }

  /* Startseite und Info im uffjepasst-Stil: Motiv, Sticker, Laufband, große Zahlen */
  var MOTIV = { url: '/assets/art/uffjepasst-motiv.svg', w: 800, h: 720 };
  function startUffjepasst(x) {
    return [
      { typ: 'hero', eyebrow: 'Awareness auf Veranstaltungen', titel: 'Nicht okay? Sag was.', text: 'Melde es anonym – ohne App, ohne Konto. Das Awareness-Team vor Ort bekommt es sofort aufs Handy.',
        codeFeld: true, bild: MOTIV, bildAlt: '', bildSeite: true, sticker: 'Anonym & ohne App', knoepfe: [] },
      { typ: 'laufband', text: 'Uffjepasst aufeinander · Anonym melden · Keine Cookies · Keine IP-Adressen · Hilfe kommt', schraeg: true, tempo: 'normal' },
      { typ: 'schritte', titel: 'So einfach geht’s', items: [
        { titel: 'QR-Code scannen', text: 'Hängt überall auf der Veranstaltung. Oder Event-Code oben eintippen.' },
        { titel: 'Schreiben, was los ist', text: 'Kein Name, kein Konto. Ort und Foto nur, wenn du magst.' },
        { titel: 'Das Team kommt', text: 'Sofort aufs Handy – im Notfall per Alarm. Du siehst, wenn jemand übernimmt.' },
      ] },
      { typ: 'zahlen', titel: 'Was wir nicht wissen wollen', stil: { ton: 'dunkel' }, items: [
        { zahl: '0', text: 'Cookies auf dieser Seite' }, { zahl: '0', text: 'gespeicherte IP-Adressen' },
        { zahl: '0', text: 'Namen oder Telefonnummern von dir' }, { zahl: x.tage + ' T.', text: 'dann ist alles automatisch gelöscht' },
      ] },
      { typ: 'text', titel: 'Akute Gefahr?', text: 'Bei Lebensgefahr wähle **112**, bei einer Straftat **110**. Diese Seite ersetzt keinen Notruf.', stil: { ton: 'flaeche' } },
      { typ: 'sponsoren', titel: '' },
    ];
  }
  function infoUffjepasst(x) {
    var b = info(x);
    b[0] = Object.assign({}, b[0], { titel: 'Awareness mit Ansage.', bild: MOTIV, bildAlt: '', bildSeite: true, sticker: 'Deutsch & English' });
    b.splice(1, 0, { typ: 'laufband', text: 'QR-Code pro Event · Notruf-Knopf · Push & SMS · Eskalation · Deutsch & Englisch · Ohne Tracking', schraeg: true, tempo: 'normal' });
    b.splice(3, 0, { typ: 'zahlen', titel: 'In Zahlen', stil: { ton: 'dunkel' }, items: [
      { zahl: '1', text: 'QR-Code pro Event – Flyer druckfertig' }, { zahl: '3 Min.', text: 'bis das ganze Team alarmiert ist, wenn niemand reagiert' },
      { zahl: '2', text: 'Sprachen auf der Meldeseite' }, { zahl: '0', text: 'Tracker, Cookies, IP-Adressen' },
    ] });
    return b;
  }
  var STILE = { uffjepasst: { '': startUffjepasst, info: infoUffjepasst } };

  var SEITEN = [
    { slug: '', titel: 'Startseite', kind: 'landing', bau: start },
    { slug: 'info', titel: 'Info', kind: 'info', bau: info },
    { slug: 'impressum', titel: 'Impressum', kind: 'legal', bau: impressum },
    { slug: 'datenschutz', titel: 'Datenschutz', kind: 'legal', bau: datenschutz },
    { slug: 'kontakt', titel: 'Kontakt', kind: 'legal', bau: kontakt },
    { slug: 'agb', titel: 'AGB', kind: 'legal', bau: agb },
    { slug: 'avv', titel: 'Auftragsverarbeitung', kind: 'legal', bau: avv },
  ];

  /** Alle Standardseiten oder nur eine (slug). */
  /* d.stil = 'uffjepasst' liefert Startseite und Info im passenden Stil */
  function seiten(d, nurSlug) {
    var x = daten(d);
    var stil = STILE[(d && d.stil) || ''] || {};
    return SEITEN.filter(function (s) { return nurSlug === undefined || s.slug === nurSlug; }).map(function (s) {
      return { slug: s.slug, title: s.titel, kind: s.kind, blocks: (stil[s.slug] || s.bau)(x), css: '', meta: { description: '' }, published: true };
    });
  }

  function layout(d) {
    return {
      logo: null, zeigeName: true,
      nav: [{ text: 'Info', link: '/info' }, { text: 'Kontakt', link: '/kontakt' }],
      footerLinks: [{ text: 'Impressum', link: '/impressum' }, { text: 'Datenschutz', link: '/datenschutz' }, { text: 'Kontakt', link: '/kontakt' }, { text: 'AGB', link: '/agb' }],
      footerText: 'Keine Cookies · Kein Tracking · Wir speichern keine IP-Adressen',
    };
  }

  /** Findet [[Platzhalter]] in Bausteinen (für die rote Markierung im Manager). */
  function offenePlatzhalter(blocks) {
    var s = JSON.stringify(blocks || []);
    var m = s.match(/\[\[[^\]]{1,60}\]\]/g) || [];
    return m.filter(function (v, i) { return m.indexOf(v) === i; });
  }

  return { STILE: Object.keys(STILE), seiten: seiten, layout: layout, offenePlatzhalter: offenePlatzhalter, SEITEN: SEITEN.map(function (s) { return { slug: s.slug, titel: s.titel, kind: s.kind }; }) };
}));
