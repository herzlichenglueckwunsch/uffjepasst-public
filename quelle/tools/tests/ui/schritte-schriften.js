// Eigene Schrift hinzufügen und im Design auswählen
const path = require('path');
const F = path.join(__dirname, '..', '..', '..', 'website', 'assets', 'fonts', 'inter-400.woff2').split(path.sep).join('/');
module.exports = [
  ['s01-hinzu', "M.k('schriften.hinzufuegen', { pfad: '" + F + "', name: 'Testschrift Hand', gewicht: 400, kategorie: 'hand' }).then(function(){ return M.k('app.info') }).then(function(i){ M.S.info = i; return M.zeige('design') }).then(function(){ return 'ok' })", 2500],
  ['s02-schrift', "(function(){ [...document.querySelectorAll('.segment button')].find(function(b){return b.textContent==='Schrift'}).click(); return 'ok' })()", 2500],
  ['s03-waehlen', "(function(){ var s=document.querySelector('.werkbank .links select'); s.value='eigen-testschrift-hand'; s.dispatchEvent(new Event('change')); return [...s.options].slice(0,4).map(function(o){return o.text}).join(' | ') })()", 3500],
  ['s04-unten', "(function(){ var l=document.querySelector('.werkbank .links'); l.scrollTop=l.scrollHeight; return 'ok' })()", 1000],
];
