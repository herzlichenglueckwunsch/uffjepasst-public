'use strict';
/* Öffentliche Seiten: nur Kleinigkeiten, alles funktioniert auch ohne JavaScript. */
(function () {
  var hier = location.pathname.replace(/\/+$/, '') || '/';
  document.querySelectorAll('.site-nav a, .footer-nav a').forEach(function (a) {
    var ziel = (a.getAttribute('href') || '').replace(/\/+$/, '') || '/';
    if (ziel === hier) a.setAttribute('aria-current', 'page');
  });
  // Event-Code: Großbuchstaben und Leerzeichen gleich beim Tippen glätten
  document.querySelectorAll('.code-form input[name="code"]').forEach(function (inp) {
    inp.addEventListener('input', function () {
      var v = inp.value.toLowerCase().replace(/\s+/g, '-');
      if (v !== inp.value) inp.value = v;
    });
  });
})();
