// Aplica el tema guardado antes de pintar (evita el parpadeo). Archivo externo: la CSP es script-src 'self'.
// La lógica completa (cambios en vivo, anuncio) vive en core/tema/tema.service.ts; la clave es la misma.
(function () {
  var raiz = document.documentElement;
  var pref = 'sistema';
  try {
    var v = localStorage.getItem('dentapp.tema');
    if (v === 'claro' || v === 'oscuro') pref = v;
  } catch (e) {
    /* almacenamiento bloqueado: se queda en «sistema» */
  }
  raiz.setAttribute('data-tema', pref);
  var oscuro = pref === 'oscuro' || (pref === 'sistema' && !!window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
  var meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', oscuro ? '#0d1b1f' : '#0b7480');
})();
