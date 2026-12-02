'use strict';
/* Privater Rückfrage-Faden der meldenden Person. Der geheime Teil steckt im
   Pfad (/e/<kürzel>/r/<geheimnis>) und geht nur an die eigene Schnittstelle. */

(function () {
  var $ = function (id) { return document.getElementById(id); };
  var teile = location.pathname.split('/');
  var token = teile[teile.length - 1];
  var api = '/api/r/' + encodeURIComponent(token);
  var wurzel = document.querySelector('.antwortseite');
  var lang = (wurzel && wurzel.getAttribute('data-lang')) || 'de';
  var T = {};
  try { T = JSON.parse((wurzel && wurzel.getAttribute('data-t')) || '{}'); } catch (e) { /* Standardtexte */ }
  function t(k, ersatz) { return T[k] || ersatz; }

  function zeit(iso) {
    try { return new Date(iso).toLocaleString(lang === 'en' ? 'en-GB' : 'de-DE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }); }
    catch (e) { return iso; }
  }

  function zeichne(d) {
    $('fadenStatus').textContent = t('r_kennung', 'Kennung') + ' ' + d.ref + ' · ' + t('r_status', 'Status') + ': ' + t('st_' + d.status_code, d.status);
    var box = $('nachrichten'); box.textContent = '';
    if (!d.messages.length) {
      var p = document.createElement('p'); p.className = 'hinweis-klein';
      p.textContent = t('r_leer', 'Noch keine Nachrichten. Wenn das Team eine Rückfrage hat, steht sie hier – schau später wieder rein.');
      box.appendChild(p);
    }
    d.messages.forEach(function (m) {
      var div = document.createElement('div'); div.className = 'nachricht ' + m.side;
      var wer = document.createElement('div'); wer.className = 'wer'; wer.textContent = (m.side === 'team' ? t('team', m.author) : t('du', m.author)) + ' · ' + zeit(m.created_at);
      var t = document.createElement('div'); t.className = 'text'; t.textContent = m.body;
      div.appendChild(wer); div.appendChild(t); box.appendChild(div);
    });
    $('antwortForm').hidden = false;
  }

  function fehler(t) { var f = $('fehler'); f.textContent = t || ''; f.hidden = !t; }

  function laden() {
    fetch(api, { cache: 'no-store', credentials: 'omit' })
      .then(function (r) { return r.json().then(function (d) { return { s: r.status, d: d }; }); })
      .then(function (res) {
        if (res.s !== 200) { $('fadenStatus').textContent = res.d.message || t('r_ungueltig', 'Link ungültig.'); return; }
        zeichne(res.d);
      })
      .catch(function () { $('fadenStatus').textContent = t('r_offline', 'Keine Verbindung. Bitte später noch einmal.'); });
  }

  $('antwortForm').addEventListener('submit', function (e) {
    e.preventDefault(); fehler('');
    var text = $('antwort').value.trim();
    if (!text) return;
    var b = $('senden'); b.disabled = true;
    fetch(api, { method: 'POST', credentials: 'omit', cache: 'no-store', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ message: text }) })
      .then(function (r) { return r.json().then(function (d) { return { s: r.status, d: d }; }); })
      .then(function (res) {
        if (res.s !== 200) throw new Error(res.d.message || 'Senden fehlgeschlagen.');
        $('antwort').value = ''; zeichne(res.d);
      })
      .catch(function (err) { fehler(err.message); })
      .then(function () { b.disabled = false; });
  });

  laden();
  setInterval(function () { if (!document.hidden) laden(); }, 30000);
})();
