// Exporte und eigene SVG-Vorlage. Dateien landen in <ausgabe>/export/.
const path = require('path');
const ziel = path.join(process.env.SIS_TEST_OUT, 'export').split(path.sep).join('/');
const vorlage = path.join(__dirname, 'vorlage-test.svg').split(path.sep).join('/');
const klickText = (sel, text) => `(function(){var e=[...document.querySelectorAll(${JSON.stringify(sel)})].reverse().find(function(x){return x.textContent.indexOf(${JSON.stringify(text)})>=0}); if(!e) return 'FEHLT: ${text}'; e.click(); return 'ok';})()`;
const stub = `(function(){
  window.__dateien = [];
  var orig = M.k;
  M.k = function(name){
    var a = Array.prototype.slice.call(arguments);
    if (name === 'datei.speichern') { a[1] = Object.assign({}, a[1], { ziel: ${JSON.stringify(ziel)} + '/' + a[1].vorschlag }); window.__dateien.push(a[1].vorschlag); }
    if (name === 'pdf.erzeugen') { a[1] = Object.assign({}, a[1], { ziel: ${JSON.stringify(ziel)} + '/' + a[1].vorschlag }); window.__dateien.push(a[1].vorschlag); }
    if (name === 'datei.zeigen') return Promise.resolve();
    if (name === 'datei.waehlen') return orig('datei.lesen', ${JSON.stringify(vorlage)}).then(function(d){ return [d]; });
    return orig.apply(null, a);
  };
  return 'ok';
})()`;
module.exports = [
  ['e01-stub', stub, 300],
  ['e02-flyer', `M.zeige('flyer')`, 3000],
  ['e03-layer', klickText('.vorlage-kachel', 'Layer'), 2000],
  ['e04-png-dialog', klickText('.knopf', 'PNG'), 800],
  ['e05-png', klickText('dialog .knopf', 'Speichern'), 5000],
  ['e06-pdf', klickText('.knopf', 'PDF'), 5000],
  ['e07-pdf-ok', klickText('dialog .knopf', 'OK'), 500],
  ['e08-svg', klickText('.knopf', 'SVG'), 2500],
  ['e09-bogen', klickText('.knopf', 'Druckbogen'), 5000],
  ['e10-qr-dialog', klickText('.knopf', 'Nur QR-Code'), 1000],
  ['e11-qr', klickText('dialog .knopf', 'PNG'), 2500],
  ['e12-vorlage-scan', klickText('.knopf', 'SVG hochladen'), 2500],
  ['e13-vorlage-erkannt', `document.querySelector('dialog .erkannt') ? document.querySelector('dialog .erkannt').innerText.split(String.fromCharCode(10)).join(' | ') : 'kein Dialog'`, 300],
  ['e14-vorlage-speichern', klickText('dialog .knopf', 'Als Vorlage speichern'), 3500],
  ['e15-vorlage-png-dialog', klickText('.knopf', 'PNG'), 800],
  ['e16-vorlage-png', klickText('dialog .knopf', 'Speichern'), 5000],
  ['e17-dateien', `JSON.stringify(window.__dateien)`, 300],
];
