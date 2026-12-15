/* Picks the light or dark theme before the page is drawn (so it never flashes). Dark unless the visitor chose light. */
(function () {
  var t = 'dark';
  try { if (localStorage.getItem('akku-theme') === 'light') t = 'light'; } catch (e) { /* storage blocked: dark */ }
  document.documentElement.setAttribute('data-theme', t);
})();
