/* Listing pages: filters, sorting, pagination, grid/list view, search results. */
(function () {
  'use strict';
  var A = window.Akku, $ = A.$, $$ = A.$$;
  function boot() {
    var section = $('[data-listing]');
    if (!section) return;
    var mode = section.getAttribute('data-mode');
    var perPage = Number(section.getAttribute('data-per-page')) || 12;
    var grid = $('.product-grid', section);
    /* A card is { id, get(key), el }. Cards written into the page read their values from the element. On a long list the
       page holds only the first cards and names the rest (script[data-more]: their ids, or "*" for the whole catalogue);
       those read their values from the catalogue and get an element only while they are shown. */
    var cards = $$('.product-card', grid).map(function (el) { return { id: el.getAttribute('data-pid'), el: el, get: function (k) { return el.getAttribute('data-' + k); } }; });
    (function () {
      var more = $('script[data-more]', section), ids;
      if (!more) return;
      try { ids = JSON.parse(more.textContent); } catch (e) { return; }
      if (ids === '*') ids = A.catalog.products.map(function (p) { return p.id; });
      var have = {};
      cards.forEach(function (c) { have[c.id] = true; });
      (ids || []).forEach(function (id) {
        var p = !have[id] && A.product(id), d;
        if (!p) return;
        have[id] = true;
        cards.push({ id: id, p: p, el: null, get: function (k) { d = d || A.cardData(p); return d[k] === undefined ? null : d[k]; } });
      });
    })();
    function makeCard(p) { var box = document.createElement('div'); box.innerHTML = A.render.listingCard(p); return box.firstChild; }
    var sidebar = $('#filtersSidebar');
    var sortSel = $('#sortBy');
    var info = $('.results-info', section);
    var empty = $('[data-empty]', section);
    var pager = $('.pagination', section);
    var chips = $('.active-filters', section);
    var h1 = $('.category-info h1');
    var baseTitle = h1 ? h1.textContent : '';
    var page = 1;
    var searchSet = null, searchRank = {};

    /* ---------- read filters ---------- */
    function checked(key) { return $$('.filter-group[data-filter="' + key + '"] input[type=checkbox]:checked', sidebar).map(function (i) { return i.value; }); }
    function groups() { return $$('.filter-group[data-filter]', sidebar).map(function (g) { return g.getAttribute('data-filter'); }); }
    var priceGroup = $('.filter-group[data-filter="price"]', sidebar);
    var priceMax = priceGroup ? Number(priceGroup.getAttribute('data-max')) : Infinity;
    var minNum = $('#minPrice'), maxNum = $('#maxPrice'), minRange = $('#priceRangeMin'), maxRange = $('#priceRangeMax'), track = $('.range-track', sidebar);
    function priceBounds() {
      var lo = minNum ? Number(minNum.value) || 0 : 0, hi = maxNum ? Number(maxNum.value) : priceMax;
      if (!hi && hi !== 0) hi = priceMax;
      return [Math.min(lo, hi), Math.max(lo, hi)];
    }
    /* the filters as they stand, read from the page once per redraw (not once per card) */
    var F = null;
    function readFilters() {
      var flags = checked('flags');
      F = { sel: groups().filter(function (k) { return k !== 'price' && k !== 'flags'; }).map(function (k) { return [k, checked(k)]; }).filter(function (x) { return x[1].length; }),
        price: priceBounds(), inStock: flags.indexOf('in-stock') !== -1, onSale: flags.indexOf('on-sale') !== -1 };
    }
    function matches(card, skip) {
      if (searchSet && !searchSet[card.id]) return false;
      for (var i = 0; i < F.sel.length; i++) {
        if (F.sel[i][0] !== skip && F.sel[i][1].indexOf(card.get(F.sel[i][0])) === -1) return false;
      }
      if (skip !== 'price') {
        var price = Number(card.get('price'));
        if (price < F.price[0] || price > F.price[1]) return false;
      }
      if (F.inStock && (card.get('stock') === 'out' || card.get('stock') === 'order')) return false;
      if (F.onSale && !(Number(card.get('discount')) > 0)) return false;
      return true;
    }
    function sortCards(list) {
      var n = function (c, k) { return Number(c.get(k)) || 0; };
      var s = sortSel ? sortSel.value : 'popular';
      var cmp = {
        relevance: function (a, b) { return (searchRank[a.id] || 0) - (searchRank[b.id] || 0); },
        popular: function (a, b) { return n(b, 'rank') - n(a, 'rank'); },
        newest: function (a, b) { return n(b, 'new') - n(a, 'new') || n(b, 'rank') - n(a, 'rank'); },
        'price-low': function (a, b) { return n(a, 'price') - n(b, 'price'); },
        'price-high': function (a, b) { return n(b, 'price') - n(a, 'price'); },
        discount: function (a, b) { return n(b, 'discount') - n(a, 'discount') || n(b, 'rank') - n(a, 'rank'); }
      }[s] || function () { return 0; };
      return list.slice().sort(cmp);
    }

    /* ---------- counts follow the other filters, options with nothing behind them hide ---------- */
    function refreshCounts() {
      $$('.filter-group[data-filter]', sidebar).forEach(function (g) {
        var key = g.getAttribute('data-filter');
        if (key === 'price') return;
        var base = cards.filter(function (c) { return matches(c, key === 'flags' ? null : key); }), counts = {}, onSale = 0, inStock = 0;
        base.forEach(function (c) { if (key === 'flags') { if (Number(c.get('discount')) > 0) onSale++; if (c.get('stock') === 'in' || c.get('stock') === 'low') inStock++; } else { var v = c.get(key); counts[v] = (counts[v] || 0) + 1; } });
        $$('.filter-checkbox', g).forEach(function (label) {
          var input = $('input', label), count = $('.count', label), n;
          if (key === 'flags') n = input.value === 'on-sale' ? onSale : inStock;
          else n = counts[input.value] || 0;
          if (count && n !== null) count.textContent = '(' + n + ')';
          label.hidden = label.getAttribute('data-search-hidden') === '1' || (n === 0 && !input.checked);
        });
        if (key === 'flags') g.hidden = !$$('.filter-checkbox', g).some(function (l) { return !l.hidden; });
      });
    }

    /* ---------- active filter chips ---------- */
    function renderChips() {
      var out = [];
      $$('.filter-group[data-filter] input[type=checkbox]:checked', sidebar).forEach(function (i) {
        var label = $('.label', i.closest('label'));
        out.push('<span class="filter-tag">' + A.esc(label ? label.textContent : i.value) + '<button type="button" aria-label="Remove filter" data-uncheck="' + A.esc(i.closest('.filter-group').getAttribute('data-filter')) + '|' + A.esc(i.value) + '"><i class="fas fa-times"></i></button></span>');
      });
      var b = priceBounds();
      if (b[0] > 0 || b[1] < priceMax) out.push('<span class="filter-tag">' + A.esc(A.money(b[0])) + ' – ' + A.esc(A.money(b[1])) + '<button type="button" aria-label="Remove price filter" data-uncheck="price|"><i class="fas fa-times"></i></button></span>');
      chips.innerHTML = out.join('') + (out.length > 1 ? '<button type="button" class="filter-tag filter-tag--clear" data-clear-filters>Clear all</button>' : '');
      chips.hidden = !out.length;
    }

    /* ---------- pagination ---------- */
    function renderPager(pages) {
      if (pages <= 1) { pager.innerHTML = ''; pager.hidden = true; return; }
      pager.hidden = false;
      var btn = function (p, label, opts) {
        opts = opts || {};
        return '<button type="button" class="page-btn' + (opts.active ? ' active' : '') + '" data-page="' + p + '"' + (opts.disabled ? ' disabled' : '') + (opts.aria ? ' aria-label="' + opts.aria + '"' : '') + (opts.active ? ' aria-current="page"' : '') + '>' + label + '</button>';
      };
      var html = btn(page - 1, '<i class="fas fa-chevron-left"></i>', { disabled: page === 1, aria: 'Previous page' });
      var shown = {};
      [1, pages, page - 1, page, page + 1].forEach(function (p) { if (p >= 1 && p <= pages) shown[p] = 1; });
      var last = 0;
      Object.keys(shown).map(Number).sort(function (a, b) { return a - b; }).forEach(function (p) {
        if (p - last > 1) html += '<span class="page-dots">...</span>';
        html += btn(p, p, { active: p === page });
        last = p;
      });
      html += btn(page + 1, '<i class="fas fa-chevron-right"></i>', { disabled: page === pages, aria: 'Next page' });
      pager.innerHTML = html;
    }

    /* ---------- the page, filters and sorting live in the address, so Back, reload and a shared link bring them back ---------- */
    var OWN = { page: 1, sort: 1, min: 1, max: 1 }, sortDefault = '';
    function params() { try { return new URLSearchParams(location.search); } catch (e) { return null; } }
    function writeState(push) {
      var q = params(); if (!q) return;
      groups().concat(Object.keys(OWN)).forEach(function (k) { q.delete(k); });
      groups().forEach(function (k) { if (k !== 'price') checked(k).forEach(function (v) { q.append(k, v); }); });
      var b = priceBounds();
      if (b[0] > 0) q.set('min', b[0]);
      if (b[1] < priceMax) q.set('max', b[1]);
      if (sortSel && sortSel.value !== sortDefault) q.set('sort', sortSel.value);
      if (page > 1) q.set('page', page);
      var s = q.toString(), url = location.pathname + (s ? '?' + s : '');
      if (url === location.pathname + location.search && !location.hash) return;
      try { history[push ? 'pushState' : 'replaceState'](null, '', url); } catch (e) { /* a page opened as a file */ }
    }
    function readState() {
      var q = params(), any = false; if (!q) return false;
      groups().concat(Object.keys(OWN)).forEach(function (k) { if (q.has(k)) any = true; });
      $$('.filter-group[data-filter]', sidebar).forEach(function (g) {
        var vals = q.getAll(g.getAttribute('data-filter'));
        $$('input[type=checkbox]', g).forEach(function (i) { i.checked = any ? vals.indexOf(i.value) !== -1 : i.defaultChecked; if (any && i.checked && g.classList.contains('collapsed')) { var t = $('.filter-title', g); if (t) t.click(); } });
      });
      setPrice(Number(q.get('min')) || 0, q.get('max') === null || isNaN(Number(q.get('max'))) ? priceMax : Number(q.get('max')));
      if (sortSel) { sortSel.value = q.get('sort') || sortDefault; if (sortSel.selectedIndex === -1) sortSel.value = sortDefault; }
      page = Math.max(1, parseInt(q.get('page'), 10) || 1);
      return any;
    }

    /* ---------- render ---------- */
    function render(opts) {
      opts = opts || {};
      if (opts.reset) page = 1;
      readFilters();
      var list = sortCards(cards.filter(function (c) { return matches(c); }));
      var total = list.length, pages = Math.max(1, Math.ceil(total / perPage));
      page = Math.min(Math.max(1, page), pages);
      var start = (page - 1) * perPage, slice = list.slice(start, start + perPage);
      cards.forEach(function (c) {
        if (!c.el) return;
        if (c.p && slice.indexOf(c) === -1) { if (c.el.parentNode) c.el.parentNode.removeChild(c.el); c.el = null; }   // made here: taken out again when not shown
        else c.el.hidden = true;
      });
      slice.forEach(function (c) {
        var fresh = !c.el;
        if (fresh) c.el = makeCard(c.p);
        c.el.hidden = false; grid.appendChild(c.el);
        if (fresh) A.refresh(c.el);   // currency, wishlist and compare marks, picture fallbacks
      });
      if (info) info.innerHTML = total ? 'Showing <strong>' + (start + 1) + '-' + (start + slice.length) + '</strong> of <strong>' + total + '</strong> result' + (total === 1 ? '' : 's') : 'No results';
      $$('[data-result-count]').forEach(function (el) { el.textContent = total; });
      if (empty) empty.hidden = total > 0;
      grid.hidden = total === 0;
      renderPager(pages);
      renderChips();
      refreshCounts();
      updateTrack();
      var brands = checked('brand');
      $$('.brand-item[data-brand]').forEach(function (b) { var on = brands.indexOf(b.getAttribute('data-brand')) !== -1; b.classList.toggle('active', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
      var subs = checked('sub');
      if (h1 && mode !== 'search' && !section.hasAttribute('data-keep-title')) {
        var sub = subs.length === 1 && A.subcategory(subs[0]);
        h1.textContent = sub ? sub.name : baseTitle;
      }
      if (opts.save) writeState(opts.push);
      if (opts.scroll) { var top = section.getBoundingClientRect().top + window.pageYOffset - 90; window.scrollTo({ top: top, behavior: 'smooth' }); }
    }

    /* ---------- price slider ---------- */
    function updateTrack() {
      if (!track) return;
      var b = priceBounds(), l = priceMax ? b[0] / priceMax * 100 : 0, r = priceMax ? b[1] / priceMax * 100 : 100;
      track.style.background = 'linear-gradient(90deg, rgba(255,255,255,.1) ' + l + '%, #ed3237 ' + l + '%, #ed3237 ' + r + '%, rgba(255,255,255,.1) ' + r + '%)';
    }
    function setPrice(lo, hi) {
      lo = Math.max(0, Math.min(priceMax, lo)); hi = Math.max(0, Math.min(priceMax, hi));
      if (lo > hi) { var t = lo; lo = hi; hi = t; }
      if (minNum) minNum.value = lo; if (maxNum) maxNum.value = hi;
      if (minRange) minRange.value = lo; if (maxRange) maxRange.value = hi;
    }
    var priceTimer;
    function priceChanged() { clearTimeout(priceTimer); priceTimer = setTimeout(function () { render({ reset: true, save: true }); }, 120); }
    if (minRange) minRange.addEventListener('input', function () { if (Number(minRange.value) > Number(maxRange.value)) minRange.value = maxRange.value; minNum.value = minRange.value; updateTrack(); priceChanged(); });
    if (maxRange) maxRange.addEventListener('input', function () { if (Number(maxRange.value) < Number(minRange.value)) maxRange.value = minRange.value; maxNum.value = maxRange.value; updateTrack(); priceChanged(); });
    [minNum, maxNum].forEach(function (el) { if (el) el.addEventListener('change', function () { setPrice(Number(minNum.value) || 0, maxNum.value === '' ? priceMax : Number(maxNum.value)); priceChanged(); }); });

    /* ---------- events ---------- */
    if (sidebar) {
      sidebar.addEventListener('change', function (e) { if (e.target.matches('input[type=checkbox]')) render({ reset: true, save: true }); });
      $$('.filter-title', sidebar).forEach(function (t) {
        t.setAttribute('role', 'button'); t.setAttribute('tabindex', '0');
        var g = t.parentNode; t.setAttribute('aria-expanded', g.classList.contains('collapsed') ? 'false' : 'true');
        var toggle = function () { var c = g.classList.toggle('collapsed'); t.setAttribute('aria-expanded', c ? 'false' : 'true'); };
        t.addEventListener('click', toggle);
        t.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); } });
      });
      $$('[data-filter-search]', sidebar).forEach(function (input) {
        input.addEventListener('input', function () {
          var q = input.value.trim().toLowerCase();
          $$('.filter-checkbox', input.closest('.filter-group')).forEach(function (label) {
            var hit = !q || $('.label', label).textContent.toLowerCase().indexOf(q) !== -1;
            if (hit) label.removeAttribute('data-search-hidden'); else label.setAttribute('data-search-hidden', '1');
          });
          refreshCounts();
        });
      });
    }
    function clearAll() {
      $$('input[type=checkbox]', sidebar).forEach(function (i) { i.checked = false; });
      setPrice(0, priceMax);
      render({ reset: true, save: true });
    }
    document.addEventListener('click', function (e) {
      if (e.target.closest('#clearFilters, [data-clear-filters]')) { clearAll(); return; }
      var un = e.target.closest('[data-uncheck]');
      if (un) {
        var parts = un.getAttribute('data-uncheck').split('|'), key = parts[0], val = parts.slice(1).join('|');
        if (key === 'price') setPrice(0, priceMax);
        else $$('.filter-group[data-filter="' + key + '"] input[type=checkbox]', sidebar).forEach(function (i) { if (i.value === val) i.checked = false; });
        render({ reset: true, save: true });
        return;
      }
      var pb = e.target.closest('.pagination [data-page]');
      if (pb && !pb.disabled) { page = Number(pb.getAttribute('data-page')); render({ scroll: true, save: true, push: true }); return; }
      var brand = e.target.closest('.brand-item[data-brand]');
      if (brand) {
        var name = brand.getAttribute('data-brand');
        $$('.filter-group[data-filter="brand"] input[type=checkbox]', sidebar).forEach(function (i) { if (i.value === name) i.checked = !i.checked; });
        render({ reset: true, scroll: true, save: true });
      }
    });
    if (sortSel) sortSel.addEventListener('change', function () { render({ reset: true, save: true }); });
    $$('.view-btn', section).forEach(function (btn) {
      btn.addEventListener('click', function () {
        $$('.view-btn', section).forEach(function (b) { b.classList.toggle('active', b === btn); b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'); });
        grid.classList.toggle('list-view', btn.getAttribute('data-view') === 'list');
        A.store.set('view', btn.getAttribute('data-view'));
      });
    });
    if (A.store.get('view', 'grid') === 'list') { var lv = $('.view-btn[data-view="list"]', section); if (lv) lv.click(); }

    /* mobile filter drawer */
    var toggle = $('#filterToggle');
    function openFilters() { sidebar.classList.add('active'); document.body.classList.add('filters-open'); var c = $('.filters-close', sidebar); if (c) c.focus(); }
    function closeFilters() { sidebar.classList.remove('active'); document.body.classList.remove('filters-open'); if (toggle && window.innerWidth <= 968) toggle.focus(); }
    if (toggle && sidebar) toggle.addEventListener('click', openFilters);
    $$('[data-close-filters]').forEach(function (b) { b.addEventListener('click', closeFilters); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && sidebar && sidebar.classList.contains('active')) closeFilters(); });

    /* ---------- deep links: laptops.html#gaming-laptops, products.html#brand-dell ---------- */
    function applyHash() {
      var h = decodeURIComponent(location.hash.replace(/^#/, ''));
      if (!h) return false;
      var hit = false;
      if (h.indexOf('brand-') === 0) {
        var slug = h.slice(6);
        $$('.filter-group[data-filter="brand"] input[type=checkbox]', sidebar).forEach(function (i) {
          var on = A.slug(i.value) === A.slug(slug);
          i.checked = on; if (on) hit = true;
        });
      } else {
        ['sub', 'cat'].forEach(function (key) {
          var inputs = $$('.filter-group[data-filter="' + key + '"] input[type=checkbox]', sidebar);
          if (inputs.some(function (i) { return i.value === h; })) { inputs.forEach(function (i) { i.checked = i.value === h; }); hit = true; }
        });
      }
      return hit;
    }
    window.addEventListener('hashchange', function () { if (applyHash()) render({ reset: true, scroll: true }); });

    /* ---------- search page ---------- */
    if (mode === 'search') {
      var q = '';
      try { q = new URLSearchParams(location.search).get('q') || ''; } catch (e) { /* old browser */ }
      if (!q) { try { q = window.sessionStorage.getItem('akku.lastQuery') || ''; } catch (e) { /* storage blocked */ } }
      q = q.trim();
      var title = $('[data-search-title]'), summary = $('[data-search-summary]'), field = $('#searchInput');
      if (field) field.value = q;
      if (q) {
        var found = A.search(q);
        searchSet = {}; found.forEach(function (p, i) { searchSet[p.id] = true; searchRank[p.id] = i; });
        if (title) title.textContent = 'Results for "' + q + '"';
        var fixed = found.length ? A.searchFixed : '';
        if (summary) summary.textContent = (fixed ? 'Showing results for "' + fixed + '". ' : '') + (found.length ? found.length + ' product' + (found.length === 1 ? '' : 's') + ' found' : 'Nothing matched. Check the spelling or try a more general word.');
        document.title = 'Search: ' + q + ' | ' + A.site.brand.name;
        /* searches (and how many results they found) go to Reports, so missing products show up */
        if (A.site.backend) { try { var key = 'akku.logged:' + q.toLowerCase(); if (!window.sessionStorage.getItem(key)) { window.sessionStorage.setItem(key, '1'); A.api('POST', 'searches', { q: q, results: found.length }).catch(function () {}); } } catch (e) { /* storage blocked */ } }
        if (sortSel) sortSel.value = 'relevance';
      } else if (sortSel) {
        var rel = $('option[value="relevance"]', sortSel); if (rel) rel.remove();
      }
    }

    sortDefault = sortSel ? sortSel.value : '';
    if (!readState()) applyHash();
    render();
    window.addEventListener('popstate', function () { if (!readState()) applyHash(); render({ scroll: true }); });
    document.addEventListener('akku:prefs', function () { renderChips(); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
