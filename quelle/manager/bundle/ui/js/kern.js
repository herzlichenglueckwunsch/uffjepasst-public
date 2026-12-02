/* Gemeinsame Helfer der Oberfläche: Elemente bauen, Dialoge, Meldungen,
   Formularfelder, Zugriff auf den Kern. Alles hängt an window.M. */
(function () {
  'use strict';
  var M = window.M = { views: {}, S: { info: null, projekt: null, tab: 'uebersicht', status: null } };

  /* ------------------------------------------------ Elemente */
  function h(tag, attrs) {
    var el = document.createElement(tag);
    var kinder = Array.prototype.slice.call(arguments, 2);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (v == null || v === false) return;
      if (k === 'class') el.className = v;
      else if (k === 'style' && typeof v === 'object') Object.keys(v).forEach(function (sk) { if (sk.slice(0, 2) === '--') el.style.setProperty(sk, v[sk]); else el.style[sk] = v[sk]; });
      else if (k === 'html') el.innerHTML = v;
      else if (k.slice(0, 2) === 'on' && typeof v === 'function') el.addEventListener(k.slice(2), v);
      else if (k === 'dataset') Object.assign(el.dataset, v);
      else if (k === 'value' && (tag === 'input' || tag === 'textarea' || tag === 'select')) el.value = v;
      else if (v === true) el.setAttribute(k, '');
      else el.setAttribute(k, v);
    });
    anhaengen(el, kinder);
    return el;
  }
  function anhaengen(el, kinder) {
    kinder.forEach(function (c) {
      if (c == null || c === false) return;
      if (Array.isArray(c)) anhaengen(el, c);
      else el.appendChild(typeof c === 'object' ? c : document.createTextNode(String(c)));
    });
  }
  function leeren(el) { while (el.firstChild) el.removeChild(el.firstChild); return el; }
  M.h = h; M.leeren = leeren;
  M.$ = function (s, r) { return (r || document).querySelector(s); };

  var ICONS = {
    start: 'M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',
    event: 'M4 6h16v14H4zM4 10h16M9 3v5M15 3v5',
    meldung: 'M4 5h16v11H8l-4 4zM8 9h8M8 12h5',
    flyer: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM14 14h2v2h-2zM18 14h2M14 18h2M18 18h2v2',
    seiten: 'M6 3h9l4 4v14H6zM14 3v5h5M9 12h7M9 16h7',
    design: 'M12 3a9 9 0 1 0 0 18c1.2 0 2-.8 2-1.8 0-1.3-1-1.7-1-2.7 0-1 .8-1.5 2-1.5h2a4 4 0 0 0 4-4C21 6.5 17 3 12 3zM7.5 11.5h.01M9.5 7.5h.01M14.5 7.5h.01',
    statistik: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
    einnahmen: 'M12 3v18M17 7.5C17 5.6 14.8 4.5 12 4.5S7 5.6 7 7.6c0 4.6 10 2.4 10 7.2 0 2-2.2 3.2-5 3.2s-5.2-1.2-5.2-3.2',
    team: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21c0-3.9 3.1-7 7-7s7 3.1 7 7M17 11a3 3 0 1 0 0-6M22 21c0-3-1.8-5.5-4.5-6.5',
    system: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z',
    plus: 'M12 5v14M5 12h14', hoch: 'M12 19V5M6 11l6-6 6 6', runter: 'M12 5v14M6 13l6 6 6-6', weg: 'M5 7h14M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',
    kopie: 'M8 8h12v12H8zM4 16V4h12', extern: 'M14 4h6v6M20 4l-9 9M18 14v6H4V6h6', neu: 'M4 12a8 8 0 0 1 14-5.3M20 12a8 8 0 0 1-14 5.3M18 3v4h-4M6 21v-4h4',
    auge: 'M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z', hand: 'M7 18h10M7 22h10M5 4h14v10H5z',
    download: 'M12 4v12M6 11l6 6 6-6M4 20h16', upload: 'M12 20V8M6 13l6-6 6 6M4 4h16', drucken: 'M6 9V3h12v6M6 18H4v-7h16v7h-2M8 14h8v7H8z',
    pfeil: 'M6 9l6 6 6-6', check: 'M5 12l5 5L20 7', x: 'M6 6l12 12M18 6L6 18', glocke: 'M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10 21h4',
    mobil: 'M7 2h10v20H7zM11 18h2', desktop: 'M3 4h18v12H3zM8 20h8M12 16v4', schluessel: 'M15 7a4 4 0 1 1-3.8 5.2L4 19.5V22h3v-2h2v-2h2l1.3-1.3A4 4 0 0 1 15 7z',
  };
  function icon(name) {
    var s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('fill', 'none'); s.setAttribute('stroke', 'currentColor');
    s.setAttribute('stroke-width', '1.8'); s.setAttribute('stroke-linecap', 'round'); s.setAttribute('stroke-linejoin', 'round');
    var p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', ICONS[name] || ''); s.appendChild(p);
    return s;
  }
  M.icon = icon;
  M.knopf = function (text, onclick, art, ico) {
    var b = h('button', { type: 'button', class: 'knopf' + (art ? ' ' + art : ''), onclick: onclick });
    if (ico) b.appendChild(icon(ico));
    if (text) b.appendChild(document.createTextNode(text));
    if (!text && ico) b.classList.add('icon');
    return b;
  };
  /* Knopf mit Ladeanzeige während fn läuft */
  M.aktion = function (text, fn, art, ico) {
    var b = M.knopf(text, async function () {
      if (b.classList.contains('laedt')) return;
      b.classList.add('laedt');
      try { await fn(b); } catch (e) { M.fehler(e); } finally { b.classList.remove('laedt'); }
    }, art, ico);
    return b;
  };

  /* ------------------------------------------------ Meldungen & Dialoge */
  M.toast = function (text, art, dauer) {
    var t = h('div', { class: 'toast' + (art ? ' ' + art : '') }, text);
    document.getElementById('toasts').appendChild(t);
    setTimeout(function () { t.remove(); }, dauer || (art === 'fehler' ? 7000 : 3500));
  };
  M.fehler = function (e) { console.error(e); M.toast(String((e && e.message) || e), 'fehler'); };

  M.dialog = function (o) {
    // o = { titel, inhalt (Element|Array), knoepfe: [{text, art, wert}], breit }
    return new Promise(function (resolve) {
      var d = h('dialog', { class: o.breit ? 'breit' : '' });
      var fertig = function (w) { d.close(); d.remove(); resolve(w); };
      d.appendChild(h('div', { class: 'd-kopf' }, h('h2', null, o.titel)));
      d.appendChild(h('div', { class: 'd-inhalt' }, o.inhalt));
      var fuss = h('div', { class: 'd-fuss' });
      (o.knoepfe || [{ text: 'OK', art: 'primaer', wert: true }]).forEach(function (k) {
        fuss.appendChild(M.knopf(k.text, function () {
          if (k.pruefen && !k.pruefen()) return;
          fertig(typeof k.wert === 'function' ? k.wert() : k.wert);
        }, k.art));
      });
      d.appendChild(fuss);
      d.addEventListener('cancel', function (e) { e.preventDefault(); fertig(null); });
      document.body.appendChild(d);
      d.showModal();
      var erstes = d.querySelector('input, textarea, select');
      if (erstes) erstes.focus();
    });
  };
  M.frage = function (titel, text, okText, gefahr) {
    return M.dialog({ titel: titel, inhalt: typeof text === 'string' ? h('p', null, text) : text, knoepfe: [{ text: 'Abbrechen', art: 'leise', wert: false }, { text: okText || 'OK', art: gefahr ? 'gefahr' : 'primaer', wert: true }] });
  };
  /* Formular-Dialog: felder = [{key, label, art, wert, optionen, hilfe, pflicht}] -> Werte oder null */
  M.formDialog = function (titel, felder, okText, extra) {
    var werte = {};
    felder.forEach(function (f) { werte[f.key] = f.wert != null ? f.wert : (f.art === 'bool' ? false : ''); });
    var inhalt = h('div', null, extra || null, felder.map(function (f) { return M.feld(f, werte); }));
    return M.dialog({ titel: titel, inhalt: inhalt, knoepfe: [{ text: 'Abbrechen', art: 'leise', wert: null }, {
      text: okText || 'Speichern', art: 'primaer', wert: function () { return werte; },
      pruefen: function () {
        var fehlt = felder.filter(function (f) { return f.pflicht && !String(werte[f.key] || '').trim(); });
        if (fehlt.length) { M.toast('Bitte ausfüllen: ' + fehlt.map(function (f) { return f.label; }).join(', '), 'warn'); return false; }
        return true;
      } }] });
  };

  /* ------------------------------------------------ Formularfelder
     f = { key, label, art: text|textarea|markdown|number|select|bool|color|range|password|email|url|date|datetime|link|liste|bild|segment,
           optionen: [[wert, text]], hilfe, opt (optional-Hinweis), min, max, step, platzhalter }
     obj = Zielobjekt (wird direkt geändert), onchange = Rückruf */
  M.feld = function (f, obj, onchange) {
    var aendern = function (v) { obj[f.key] = v; if (onchange) onchange(f.key, v); };
    var wert = obj[f.key];
    var id = 'f' + Math.random().toString(36).slice(2, 9);
    var input;
    switch (f.art) {
      case 'bool':
        var cb = h('input', { type: 'checkbox', id: id, onchange: function () { aendern(cb.checked); } });
        cb.checked = !!wert;
        return h('label', { class: 'schalter', for: id }, cb, h('span', { class: 'text' }, f.label, f.hilfe ? h('small', null, f.hilfe) : null));
      case 'textarea': case 'markdown':
        input = h('textarea', { id: id, class: (f.gross ? 'gross' : '') + (f.code ? ' code' : ''), placeholder: f.platzhalter || '', oninput: function () { aendern(input.value); } });
        input.value = wert == null ? '' : wert;
        if (f.art === 'markdown' && !f.hilfe) f = Object.assign({}, f, { hilfe: '**fett**, *kursiv*, [Link](https://…), „- “ für Listen, „## “ für Zwischenüberschriften' });
        break;
      case 'select':
        input = h('select', { id: id, onchange: function () { aendern(input.value); } }, (f.optionen || []).map(function (o) {
          return h('option', { value: o[0] }, o[1]);
        }));
        input.value = wert == null ? (f.optionen && f.optionen[0] ? f.optionen[0][0] : '') : wert;
        break;
      case 'segment':
        input = h('div', { class: 'segment' }, (f.optionen || []).map(function (o) {
          var b = h('button', { type: 'button', class: String(wert) === String(o[0]) ? 'aktiv' : '', onclick: function () {
            Array.prototype.forEach.call(input.children, function (c) { c.classList.remove('aktiv'); });
            b.classList.add('aktiv'); aendern(o[0]);
          } }, o[1]);
          return b;
        }));
        break;
      case 'color':
        var txt = h('input', { type: 'text', value: wert || '', maxlength: 7, oninput: function () { if (/^#[0-9a-f]{6}$/i.test(txt.value)) { col.value = txt.value; aendern(txt.value.toLowerCase()); } } });
        var col = h('input', { type: 'color', id: id, value: /^#[0-9a-f]{6}$/i.test(wert || '') ? wert : '#000000', oninput: function () { txt.value = col.value; aendern(col.value); } });
        input = h('div', { class: 'farbe-feld' }, col, txt);
        break;
      case 'range':
        var anz = h('span', { class: 'mono hinweis' }, String(wert));
        input = h('div', { class: 'zeile', style: { flexWrap: 'nowrap' } }, h('input', { type: 'range', id: id, min: f.min, max: f.max, step: f.step || 1, value: wert, oninput: function (e) { anz.textContent = e.target.value + (f.einheit || ''); aendern(Number(e.target.value)); } }), anz);
        anz.textContent = wert + (f.einheit || '');
        break;
      case 'liste':
        return M.listenFeld(f, obj, onchange);
      case 'bild':
        return M.bildFeld(f, obj, onchange);
      default:
        var typ = { number: 'number', password: 'password', email: 'email', url: 'url', date: 'date', datetime: 'datetime-local', link: 'text', tel: 'tel' }[f.art] || 'text';
        input = h('input', { type: typ, id: id, placeholder: f.platzhalter || (f.art === 'link' ? '/info, https://… oder mailto:…' : ''), min: f.min, max: f.max, step: f.step, autocomplete: f.art === 'password' ? 'new-password' : 'off',
          oninput: function () { aendern(f.art === 'number' ? (input.value === '' ? '' : Number(input.value)) : input.value); } });
        input.value = wert == null ? '' : wert;
    }
    return h('div', { class: 'feld' }, h('label', { for: id }, f.label, f.opt ? h('span', { class: 'opt' }, f.opt) : null), input, f.hilfe ? h('div', { class: 'hilfe' }, f.hilfe) : null);
  };
  /* Wiederholbare Einträge (Karten, Fragen, Knöpfe …) */
  M.listenFeld = function (f, obj, onchange) {
    if (!Array.isArray(obj[f.key])) obj[f.key] = [];
    var liste = obj[f.key];
    var box = h('div', { class: 'unterliste' });
    var melde = function () { if (onchange) onchange(f.key, liste); };
    function zeichnen() {
      leeren(box);
      liste.forEach(function (eintrag, i) {
        var e = h('div', { class: 'eintrag' },
          h('div', { class: 'weg zeile' },
            i > 0 ? M.knopf('', function () { liste.splice(i - 1, 0, liste.splice(i, 1)[0]); melde(); zeichnen(); }, 'leise klein', 'hoch') : null,
            M.knopf('', function () { liste.splice(i, 1); melde(); zeichnen(); }, 'leise klein', 'x')),
          f.felder.map(function (sf) { return M.feld(sf, eintrag, function () { melde(); }); }));
        box.appendChild(e);
      });
      box.appendChild(M.knopf((f.neuText || 'Eintrag hinzufügen'), function () { liste.push({}); melde(); zeichnen(); }, 'klein', 'plus'));
    }
    zeichnen();
    return h('div', { class: 'feld' }, h('div', { class: 'label' }, f.label), box);
  };
  /* Bild wählen: lädt auf die Website hoch (Medien) */
  M.bildFeld = function (f, obj, onchange) {
    var vorschau = h('img', { alt: '' });
    var url = function () { var b = obj[f.key]; return b && (b.url || (typeof b === 'string' ? b : '')); };
    var zeigen = function () {
      var u = url();
      vorschau.src = u ? (u.indexOf('/') === 0 ? M.basis() + u : u) : '';
      vorschau.style.visibility = u ? 'visible' : 'hidden';
      weg.style.display = u ? '' : 'none';
    };
    var weg = M.knopf('', function () { obj[f.key] = null; zeigen(); if (onchange) onchange(f.key, null); }, 'leise klein', 'x');
    var wahl = M.aktion('Bild wählen …', async function () {
      var b = await M.bildHochladen({ kind: f.kind || 'bild', maxPx: f.maxPx || 2000 });
      if (!b) return;
      obj[f.key] = { url: b.url, w: b.w, h: b.h };
      zeigen(); if (onchange) onchange(f.key, obj[f.key]);
    }, 'klein', 'upload');
    var box = h('div', { class: 'bild-wahl' }, vorschau, wahl, weg);
    zeigen();
    return h('div', { class: 'feld' }, h('div', { class: 'label' }, f.label), box, f.hilfe ? h('div', { class: 'hilfe' }, f.hilfe) : null);
  };

  /* ------------------------------------------------ Bilder */
  M.bildLaden = function (src) {
    return new Promise(function (res, rej) { var i = new Image(); i.onload = function () { res(i); }; i.onerror = function () { rej(new Error('Bild nicht lesbar')); }; i.src = src; });
  };
  /* Rastert ein Bild auf max. Kantenlänge (PNG/JPG/WebP); SVG bleibt SVG */
  M.verkleinern = async function (info, maxPx, typ) {
    if (info.mime === 'image/svg+xml' || info.mime === 'image/gif') return { dataUrl: info.dataUrl, mime: info.mime };
    var img = await M.bildLaden(info.dataUrl);
    var f = Math.min(1, maxPx / Math.max(img.naturalWidth, img.naturalHeight));
    if (f === 1 && info.groesse < 600 * 1024) return { dataUrl: info.dataUrl, mime: info.mime, w: img.naturalWidth, h: img.naturalHeight };
    var c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * f); c.height = Math.round(img.naturalHeight * f);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    var mime = typ || (info.mime === 'image/png' ? 'image/png' : 'image/webp');
    return { dataUrl: c.toDataURL(mime, 0.86), mime: mime, w: c.width, h: c.height };
  };
  M.bildHochladen = async function (o) {
    o = o || {};
    var dateien = await M.k('datei.waehlen', { titel: o.titel || 'Bild wählen', filter: [{ name: 'Bilder', extensions: ['png', 'jpg', 'jpeg', 'webp', 'svg', 'gif'] }] });
    if (!dateien.length) return null;
    var d = dateien[0];
    if (!d.dataUrl) throw new Error('Datei zu groß (max. 20 MB).');
    var klein = await M.verkleinern(d, o.maxPx || 2000);
    var r = await M.k('medien.hochladen', M.S.projekt.id, { dataUrl: klein.dataUrl, name: d.name, kind: o.kind || 'bild' });
    M.toast('Bild hochgeladen');
    return { url: r.url, w: klein.w, h: klein.h, name: d.name };
  };

  /* ------------------------------------------------ Kern & Website */
  M.k = function () { return window.k.call.apply(null, arguments); };
  M.api = function (method, pfad, body) { return M.k('api', M.S.projekt.id, method, pfad, body); };
  M.basis = function () { var p = M.S.projekt; return p ? (p.baseUrl || ('https://' + p.domain)).replace(/\/+$/, '') : ''; };
  M.online = function () { return !!(M.S.projekt && M.S.projekt.hatSchluessel); };

  /* Entwurf ändern: sofort lokal, verzögert gespeichert */
  var speicherTimer = {};
  M.entwurf = function (teil, wert, sofort) {
    M.S.projekt.entwurf[teil] = wert;
    clearTimeout(speicherTimer[teil]);
    var los = function () {
      M.k('entwurf.speichern', M.S.projekt.id, teil, wert).then(function (r) { M.S.projekt.offen = r.offen; M.zeigeOffen(); }).catch(M.fehler);
    };
    if (sofort) los(); else speicherTimer[teil] = setTimeout(los, 400);
  };

  /* ------------------------------------------------ Formate */
  M.datum = function (iso, mitZeit) {
    if (!iso) return '–';
    var d = new Date(iso);
    if (isNaN(d)) return iso;
    return d.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' }) + (mitZeit === false ? '' : ' ' + d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }));
  };
  M.vorZeit = function (iso) {
    var s = (Date.now() - new Date(iso).getTime()) / 1000;
    if (isNaN(s)) return '';
    if (s < 60) return 'gerade eben';
    if (s < 3600) return 'vor ' + Math.floor(s / 60) + ' Min.';
    if (s < 86400) return 'vor ' + Math.floor(s / 3600) + ' Std.';
    if (s < 86400 * 7) return 'vor ' + Math.floor(s / 86400) + ' Tagen';
    return M.datum(iso, false);
  };
  M.zahl = function (n) { return (Number(n) || 0).toLocaleString('de-DE'); };
  M.passwort = function (n) {
    var z = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789', a = new Uint32Array(n || 14), s = '';
    crypto.getRandomValues(a);
    for (var i = 0; i < a.length; i++) s += z[a[i] % z.length];
    return s.replace(/(.{4})(?=.)/g, '$1-');
  };
  M.kopieren = function (text) { navigator.clipboard.writeText(text).then(function () { M.toast('Kopiert'); }); };
  M.STATUS = { new: 'neu', in_progress: 'in Arbeit', escalated: 'eskaliert', done: 'erledigt' };
  M.EVSTATUS = { active: 'läuft', paused: 'pausiert', archived: 'archiviert' };

  /* Schriften der Website für Vorschau und Flyer laden */
  var geladen = {};
  M.schriftLaden = function (id) {
    var kat = M.S.info.katalog.schriften;
    var f = kat.find(function (x) { return x.id === id; });
    if (!f || geladen[id]) return Promise.resolve();
    geladen[id] = 1;
    var css = SisTheme.fontFaces(M.S.info.katalog, [id], M.S.info.fontBase);
    document.head.appendChild(h('style', null, css));
    return Promise.all((f.weights || [400]).map(function (w) { return document.fonts.load(w + ' 20px "' + f.name + '"'); })).catch(function () {});
  };
  M.familie = function (id) { return SisTheme.fontFamily(M.S.info.katalog, id); };
  var messCanvas = document.createElement('canvas').getContext('2d');
  M.mess = function (text, familie, gewicht, groesse) {
    messCanvas.font = (gewicht || 400) + ' ' + (groesse * 10) + 'px ' + familie;
    return messCanvas.measureText(text).width / 10;
  };
})();
