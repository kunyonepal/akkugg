/* Picks the light or dark theme before the page is drawn (so it never flashes). White unless the visitor chose dark. */
(function () {
  var t = 'light';
  try { if (localStorage.getItem('akku-theme') === 'dark') t = 'dark'; } catch (e) { /* storage blocked: white */ }
  document.documentElement.setAttribute('data-theme', t);
  /* the browser's own bar on phones follows the theme */
  var m = document.querySelector('meta[name="theme-color"]');
  if (m && t === 'light') m.setAttribute('content', '#ffffff');
})();
