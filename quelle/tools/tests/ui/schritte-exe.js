// Kurztest der gebauten .exe: Oberfläche lädt, Kern + FTP aus dem asar funktionieren.
module.exports = [
  ['x01-start', `document.title + ' | ' + document.querySelectorAll('#nav button').length + ' Bereiche'`, 2500],
  ['x02-ftp', `M.k('site.ftpTesten', M.S.projekt.id).then(function(r){return 'FTP ok, installiert=' + r.installiert})`, 3000],
  ['x03-pruefen', `M.k('site.pruefen', M.S.projekt.id).then(function(r){return 'Prüfung ' + (r.ok?'ok':'NICHT ok')})`, 4000],
  ['x04-meldungen', `M.zeige('meldungen').then(function(){return document.querySelectorAll('.listeneintrag').length + ' Meldungen'})`, 2500],
  ['x05-pdf', `M.zeige('flyer').then(function(){return 'ok'})`, 3000],
];
