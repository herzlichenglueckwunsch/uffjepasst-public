// uffjepasst-Stil: Vorlage einsetzen, neue Bausteine im Auswahldialog
const klickText = (sel, text) => `(function(){var e=[...document.querySelectorAll(${JSON.stringify(sel)})].find(function(x){return x.textContent.indexOf(${JSON.stringify(text)})>=0}); if(!e) return 'FEHLT: ${text}'; e.click(); return 'ok';})()`;
module.exports = [
  ['s01-seiten', `M.zeige('seiten').then(function(){ return 'ok' })`, 3000],
  ['s02-vorlage-uffjepasst', `(function(){ M.frage=function(){return Promise.resolve(true)}; ${klickText('button', 'uffjepasst-Stil').replace(/^\(function\(\)\{|\}\)\(\)$/g, '')} })()`, 4000],
  ['s03-bausteine', `(function(){ return [...document.querySelectorAll('.block-liste .block')].map(function(b){return b.textContent.slice(0,30)}).join(' | ') })()`, 500],
  ['s04-baustein-wahl', klickText('.knopf', 'Baustein hinzufügen'), 1500],
  ['s05-neue-typen', `(function(){ var t=[...document.querySelectorAll('dialog .kachel b')].map(function(b){return b.textContent}); var d=document.querySelector('dialog'); if(d){d.close();d.remove();} return t.join(', ') })()`, 800],
  ['s06-fehler', `(document.querySelector('.hinweis-box.gefahr')||{}).textContent||''`, 300],
];
