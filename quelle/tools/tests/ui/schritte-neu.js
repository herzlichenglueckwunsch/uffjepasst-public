// Neue Bereiche in 2.2
const klickText = (sel, text) => `(function(){var e=[...document.querySelectorAll(${JSON.stringify(sel)})].find(function(x){return x.textContent.indexOf(${JSON.stringify(text)})>=0}); if(!e) return 'FEHLT: ${text}'; e.click(); return 'ok';})()`;
module.exports = [
  ['n01-uebersicht', `M.zeige('uebersicht').then(function(){return document.getElementById('hinweise').innerText.replace(/\s+/g,' ')})`, 3000],
  ['n02-meldungen-notruf', `M.zeige('meldungen').then(function(){ var e=[...document.querySelectorAll('.listeneintrag')].find(function(x){return x.textContent.indexOf('NOTRUF')>=0}); e.click(); return 'ok' })`, 3000],
  ['n03-uebernehmen', klickText('.knopf', 'Ich kümmere mich'), 2500],
  ['n04-event-englisch', `M.zeige('events').then(function(){ document.querySelector('.werkbank .links .listeneintrag').click(); return 'ok' })`, 2500],
  ['n05-englisch-auf', `(function(){ var d=[...document.querySelectorAll('details')].find(function(x){return x.textContent.indexOf('Englische Fassung')>=0}); d.open=true; d.scrollIntoView(); return 'ok' })()`, 1200],
  ['n06-design-layout', `M.zeige('design').then(function(){ [...document.querySelectorAll('.segment button')].find(function(b){return b.textContent==='Layout'}).click(); return 'ok' })`, 3000],
  ['n07-layout-muster', `(function(){ [...document.querySelectorAll('.segment button')].find(function(b){return b.textContent==='Muster'}).click(); [...document.querySelectorAll('.segment button')].find(function(b){return b.textContent==='Absperrband'}).click(); return 'ok' })()`, 3500],
  ['n08-stil-uffjepasst', `(function(){ [...document.querySelectorAll('.segment button')].find(function(b){return b.textContent==='Stil'}).click(); M.frage=function(){return Promise.resolve(true)}; setTimeout(function(){ [...document.querySelectorAll('.preset')].find(function(x){return x.textContent.indexOf('uffjepasst')>=0}).click(); }, 300); return 'ok' })()`, 4500],
  ['n09-team-alarm', `M.zeige('team').then(function(){ [...document.querySelectorAll('.segment button')].find(function(b){return b.textContent==='Alarm & Push'}).click(); return 'ok' })`, 2000],
  ['n10-smtp', `(function(){ var d=[...document.querySelectorAll('details')].find(function(x){return x.textContent.indexOf('SMTP')>=0}); d.open=true; d.scrollIntoView(); return 'ok' })()`, 1200],
  ['n11-flyer-pdf-dialog', `M.zeige('flyer').then(function(){ return new Promise(function(r){ setTimeout(function(){ [...document.querySelectorAll('.knopf')].find(function(b){return b.textContent.trim()==='PDF'}).click(); r('ok') }, 2000) }) })`, 2000],
  ['n12-fehler', `(document.querySelector('.hinweis-box.gefahr')||{}).textContent||''`, 300],
];
