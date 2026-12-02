<?php
declare(strict_types=1);
/*
 * Sprache der Meldeseiten (Deutsch / Englisch). Ohne Cookie: Wahl über ?lang=
 * oder die Browsersprache. Alles, was nicht Deutsch ist, bekommt Englisch –
 * internationales Publikum versteht das am ehesten.
 */

function i18n_lang(): string
{
    $q = (string) ($_GET['lang'] ?? '');
    if ($q === 'de' || $q === 'en') return $q;
    // Erste bevorzugte Sprache zählt; "*" oder nichts = Deutsch
    $erste = strtolower(trim(explode(';', explode(',', (string) ($_SERVER['HTTP_ACCEPT_LANGUAGE'] ?? ''))[0])[0]));
    if ($erste === '' || $erste === '*' || str_starts_with($erste, 'de')) return 'de';
    return 'en';
}

function i18n_texte(string $lang): array
{
    $de = [
        'notfall_frage' => 'Alarm auslösen?', 'notfall_info' => 'Das Team wird sofort per SMS und Push benachrichtigt.',
        'notfall_was' => 'Kurz: was ist los?', 'notfall_was_ph' => 'z. B. Typ mit rotem Shirt bedrängt jemanden am Ausgang',
        'notfall_wo' => 'Wo bist du?', 'abbrechen' => 'Abbrechen', 'notfall_senden' => 'Jetzt Alarm auslösen',
        'freiwillig' => 'freiwillig', 'keine_angabe' => '– keine Angabe –',
        'pausiert' => 'Hier werden gerade keine Meldungen angenommen.', 'pausiert_mehr' => 'Wenn du Hilfe brauchst, sprich bitte direkt jemanden vom Team oder vom Personal an.',
        'was' => 'Was ist passiert?', 'was_ph' => 'Schreib so viel oder so wenig, wie du magst.',
        'wo' => 'Wo war das?', 'ort_genauer' => 'Ort genauer', 'ort_genauer_ph' => 'z. B. hinterer Gang',
        'wann' => 'Wann ungefähr?', 'wann_ph' => 'z. B. gerade eben, gegen 1 Uhr',
        'person' => 'Beschreibung der Person', 'person_ph' => 'Kleidung, Größe, Auffälligkeiten – nur wenn du magst.',
        'foto' => 'Foto anhängen', 'foto_bis' => 'bis zu', 'foto_info' => 'Standortdaten und andere versteckte Infos werden vor dem Hochladen entfernt.',
        'absenden' => 'Meldung absenden', 'datenschutz_kurz' => 'Keine Cookies, kein Tracking, keine IP-Adressen.',
        'kennung' => 'Deine Kennung:', 'link_titel' => 'Dein privater Rückfrage-Link',
        'link_text' => 'nur damit kommst du wieder an deine Meldung und kannst Antworten vom Team lesen. Speicher ihn dir (Lesezeichen oder Foto vom Bildschirm). Wir können ihn dir nicht noch einmal geben.',
        'link_kopieren' => 'Link kopieren', 'nochmal' => 'Noch etwas melden', 'datenschutz' => 'Datenschutz', 'impressum' => 'Impressum',
        'sprache_andere' => 'English', 'sprache_andere_code' => 'en',
        // für report.js / reply.js
        'js_kurz' => 'Bitte schreib kurz, worum es geht.', 'js_sendet' => 'Wird gesendet …', 'js_fehler' => 'Senden fehlgeschlagen. Bitte noch einmal versuchen.',
        'js_max_fotos' => 'Es werden höchstens {n} Bilder übernommen.', 'js_kopiert' => 'Kopiert ✓', 'js_kopieren_prompt' => 'Link kopieren:',
        'js_alarm_laeuft' => 'Alarm läuft …', 'js_alarm_raus' => 'Alarm ist raus. Das Team ist informiert.',
        'js_alarm_gespeichert' => 'Alarm gespeichert. Bitte sprich zusätzlich jemanden vom Team an.', 'js_alarm_fehler' => 'Alarm fehlgeschlagen.',
        'js_team_suchen' => 'Bitte such direkt jemanden vom Team.',
        'js_warte' => 'Warte auf Rückmeldung vom Team …', 'js_gesehen' => 'Das Team hat deinen Alarm gesehen und kümmert sich.',
        'js_nachreichen' => 'Standort oder mehr Infos nachreichen',
        'r_titel' => 'Deine Meldung', 'r_laedt' => 'Wird geladen …', 'r_nachricht' => 'Nachricht ans Team', 'r_ph' => 'Ergänzung, Antwort auf eine Rückfrage …',
        'r_senden' => 'Senden', 'r_privat' => 'Diese Seite ist nur über deinen privaten Link erreichbar. Wer den Link hat, kann mitlesen – teile ihn nicht.',
        'r_kennung' => 'Kennung', 'r_status' => 'Status', 'r_leer' => 'Noch keine Nachrichten. Wenn das Team eine Rückfrage hat, steht sie hier – schau später wieder rein.',
        'r_ungueltig' => 'Link ungültig.', 'r_offline' => 'Keine Verbindung. Bitte später noch einmal.',
        'st_new' => 'eingegangen', 'st_in_progress' => 'in Bearbeitung', 'st_escalated' => 'in Bearbeitung', 'st_done' => 'erledigt',
        'du' => 'du', 'team' => 'Awareness-Team', 'r_gesehen' => 'gesehen vom Team',
    ];
    if ($lang !== 'en') return $de;
    return [
        'notfall_frage' => 'Raise the alarm?', 'notfall_info' => 'The team is notified immediately by text message and push.',
        'notfall_was' => 'Briefly: what is going on?', 'notfall_was_ph' => 'e.g. guy in a red shirt is harassing someone at the exit',
        'notfall_wo' => 'Where are you?', 'abbrechen' => 'Cancel', 'notfall_senden' => 'Raise the alarm now',
        'freiwillig' => 'optional', 'keine_angabe' => '– not specified –',
        'pausiert' => 'Reports are not being accepted right now.', 'pausiert_mehr' => 'If you need help, please talk directly to someone from the team or the staff.',
        'was' => 'What happened?', 'was_ph' => 'Write as much or as little as you like.',
        'wo' => 'Where was it?', 'ort_genauer' => 'More precise location', 'ort_genauer_ph' => 'e.g. back corridor',
        'wann' => 'Roughly when?', 'wann_ph' => 'e.g. just now, around 1 am',
        'person' => 'Description of the person', 'person_ph' => 'Clothing, height, anything noticeable – only if you want.',
        'foto' => 'Attach a photo', 'foto_bis' => 'up to', 'foto_info' => 'Location data and other hidden information is removed before upload.',
        'absenden' => 'Send report', 'datenschutz_kurz' => 'No cookies, no tracking, no IP addresses.',
        'kennung' => 'Your reference:', 'link_titel' => 'Your private follow-up link',
        'link_text' => 'it is the only way back to your report and to the team’s replies. Save it (bookmark or screenshot). We cannot give it to you again.',
        'link_kopieren' => 'Copy link', 'nochmal' => 'Report something else', 'datenschutz' => 'Privacy', 'impressum' => 'Legal notice',
        'sprache_andere' => 'Deutsch', 'sprache_andere_code' => 'de',
        'js_kurz' => 'Please briefly describe what happened.', 'js_sendet' => 'Sending …', 'js_fehler' => 'Sending failed. Please try again.',
        'js_max_fotos' => 'At most {n} pictures will be attached.', 'js_kopiert' => 'Copied ✓', 'js_kopieren_prompt' => 'Copy link:',
        'js_alarm_laeuft' => 'Raising alarm …', 'js_alarm_raus' => 'The alarm is out. The team has been notified.',
        'js_alarm_gespeichert' => 'Alarm saved. Please also talk to someone from the team.', 'js_alarm_fehler' => 'Alarm failed.',
        'js_team_suchen' => 'Please find someone from the team directly.',
        'js_warte' => 'Waiting for the team to respond …', 'js_gesehen' => 'The team has seen your alarm and is on it.',
        'js_nachreichen' => 'Add your location or more details',
        'r_titel' => 'Your report', 'r_laedt' => 'Loading …', 'r_nachricht' => 'Message to the team', 'r_ph' => 'Additional details, answer to a question …',
        'r_senden' => 'Send', 'r_privat' => 'This page is only reachable via your private link. Anyone with the link can read along – do not share it.',
        'r_kennung' => 'Reference', 'r_status' => 'Status', 'r_leer' => 'No messages yet. If the team has a question, it will appear here – check back later.',
        'r_ungueltig' => 'Invalid link.', 'r_offline' => 'No connection. Please try again later.',
        'st_new' => 'received', 'st_in_progress' => 'being handled', 'st_escalated' => 'being handled', 'st_done' => 'done',
        'du' => 'you', 'team' => 'Awareness team', 'r_gesehen' => 'seen by the team',
    ];
}

/** Standardtexte eines Events auf Englisch (wenn keine eigenen hinterlegt sind). */
function i18n_event_en(): array
{
    return [
        'intro' => 'Did something happen to you here, or did you witness something? Let us know – anonymously. We cannot see who you are.',
        'emergency_label' => 'I need help NOW',
        'emergency_hint' => 'Immediately alerts the awareness team. Please only use it in acute situations.',
        'thanks' => 'Thank you. Your report has been received.',
    ];
}
