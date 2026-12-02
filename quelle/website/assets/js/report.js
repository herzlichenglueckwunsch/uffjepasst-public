'use strict';
/* Meldeseite eines Events.
   Kein Tracking, keine Cookies, kein Speichern im Browser. Fotos werden schon
   hier im Browser neu gezeichnet (dabei fallen Standort- und Kameradaten weg)
   und verkleinert – der Server macht das zur Sicherheit noch einmal. */

(function () {
  var $ = function (id) { return document.getElementById(id); };
  var wurzel = document.querySelector('.event');
  if (!wurzel) return;
  var slug = wurzel.getAttribute('data-slug');
  var lang = wurzel.getAttribute('data-lang') || 'de';
  var T = {};
  try { T = JSON.parse(wurzel.getAttribute('data-t') || '{}'); } catch (e) { /* Standardtexte */ }
  function t(k, ersatz) { return T[k] || ersatz; }
  var api = '/api/e/' + encodeURIComponent(slug);
  var form = $('form');

  function zeige(el, an) { if (el) el.hidden = !an; }
  function fehler(text, ziel) {
    var f = $('fehler');
    if (!f) { alert(text); return; }
    if (ziel && f.parentNode !== ziel) ziel.appendChild(f);
    f.textContent = text || '';
    zeige(f, !!text);
    if (text) f.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }

  function tokenHolen() {
    return fetch(api, { cache: 'no-store', credentials: 'omit' })
      .then(function (r) { return r.json(); })
      .then(function (d) { if (d.formToken && $('formToken')) $('formToken').value = d.formToken; })
      .catch(function () { /* Formular geht trotzdem, Server meldet dann "abgelaufen" */ });
  }

  /* ---------------- Fotos: im Browser neu zeichnen (EXIF weg) ---------------- */
  function fotoBereinigen(datei) {
    return new Promise(function (resolve) {
      if (!window.createImageBitmap) return resolve(datei);
      createImageBitmap(datei, { imageOrientation: 'from-image' }).then(function (bild) {
        var max = 1600;
        var f = Math.min(1, max / Math.max(bild.width, bild.height));
        var c = document.createElement('canvas');
        c.width = Math.round(bild.width * f); c.height = Math.round(bild.height * f);
        c.getContext('2d').drawImage(bild, 0, 0, c.width, c.height);
        c.toBlob(function (blob) { resolve(blob || datei); }, 'image/jpeg', 0.85);
      }).catch(function () { resolve(datei); });
    });
  }

  var fotos = $('photos');
  if (fotos) {
    fotos.addEventListener('change', function () {
      var liste = $('fotoliste'); liste.textContent = '';
      var max = parseInt(fotos.getAttribute('data-max') || '3', 10);
      Array.prototype.slice.call(fotos.files || [], 0, max).forEach(function (f) {
        var li = document.createElement('li');
        var a = document.createElement('span'); a.textContent = f.name.length > 32 ? f.name.slice(0, 29) + '…' : f.name;
        var b = document.createElement('span'); b.textContent = Math.round(f.size / 1024) + ' KB';
        li.appendChild(a); li.appendChild(b); liste.appendChild(li);
      });
      if ((fotos.files || []).length > max) fehler(t('js_max_fotos', 'Es werden höchstens {n} Bilder übernommen.').replace('{n}', max));
    });
  }

  /* ---------------- Absenden ---------------- */
  if (form) {
    tokenHolen();
    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      fehler('');
      var text = $('message').value.trim();
      if (text.length < 5) { fehler(t('js_kurz', 'Bitte schreib kurz, worum es geht.')); $('message').focus(); return; }
      var knopf = $('senden');
      var knopfText = knopf.textContent;
      knopf.disabled = true; knopf.textContent = t('js_sendet', 'Wird gesendet …');
      var fd = new FormData();
      ['formToken', 'website', 'email_confirm', 'message', 'location', 'location_free', 'when', 'person', 'lang'].forEach(function (n) {
        var el = form.elements[n]; if (el) fd.append(n, el.value);
      });
      var dateien = fotos ? Array.prototype.slice.call(fotos.files || [], 0, parseInt(fotos.getAttribute('data-max') || '3', 10)) : [];
      Promise.all(dateien.map(fotoBereinigen)).then(function (bereinigt) {
        bereinigt.forEach(function (b, i) { fd.append('photos[]', b, 'foto' + (i + 1) + '.jpg'); });
        return fetch(api + '/report', { method: 'POST', body: fd, credentials: 'omit', cache: 'no-store' });
      }).then(function (r) { return r.json().then(function (d) { return { s: r.status, d: d }; }); })
        .then(function (res) {
          if (res.s !== 200 || !res.d.ok) throw new Error(res.d.message || t('js_fehler', 'Senden fehlgeschlagen.'));
          $('kennung').textContent = res.d.ref;
          if (res.d.reply_url) {
            var a = $('rueckfrageLink'); a.href = res.d.reply_url; a.textContent = res.d.reply_url;
            zeige($('rueckfrage'), true);
          } else zeige($('rueckfrage'), false);
          zeige(form, false); zeige($('notfallBox'), false); zeige($('fertig'), true);
          window.scrollTo({ top: 0, behavior: 'smooth' });
          $('fertig').focus({ preventScroll: true });
        })
        .catch(function (e) { fehler(e.message || t('js_fehler', 'Senden fehlgeschlagen. Bitte noch einmal versuchen.')); })
        .then(function () { knopf.disabled = false; knopf.textContent = knopfText; });
    });
  }

  var kopieren = $('linkKopieren');
  if (kopieren) kopieren.addEventListener('click', function () {
    var url = $('rueckfrageLink').href;
    (navigator.clipboard ? navigator.clipboard.writeText(url) : Promise.reject()).then(function () {
      kopieren.textContent = t('js_kopiert', 'Kopiert ✓');
    }).catch(function () { window.prompt(t('js_kopieren_prompt', 'Link kopieren:'), url); });
  });
  var nochmal = $('nochmal');
  if (nochmal) nochmal.addEventListener('click', function () {
    if (form) { form.reset(); if ($('fotoliste')) $('fotoliste').textContent = ''; zeige(form, true); tokenHolen(); }
    zeige($('fertig'), false); zeige($('notfallBox'), !!$('notfallBox')); fehler('');
    zeige($('notrufStatus'), false); zeige($('nachreichen'), false); clearInterval(statusTimer);
    window.scrollTo({ top: 0 });
  });

  /* ---------------- Notfall ---------------- */
  var nfBtn = $('notfallBtn');
  if (nfBtn) {
    nfBtn.addEventListener('click', function () {
      zeige($('notfallFrage'), true); zeige(form, false);
      $('notfallFrage').scrollIntoView({ block: 'start', behavior: 'smooth' });
    });
    $('nfAbbruch').addEventListener('click', function () { zeige($('notfallFrage'), false); zeige(form, true); });
    $('nfSenden').addEventListener('click', function () {
      var b = $('nfSenden'); var bText = b.textContent;
      b.disabled = true; b.textContent = t('js_alarm_laeuft', 'Alarm läuft …');
      fetch(api + '/emergency', {
        method: 'POST', credentials: 'omit', cache: 'no-store', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: $('nfText').value, location: $('nfOrt') ? $('nfOrt').value : '', lang: lang })
      }).then(function (r) { return r.json().then(function (d) { return { s: r.status, d: d }; }); })
        .then(function (res) {
          if (res.s !== 200 || !res.d.ok) throw new Error(res.d.message || t('js_alarm_fehler', 'Alarm fehlgeschlagen.'));
          zeige($('notfallFrage'), false); zeige($('notfallBox'), false); zeige(form, false);
          $('kennung').textContent = res.d.ref;
          $('fertigTitel').textContent = res.d.reached > 0 ? t('js_alarm_raus', 'Alarm ist raus. Das Team ist informiert.') : t('js_alarm_gespeichert', 'Alarm gespeichert. Bitte sprich zusätzlich jemanden vom Team an.');
          zeige($('rueckfrage'), false); zeige($('fertig'), true);
          if (res.d.reply_url) notrufVerfolgen(res.d.reply_url);
          window.scrollTo({ top: 0, behavior: 'smooth' });
          $('fertig').focus({ preventScroll: true });
        })
        .catch(function (e) {
          b.disabled = false; b.textContent = bText;
          fehler(e.message + ' ' + t('js_team_suchen', 'Bitte such direkt jemanden vom Team.'), $('notfallFrage'));
        });
    });
  }

  /* Nach dem Notruf: anzeigen, sobald das Team ihn gesehen hat */
  var statusTimer = null;
  function notrufVerfolgen(url) {
    var token = url.split('/r/')[1].split('?')[0];
    var st = $('notrufStatus');
    st.textContent = t('js_warte', 'Warte auf Rückmeldung vom Team …'); st.className = 'notruf-status warte'; zeige(st, true);
    var link = $('nachreichenLink'); link.href = url; zeige($('nachreichen'), true);
    var pruefe = function () {
      fetch('/api/r/' + encodeURIComponent(token), { cache: 'no-store', credentials: 'omit' })
        .then(function (r) { return r.json(); })
        .then(function (d) {
          if (d && d.gesehen) { st.textContent = t('js_gesehen', 'Das Team hat deinen Alarm gesehen und kümmert sich.'); st.className = 'notruf-status ok'; clearInterval(statusTimer); }
        }).catch(function () { /* nächster Versuch */ });
    };
    clearInterval(statusTimer);
    statusTimer = setInterval(pruefe, 8000);
    setTimeout(pruefe, 3000);
  }
})();
