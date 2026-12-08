/* Exchange (trade-in) request form: the old device, described by its owner. Saved as a request staff answer by phone. */
(function () {
  'use strict';
  var A = window.Akku, $ = A.$;
  function boot() {
    var form = $('[data-exchange-form]');
    if (!form) return;
    var msg = $('[data-form-msg]', form), want = A.product(new URLSearchParams(location.search).get('for') || '');
    if (want && !want.ask) { var w = $('[data-exchange-want]', form); w.hidden = false; w.innerHTML = '<i class="fas fa-bag-shopping"></i> Towards: <a href="' + A.productUrl(want) + '">' + A.esc(want.name) + '</a>'; }
    A.session && A.session().then(function (me) { if (!me) return; if (me.name && !form.elements.name.value) form.elements.name.value = me.name; if (me.phone && !form.elements.phone.value) form.elements.phone.value = me.phone; }, function () {});
    var say = function (text, ok) { msg.textContent = text; msg.className = 'akku-form-msg' + (ok ? ' is-ok' : ' is-error'); };
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      [].forEach.call(form.querySelectorAll('.is-invalid'), function (el) { el.classList.remove('is-invalid'); });
      [].forEach.call(form.querySelectorAll('.error-message'), function (el) { el.style.display = 'none'; });
      var v = function (n) { return form.elements[n].value.trim(); }, x = { type: v('type'), brand: v('brand'), model: v('model'), age: v('age'), condition: v('condition'), issues: v('issues') };
      ['box', 'charger', 'bill'].forEach(function (k) { x[k] = form.elements[k].checked; });
      if (!A.site.backend) {
        var need = ['type', 'brand', 'model', 'age', 'condition', 'name'].filter(function (k) { return !v(k); })[0];
        if (need) { say('Please fill in every field.'); form.elements[need].focus(); return; }
        var link = A.whatsappLink('Hi ' + A.site.brand.name + ', I would like to exchange my ' + x.brand + ' ' + x.model + ' (' + form.elements.age.selectedOptions[0].text + ', ' + form.elements.condition.selectedOptions[0].text + ')' + (want ? ' towards ' + want.name : '') + '. ' + (x.issues || ''));
        if (link) { window.open(link, '_blank', 'noopener'); say('WhatsApp opened with your request.', true); } else say('Please call us about an exchange.');
        return;
      }
      var btn = form.querySelector('button[type="submit"]'); btn.disabled = true;
      A.api('POST', 'quotes', { name: v('name'), phone: v('phone'), website: form.elements.website.value, exchange: x, items: want ? [{ id: want.id, qty: 1 }] : [], url: location.href, attribution: A.attribution && A.attribution(), adConsent: A.adConsent && A.adConsent() })
        .then(function (r) { form.reset(); say(r.message, true); form.setAttribute('data-exchange-done', ''); A.track && A.track('Lead', { label: 'Exchange request' }); },
          function (err) {
            if (err.data && err.data.fields) { var f = err.data.fields, map = {}; Object.keys(f).forEach(function (k) { map[k] = 'ex-' + k; }); A.formErrors(form, err, map); }
            else say(err.message);
          })
        .then(function () { btn.disabled = false; });
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
