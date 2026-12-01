/* EMI calculator: on product pages (under the price) and on emi.html. The sums are A.emi.quote in core.js. */
(function () {
  'use strict';
  var A = window.Akku;
  function $(s, el) { return (el || document).querySelector(s); }
  function boot() {
    if (!A || !A.emi || !A.emi.on()) return;
    Array.prototype.forEach.call(document.querySelectorAll('[data-emi]'), function (box) {
      var pid = box.getAttribute('data-pid'), product = pid ? A.product(pid) : null;
      var planSel = $('[data-emi-plan]', box), monthSel = $('[data-emi-months]', box), down = $('[data-emi-down]', box), priceIn = $('[data-emi-price]', box);
      var plans = [], lastPlan = -1;
      /* on a product page the price follows the chosen option (storage, colour) */
      function price() {
        if (priceIn) return Math.max(0, parseInt(priceIn.value, 10) || 0);
        var live = $('[data-buy-price]'), v = live ? parseInt(live.getAttribute('data-price'), 10) : 0;
        return v > 0 ? v : parseInt(box.getAttribute('data-price'), 10) || 0;
      }
      function findPlans() {
        var amount = price();
        if (product) return A.emi.plans(product, amount);
        return A.site.emi.plans.filter(function (pl) { return (pl.months || []).length && amount >= (A.site.emi.minPrice || 0) && (!pl.minPrice || amount >= pl.minPrice) && (!pl.maxPrice || amount <= pl.maxPrice); });
      }
      function fillPlans() {
        var keep = planSel.value;
        plans = findPlans();
        planSel.innerHTML = plans.map(function (pl, i) { return '<option value="' + i + '">' + A.esc(pl.name) + (pl.partner ? ' (' + A.esc(pl.partner) + ')' : '') + '</option>'; }).join('');
        if (keep && plans[keep]) planSel.value = keep;
        lastPlan = -1;
      }
      function show() {
        var amount = price(), set = function (sel, text) { var el = $(sel, box); if (el) el.textContent = text; };
        var pl = plans[planSel.value];
        if (!pl) {
          ['[data-emi-now]', '[data-emi-monthly]', '[data-emi-interest]', '[data-emi-total]'].forEach(function (s) { set(s, '-'); });
          set('[data-emi-down-label]', '');
          set('[data-emi-note]', amount ? 'No EMI plan covers this price' + (A.site.emi.minPrice ? ' (EMI starts at ' + A.money(A.site.emi.minPrice, 'NPR') + ')' : '') + '.' : 'Type the price of the product.');
          return;
        }
        if (lastPlan !== planSel.value) {   // a new plan: its months and its smallest down payment
          lastPlan = planSel.value;
          var keepM = monthSel.value;
          monthSel.innerHTML = pl.months.slice().sort(function (a, b) { return a - b; }).map(function (m) { return '<option value="' + m + '">' + m + ' months</option>'; }).join('');
          if (keepM && pl.months.indexOf(parseInt(keepM, 10)) !== -1) monthSel.value = keepM; else monthSel.value = String(Math.max.apply(null, pl.months));
          down.min = String(Math.min(90, Math.max(0, Number(pl.downPercent) || 0))); down.value = down.min;
        }
        var q = A.emi.quote(amount, pl, monthSel.value, down.value);
        set('[data-emi-down-label]', q.downPercent + '%');
        set('[data-emi-now]', A.money(q.down, 'NPR'));
        set('[data-emi-monthly]', A.money(q.monthly, 'NPR') + ' x ' + q.months);
        set('[data-emi-interest]', q.interest + q.fee > 0 ? A.money(q.interest + q.fee, 'NPR') : 'None');
        set('[data-emi-total]', A.money(q.total, 'NPR'));
        var note = $('[data-emi-note]', box);
        if (note && !note.getAttribute('data-keep')) { note.setAttribute('data-keep', note.innerHTML); }
        if (note) note.innerHTML = (pl.note ? A.esc(pl.note) + ' ' : '') + note.getAttribute('data-keep');
        box._emi = { plan: pl.name, months: q.months, downPercent: q.downPercent, quote: q };
      }
      function refresh() { fillPlans(); show(); }
      planSel.addEventListener('change', show); monthSel.addEventListener('change', show); down.addEventListener('input', show);
      if (priceIn) priceIn.addEventListener('input', refresh);
      /* the option buttons change the price: follow it */
      var live = $('[data-buy-price]');
      if (live && product && window.MutationObserver) new MutationObserver(function () {
        refresh();
        var best = A.emi.from(product, price()), from = document.querySelector('[data-emi-from]');
        if (from && best) { from.textContent = A.money(best.quote.monthly, 'NPR'); from.setAttribute('data-price', best.quote.monthly); }
      }).observe(live, { attributes: true, attributeFilter: ['data-price'] });
      refresh();

      var form = $('[data-emi-form]', box);
      if (form) form.addEventListener('submit', function (e) {
        e.preventDefault();
        var c = box._emi;
        if (!c) return;
        A.requestQuote(form, { items: [{ id: pid, qty: 1 }], emi: { plan: c.plan, months: c.months, downPercent: c.downPercent, price: price() } },
          'Hi ' + A.site.brand.name + ', I would like to buy ' + (product ? product.name : 'this product') + ' on EMI.\nPlan: ' + c.plan + ', ' + c.months + ' months, ' + c.downPercent + '% down (' + A.money(c.quote.down, 'NPR') + '), about ' + A.money(c.quote.monthly, 'NPR') + ' a month.\n' + location.href);
      });
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
