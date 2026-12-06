/* "Sell on …" page: the form to open a store (a signed-in customer applies; staff approve). */
(function () {
  'use strict';
  var A = window.Akku, $ = A.$;

  function boot() {
    var box = $('[data-sell]');
    if (!box) return;
    var status = $('[data-sell-status]', box), form = $('[data-sell-form]', box);
    var say = function (html) { status.hidden = false; status.innerHTML = html; };
    if (!A.site.backend) { say('To open a store, <a href="' + A.root + 'contact-us.html">contact us</a>.'); return; }
    A.api('GET', 'market').then(function (m) {
      if (m.seller) {
        say(m.seller.status === 'active' ? 'Your store <strong>' + A.esc(m.seller.name) + '</strong> is open. <a href="' + A.root + 'seller.html">Go to My store</a>.'
          : m.seller.status === 'pending' ? 'Your application for <strong>' + A.esc(m.seller.name) + '</strong> is with us. We will message you when it is approved. <a href="' + A.root + 'seller.html">See My store</a>.'
          : 'Your store <strong>' + A.esc(m.seller.name) + '</strong> is not active. <a href="' + A.root + 'contact-us.html">Contact us</a>.');
        return;
      }
      if (!m.open) { say('We are not taking new stores right now.'); return; }
      A.session().then(function (me) {
        if (!me) { say('<a class="btn btn-primary" href="' + A.root + 'login.html?next=' + encodeURIComponent('sell.html#apply') + '">Sign in to apply</a> <a class="btn btn-secondary" href="' + A.root + 'register.html?next=' + encodeURIComponent('sell.html#apply') + '">Create an account</a>'); return; }
        status.hidden = true; form.hidden = false;
        if (me.phone && !form.elements.phone.value) form.elements.phone.value = me.phone;
        if (me.name && !form.elements.contact.value) form.elements.contact.value = me.name;
      });
    }, function (err) { say(A.esc(err.message)); });

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      [].forEach.call(form.querySelectorAll('.is-invalid'), function (el) { el.classList.remove('is-invalid'); });
      [].forEach.call(form.querySelectorAll('.error-message'), function (el) { el.style.display = 'none'; });
      var d = {}; ['name', 'contact', 'phone', 'city', 'address', 'pan', 'regNo', 'about'].forEach(function (k) { d[k] = form.elements[k].value.trim(); });
      d.agree = form.elements.agree.checked;
      var btn = form.querySelector('button[type="submit"]'); btn.disabled = true;
      A.api('POST', 'market/apply', d).then(function (r) {
        form.hidden = true;
        say('<strong>Application sent.</strong> We will check the details of ' + A.esc(r.seller.name) + ' and message you when the store is approved. <a href="' + A.root + 'seller.html">See My store</a>.');
        status.setAttribute('data-sell-done', '');
      }, function (err) { btn.disabled = false; A.formErrors(form, err); });
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
