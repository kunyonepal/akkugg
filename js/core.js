/* Akku.GG core — shared by the build (Node) and the browser.
   Formatting, catalogue lookups, search, and the product-card templates. No DOM access here. */
(function (root) {
  'use strict';
  var A = root.Akku = root.Akku || {};
  A.site = A.site || {};
  A.catalog = A.catalog || { categories: [], products: [], builderPresets: [] };
  if (typeof A.root !== 'string') A.root = '';

  /* ---------- small helpers ---------- */
  var ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  A.esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ESC[c]; }); };
  A.url = function (path) { return /^(https?:|data:|#|mailto:|tel:)/.test(path) ? path : A.root + path; };

  /* ---------- catalogue lookups ---------- */
  var idx = null;
  function index() {
    if (idx) return idx;
    idx = { p: {}, c: {}, s: {} };
    A.catalog.products.forEach(function (p) { idx.p[p.id] = p; });
    A.catalog.categories.forEach(function (c) {
      idx.c[c.id] = c;
      (c.subcategories || []).forEach(function (s) { idx.s[s.id] = { sub: s, cat: c }; });
    });
    return idx;
  }
  A.reindex = function () { idx = null; };
  A.product = function (id) { return index().p[id] || null; };
  A.category = function (id) { return index().c[id] || null; };
  A.subcategory = function (id) { var e = index().s[id]; return e ? e.sub : null; };
  A.subcategoryParent = function (id) { var e = index().s[id]; return e ? e.cat : null; };
  A.productsIn = function (catId, subId) {
    return A.catalog.products.filter(function (p) { return (!catId || p.category === catId) && (!subId || p.subcategory === subId); });
  };
  A.collection = function (name) {
    return A.catalog.products.filter(function (p) { return (p.collections || []).indexOf(name) !== -1; });
  };
  A.discount = function (p) {
    return p && p.oldPrice && p.oldPrice > p.price ? Math.round((1 - p.price / p.oldPrice) * 100) : 0;
  };
  A.deals = function () {
    return A.catalog.products.filter(function (p) { return A.discount(p) > 0; });
  };

  /* ---------- timed deals (8 Dec 2026): a product's `deal` = { price, starts, ends } with real times.
     While it runs, the deal price is the price and the usual price is shown struck through; the server prices orders
     by the clock, so a countdown on the page is always true. Not for products with options, "ask for price" or coming soon. */
  A.dealState = function (p, now) {
    var d = p && p.deal; if (!d || !(d.price > 0) || !d.ends) return '';
    var s = d.starts ? Date.parse(d.starts) : 0, e = Date.parse(d.ends); now = now || Date.now();
    if (!isFinite(e) || !isFinite(s)) return '';
    return now >= e ? 'over' : now < s ? 'soon' : 'on';
  };
  /* turns a stored product into the product as it sells right now (changes and returns p; safe to call twice) */
  A.applyDeal = function (p, now) {
    if (!p || p.dealEnds || p.dealStarts) return p;
    var st = A.dealState(p, now);
    if (!st || st === 'over' || p.ask || p.upcoming || (p.options || []).length || p.deal.price >= p.price) { if (p) delete p.deal; return p; }
    if (st === 'on') { p.oldPrice = p.price; p.price = p.deal.price; p.dealEnds = p.deal.ends; }
    else p.dealStarts = p.deal.starts;
    return p;
  };
  A.timedDeals = function () { return A.catalog.products.filter(function (p) { return p.dealEnds; }).sort(function (a, b) { return a.dealEnds < b.dealEnds ? -1 : 1; }); };
  A.comingDeals = function () { return A.catalog.products.filter(function (p) { return p.dealStarts && p.deal; }).sort(function (a, b) { return a.dealStarts < b.dealStarts ? -1 : 1; }); };
  /* "2d 4h", "5h 12m", "12m 30s" until an ISO time; '' when it has passed */
  A.timeLeft = function (iso, now) {
    /* rounded up: the countdown reaches nothing at the end itself, never before it (an order placed while the page still
       counts is priced as the page says; the server goes by the same clock) */
    var s = Math.ceil((Date.parse(iso) - (now || Date.now())) / 1000); if (!(s > 0)) return '';
    var d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60);
    return d ? d + 'd ' + h + 'h' : h ? h + 'h ' + m + 'm' : m + 'm ' + (s % 60) + 's';
  };
  /* a date and time in Nepal time, the same in the build and in every browser: "12 Dec, 8:00 PM" */
  A.nepalTime = function (iso) {
    var t = Date.parse(iso); if (!isFinite(t)) return '';
    var d = new Date(t + 345 * 60000), h = d.getUTCHours(), m = d.getUTCMinutes();
    return d.getUTCDate() + ' ' + ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getUTCMonth()] + ', ' + (h % 12 || 12) + ':' + (m < 10 ? '0' : '') + m + ' ' + (h < 12 ? 'AM' : 'PM');
  };
  /* the countdown line for a card or the product page; js/app.js keeps the time ticking */
  A.dealLine = function (p, cls) {
    if (p.dealEnds) return '<div class="' + (cls || 'product-deal') + '" data-deal-ends="' + A.esc(p.dealEnds) + '"><i class="fas fa-bolt"></i> Deal ends <span data-deal-left>' + A.esc(A.nepalTime(p.dealEnds)) + '</span></div>';
    if (p.dealStarts && p.deal) return '<div class="' + (cls || 'product-deal') + ' is-soon" data-deal-starts="' + A.esc(p.dealStarts) + '"><i class="fas fa-clock"></i> ' + A.money(p.deal.price, 'NPR') + ' starts <span data-deal-left>' + A.esc(A.nepalTime(p.dealStarts)) + '</span></div>';
    return '';
  };
  /* coming soon and open for pre-orders */
  A.preorder = function (p) { return !!(p && p.upcoming && p.preorder && !p.ask); };
  A.icon = function (p) {
    var s = A.subcategory(p.subcategory), c = A.category(p.category);
    return (s && s.icon) || (c && c.icon) || 'fa-box';
  };
  A.categoryName = function (p) {
    var s = A.subcategory(p.subcategory), c = A.category(p.category);
    return (s && s.name) || (c && c.name) || '';
  };
  /* stock 'order': not on the shelf, the shop gets it when ordered; how long that takes is a shop setting */
  A.orderNote = function () { var d = (A.site && A.site.delivery) || {}; return d.orderNote || 'Delivered in 1-3 days after we confirm your order'; };
  A.stockWord = function (s) { return s === 'out' ? 'Out of stock' : s === 'low' ? 'Few left' : s === 'order' ? 'On order' : 'In stock'; };
  A.shortName = function (p) { return String(p.name).split(' - ')[0]; };

  /* ---------- marketplace: other stores' prices for a product (p.offers, cheapest in-stock first; p.seller = the best one) ---------- */
  A.seller = function (id) { var list = (A.catalog && A.catalog.sellers) || []; for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i]; return null; };
  A.sellerName = function (id) { var s = id ? A.seller(id) : null; return s ? s.name : A.site.brand.name; };
  A.storeUrl = function (id) { return A.root + 'store/' + id + '.html'; };
  /* the offer of one store ('' = the shop itself) for a product, or null */
  A.offer = function (p, seller) {
    seller = seller || '';
    if (!p.offers) return seller ? null : { seller: '', price: p.price, oldPrice: p.oldPrice || 0, stock: p.stock };
    for (var i = 0; i < p.offers.length; i++) if (p.offers[i].seller === seller) return p.offers[i];
    return null;
  };
  /* the product as the shop itself sells it (PC builds use the shop's own parts and prices), or null when only other stores sell it */
  A.shopProduct = function (id) {
    var p = A.product(id);
    if (!p || p.shop === undefined) return p;
    if (!p.shop) return null;
    var c = {}; for (var k in p) c[k] = p[k];
    c.price = p.shop.price; c.oldPrice = p.shop.oldPrice; c.stock = p.shop.stock; c.seller = '';
    return c;
  };

  /* ---------- what a product is for ("Shop by use"): the shop's list, or these ---------- */
  var USES = [
    { id: 'gaming', name: 'Gaming', icon: 'fa-gamepad', text: 'High frame rates and fast response' },
    { id: 'students', name: 'Students', icon: 'fa-graduation-cap', text: 'Classes, assignments and a tight budget' },
    { id: 'office', name: 'Office & Business', icon: 'fa-briefcase', text: 'Documents, meetings and long days' },
    { id: 'creators', name: 'Editing & Design', icon: 'fa-palette', text: 'Video, photo, 3D and design work' },
    { id: 'streaming', name: 'Streaming', icon: 'fa-video', text: 'Going live and recording' },
    { id: 'home', name: 'Home & Everyday', icon: 'fa-home', text: 'Browsing, films and family use' }
  ];
  A.uses = function () {
    var own = A.site && A.site.home && A.site.home.useCases;
    return (own && own.length ? own : USES).filter(function (u) { return u && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(u.id || '') && u.name; });
  };
  A.productUses = function (p) {
    var list = (p.uses || []).slice();
    if (p.gaming && list.indexOf('gaming') === -1) list.push('gaming');
    return list;
  };
  A.productsFor = function (useId) {
    return A.catalog.products.filter(function (p) { return A.productUses(p).indexOf(useId) !== -1; });
  };
  A.useUrl = function (useId) { return A.root + 'for/' + useId + '.html'; };

  /* ---------- EMI (monthly instalments through the shop's finance partners; Settings -> EMI) ---------- */
  A.emi = {
    on: function () { var e = A.site && A.site.emi; return !!(e && e.enabled && (e.plans || []).length); },
    /* plans a product can be bought on: price at or above the minimum, and the plan covers its brand and category */
    plans: function (p, price) {
      if (!A.emi.on() || !p || p.ask || p.upcoming || p.seller || p.owner) return [];   /* EMI is for what the shop itself sells */
      var e = A.site.emi, amount = price || p.price;
      if (!(amount > 0) || amount < (e.minPrice || 0)) return [];
      var low = function (x) { return String(x || '').toLowerCase(); };
      return e.plans.filter(function (pl) {
        if (!pl || !(pl.months || []).length) return false;
        if ((pl.brands || []).length && pl.brands.map(low).indexOf(low(p.brand)) === -1) return false;
        if ((pl.categories || []).length && pl.categories.indexOf(p.category) === -1) return false;
        if (pl.minPrice && amount < pl.minPrice) return false;
        if (pl.maxPrice && amount > pl.maxPrice) return false;
        return true;
      });
    },
    /* the sums for one plan: down payment now, the rest in equal monthly payments */
    quote: function (price, plan, months, downPercent) {
      var minDown = Math.min(90, Math.max(0, Number(plan.downPercent) || 0));
      var dp = Math.min(90, Math.max(minDown, downPercent === undefined || downPercent === null || downPercent === '' ? minDown : Number(downPercent) || 0));
      var down = Math.ceil(price * dp / 100), financed = price - down, rate = Math.max(0, Number(plan.interest) || 0), n = Math.max(1, parseInt(months, 10) || 1), interest, monthly;
      if (!rate) { interest = 0; monthly = Math.ceil(financed / n); }
      else if (plan.method === 'reducing') { var r = rate / 1200; monthly = Math.ceil(financed * r / (1 - Math.pow(1 + r, -n))); interest = monthly * n - financed; }
      else { interest = Math.round(financed * rate / 100 * n / 12); monthly = Math.ceil((financed + interest) / n); }
      var fee = Math.round(financed * Math.max(0, Number(plan.feePercent) || 0) / 100);
      return { downPercent: dp, down: down, financed: financed, months: n, rate: rate, interest: interest, fee: fee, monthly: monthly, total: down + monthly * n + fee };
    },
    /* the lowest monthly payment over all plans, with the plan's own down payment */
    from: function (p, price) {
      var best = null;
      A.emi.plans(p, price).forEach(function (pl) {
        pl.months.forEach(function (m) { var q = A.emi.quote(price || p.price, pl, m); if (!best || q.monthly < best.quote.monthly) best = { plan: pl, quote: q }; });
      });
      return best;
    }
  };

  /* ---------- URLs ---------- */
  A.slug = function (s) { return String(s == null ? '' : s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, ''); };
  A.productUrl = function (p) { return A.root + 'product/' + (p.id || p) + '.html'; };
  /* every type (subcategory) has its own page: laptops/gaming-laptops.html */
  A.categoryUrl = function (catId, subId) { return A.root + catId + (subId ? '/' + subId : '') + '.html'; };
  /* every brand with products has its own page: brands/asus.html */
  A.brandUrl = function (name) { return A.root + 'brands/' + A.slug(name) + '.html'; };

  /* ---------- money ---------- */
  A.deliveryAreas = function (site) {
    var d = (site || A.site || {}).delivery || {};
    return d.areas && d.areas.length ? d.areas : [{ id: 'home', title: d.homeTitle || 'Home Delivery', note: d.homeNote || '', fee: d.fee }];
  };
  A.currency = function () { return (A.prefs && A.prefs.currency) || 'NPR'; };
  A.money = function (amount, cur) {
    cur = cur || A.currency();
    var c = A.site.currency || {};
    var n = Math.round(Number(amount) || 0);
    if (cur === 'USD' && c.usdRate > 0) {
      return '≈ $' + Math.round(n / c.usdRate).toLocaleString('en-US');
    }
    return (c.symbol || 'Rs.') + ' ' + n.toLocaleString('en-US');
  };
  /* price span the browser can re-render when the currency preference changes */
  A.priceSpan = function (cls, amount) {
    return '<span class="' + cls + '" data-price="' + Math.round(amount) + '">' + A.money(amount, 'NPR') + '</span>';
  };

  /* ---------- images ---------- */
  A.img = function (src, w, h) {
    if (!src) return '';
    if (/^https:\/\/images\.unsplash\.com\//.test(src)) {
      return src.split('?')[0] + '?w=' + w + '&h=' + (h || w) + '&fit=crop&q=80&auto=format';
    }
    return A.url(src);
  };
  /* <img> plus an icon that shows when the product has no photo (or the photo fails to load) */
  A.media = function (p, w, h, alt) {
    var src = A.img(p.image, w, h);
    var ph = '<i class="akku-ph fas ' + A.icon(p) + '" aria-hidden="true"></i>';
    if (!src) return ph;
    return ph + '<img src="' + A.esc(src) + '" alt="' + A.esc(alt || A.shortName(p)) + '" loading="lazy" decoding="async" width="' + w + '" height="' + (h || w) + '">';
  };
  A.mediaClass = function (p) { return 'akku-media' + (p.image ? '' : ' is-empty'); };

  /* ---------- facets: values the listing filters work on ---------- */
  function specOf(p, key) { return (p.specs && p.specs[key]) || ''; }
  A.facetDefs = [
    { key: 'proc', label: 'Processor', get: function (p) {
      if (p.category !== 'laptops' && p.category !== 'desktops') return '';
      var s = specOf(p, 'Processor'), m;
      if ((m = /Ultra\s*(\d)/i.exec(s))) return 'Intel Core Ultra ' + m[1];
      if ((m = /\bi([3579])\b|\bi([3579])-/i.exec(s))) return 'Intel Core i' + (m[1] || m[2]);
      if ((m = /Ryzen\s*(\d)/i.exec(s))) return 'AMD Ryzen ' + m[1];
      if (/\bM\d/i.test(s)) return 'Apple M-series';
      return '';
    } },
    { key: 'ram', label: 'RAM', numeric: true, get: function (p) {
      if (p.category !== 'laptops' && p.category !== 'desktops') return '';
      var m = /(\d+)\s*GB/i.exec(specOf(p, 'Memory')); return m ? m[1] + 'GB' : '';
    } },
    { key: 'storage', label: 'Storage', numeric: true, get: function (p) {
      if (['laptops', 'desktops', 'mobiles'].indexOf(p.category) === -1) return '';
      var m = /(\d+)\s*(TB|GB)/i.exec(specOf(p, 'Storage')); return m ? m[1] + m[2].toUpperCase() : '';
    } },
    { key: 'conn', label: 'Connectivity', get: function (p) {
      var s = specOf(p, 'Connectivity');
      if (!s) return '';
      if (/wireless|bluetooth/i.test(s)) return 'Wireless';
      if (/wired/i.test(s)) return 'Wired';
      if (/usb/i.test(s)) return 'USB';
      return '';
    } }
  ];
  /* filters a category defines in its settings ("filters": [{ key, label, unit }]); products hold the values in "facets" */
  A.categoryFacets = function () {
    var out = [];
    ((A.catalog && A.catalog.categories) || []).forEach(function (c) {
      (c.filters || []).forEach(function (f) {
        if (!f || !f.key) return;
        out.push({ key: 'x-' + String(f.key).replace(/[^a-z0-9-]/gi, '').toLowerCase(), label: f.label || f.key, numeric: !!f.unit, get: function (p) {
          var v = p.category === c.id && p.facets ? p.facets[f.key] : '';
          return v ? String(v) + (f.unit && /\d$/.test(String(v)) ? ' ' + f.unit : '') : '';
        } });
      });
    });
    return out;
  };
  A.allFacets = function () { return A.facetDefs.concat(A.categoryFacets()); };
  A.facets = function (p) {
    var out = {};
    A.allFacets().forEach(function (f) { var v = f.get(p); if (v) out[f.key] = v; });
    return out;
  };
  A.sizeInGb = function (s) { var m = /(\d+)\s*(TB|GB)/i.exec(s || ''); return m ? Number(m[1]) * (m[2].toUpperCase() === 'TB' ? 1024 : 1) : 0; };

  /* ---------- badges ---------- */
  var BADGES = { 'new': ['badge-new', 'New'], hot: ['badge-hot', 'Hot'], gaming: ['badge-gaming', 'Gaming'], bestseller: ['badge-bestseller', 'Bestseller'], trending: ['badge-trending', 'Trending'] };

  /* ---------- search ---------- */
  /* "laptop under 1 lakh", "phone below 30k", "monitor above rs 50,000": a price limit, taken out of the words */
  var MULT = { k: 1000, thousand: 1000, l: 100000, lakh: 100000, lakhs: 100000, lac: 100000, lacs: 100000 };
  A.searchPrice = function (query) {
    var q = ' ' + String(query || '').toLowerCase() + ' ', min = 0, max = 0;
    var num = '(?:rs\\.?|npr|nrs)?\\s*([\\d][\\d,]*(?:\\.\\d+)?)\\s*(k|thousand|lakhs?|lacs?|l)?(?![a-z0-9])';
    q = q.replace(new RegExp('\\b(?:under|below|within|less than|upto|up to|max|budget|<)\\s*' + num, 'g'), function (m, n, u) { max = parseFloat(n.replace(/,/g, '')) * (MULT[u] || 1); return ' '; });
    q = q.replace(new RegExp('\\b(?:above|over|more than|from|min|>)\\s*' + num, 'g'), function (m, n, u) { min = parseFloat(n.replace(/,/g, '')) * (MULT[u] || 1); return ' '; });
    return { text: q, min: min, max: max };
  };
  /* words that say nothing about the product ("best laptop for gaming", "price in nepal") */
  var STOP = { for: 1, with: 1, and: 1, the: 1, a: 1, an: 1, of: 1, in: 1, best: 1, new: 1, latest: 1, price: 1, prices: 1, nepal: 1, rs: 1, 'rs.': 1, npr: 1, buy: 1, online: 1, cheap: 1 };
  /* irregular plurals and everyday names, so "mice" finds a mouse and "headphones" finds headsets */
  var ALIAS = { mice: 'mouse', mouse: 'mice', headphones: 'headphone', earbuds: 'earbud', pc: 'pc', ps5: 'playstation 5', gpu: 'graphics card', vga: 'graphics card', cpu: 'processor', mobile: 'phone', smartphone: 'phone', bag: 'backpack', bags: 'backpack' };
  /* accessories: a "gaming mouse" search shows mice before mouse pads, an "iphone 15" search the phone before its cases */
  var ACCESSORY = /\b(pad|pads|mousepad|case|cases|cover|covers|cable|cables|charger|adapter|stand|bag|backpack|sleeve|protector|skin|strap|holder|tempered|glass|bumper|cooler|coolers|power bank|accessory|accessories|hub|dock|mount)\b/;
  /* one or two slips of the finger ("samsng", "lptop"): the closest word the shop knows, used only when nothing matched */
  var wordsOf = null, wordsFor = null;
  function shopWords() {
    if (wordsFor === A.catalog) return wordsOf;
    wordsFor = A.catalog; wordsOf = {};
    var add = function (text, n) { String(text || '').toLowerCase().split(/[^a-z]+/).forEach(function (w) { if (w.length > 3) wordsOf[w] = (wordsOf[w] || 0) + n; if (n > 1 && w.length > 4 && /[^s]s$/.test(w)) wordsOf[w.slice(0, -1)] = (wordsOf[w.slice(0, -1)] || 0) + n; }); };
    A.catalog.products.forEach(function (p) { add(p.name, 1); });
    var brands = {}; A.catalog.products.forEach(function (p) { if (p.brand && !brands[p.brand]) { brands[p.brand] = 1; add(p.brand, 2); } });
    (A.catalog.categories || []).forEach(function (c) { add(c.name, 5); (c.subcategories || []).forEach(function (s) { add(s.name, 5); }); });
    return wordsOf;
  }
  /* letters to add, drop, change or swap to get from a to b, up to max */
  function slips(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return max + 1;
    var before = null, prev = [], i, j;
    for (j = 0; j <= b.length; j++) prev[j] = j;
    for (i = 1; i <= a.length; i++) {
      var row = [i], best = i;
      for (j = 1; j <= b.length; j++) {
        row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        if (before && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j], before[j - 2] + 1);
        if (row[j] < best) best = row[j];
      }
      if (best > max) return max + 1;
      before = prev; prev = row;
    }
    return prev[b.length];
  }
  A.fixSpelling = function (query) {
    var known = shopWords(), list = Object.keys(known), changed = false;
    var out = String(query || '').toLowerCase().split(/\s+/).map(function (w) {
      if (!/^[a-z]{4,20}$/.test(w) || STOP[w] || ALIAS[w] || known[w]) return w;
      var max = w.length > 6 ? 2 : 1, best = '', score = 99;
      list.forEach(function (k) {
        if (known[k] < 2) return;
        var d = slips(w, k, max); if (d > max) return;
        var s = d * 10 + (k[0] === w[0] ? 0 : 5) - Math.min(4, Math.log(known[k]));
        if (s < score) { score = s; best = k; }
      });
      if (best) { changed = true; return best; }
      return w;
    }).join(' ').trim();
    return changed ? out : '';
  };
  /* A.searchFixed: the corrected words when the last search needed them, or '' */
  A.searchFixed = '';
  A.search = function (query, limit) {
    A.searchFixed = '';
    var out = findProducts(query, limit), fixed;
    if (!out.length && (fixed = A.fixSpelling(query))) { out = findProducts(fixed, limit); if (out.length) A.searchFixed = fixed; }
    return out;
  };
  function findProducts(query, limit) {
    var pq = A.searchPrice(query);
    var words = pq.text.split(/\s+/).filter(function (w) { return w && !STOP[w]; });
    if (!words.length && !(pq.min || pq.max)) return [];
    var qAcc = (pq.text.match(ACCESSORY) || [])[0];
    var scored = [];
    A.catalog.products.forEach(function (p) {
      if (pq.max && !(p.price > 0 && p.price <= pq.max)) return;
      if (pq.min && !(p.price >= pq.min)) return;
      var name = p.name.toLowerCase(), brand = (p.brand || '').toLowerCase(), cat = (A.categoryName(p) + ' ' + ((A.category(p.category) || {}).name || '')).toLowerCase();
      var extra = ((p.chips || []).join(' ') + ' ' + Object.keys(p.specs || {}).map(function (k) { return p.specs[k]; }).join(' ')).toLowerCase();
      var score = 0, all = true;
      words.forEach(function (w) {
        var s = 0;
        /* a short number ("7" in "ryzen 7", "15" in "iphone 15") has to be a whole word, so it does not match 7500F or 150W */
        if (/^\d{1,2}$/.test(w)) {
          var re = new RegExp('(^|[^a-z0-9])' + w + '(?![0-9])');
          s = re.test(name) ? 9 : re.test(extra) ? 2 : 0;
          if (!s) all = false;
          score += s;
          return;
        }
        var alt = ALIAS[w] || (w.length > 3 && /s$/.test(w) && !/ss$/.test(w) ? w.slice(0, -1) : '');   // "laptops" finds "laptop"
        if (alt && name.indexOf(w) === -1 && name.indexOf(alt) !== -1) w = alt;
        if (name.indexOf(w) === 0) s = 12;
        else if (new RegExp('(^|[^a-z0-9])' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).test(name)) s = 9;
        else if (name.indexOf(w) !== -1) s = 3;   // inside another word ("phone" in "headphone") counts little
        else if (brand.indexOf(w) !== -1) s = 6;
        else if (cat.indexOf(w) !== -1 || cat.indexOf(w.replace(/s$/, '')) !== -1 || (alt && cat.indexOf(alt) !== -1)) s = 4;
        else if (extra.indexOf(w) !== -1) s = 2;
        if (!s) all = false;
        else if (s >= 6) { var at = name.indexOf(w); if (at !== -1 && at < 16) s += 2; }   // a word near the start of the name is what the product is
        score += s;
      });
      if (all && !qAcc && ACCESSORY.test(name)) score -= 6;
      /* a word that names the product's own department ("laptop", "phone", "monitor") puts that department first */
      var dept = ((A.category(p.category) || {}).name || '').toLowerCase();
      if (all && dept && words.some(function (w) { var a = ALIAS[w] || w.replace(/s$/, ''); return w.length > 2 && (dept.indexOf(w) !== -1 || dept.indexOf(a) !== -1); })) score += 6;
      if (all) scored.push([score, p]);
    });
    scored.sort(function (a, b) { return b[0] - a[0] || (b[1].rank || 0) - (a[1].rank || 0) || a[1].price - b[1].price; });
    var out = scored.map(function (x) { return x[1]; });
    return limit ? out.slice(0, limit) : out;
  }

  /* ---------- templates ---------- */
  var R = A.render = {};

  R.prices = function (p, curCls, oldCls) {
    if (p.ask) return '<span class="' + (curCls || 'price__current') + ' price-ask">Ask for price</span>';
    return A.priceSpan(curCls || 'price__current', p.price) + (A.discount(p) ? A.priceSpan(oldCls || 'price__old', p.oldPrice) : '');
  };

  R.stars = function (rating) {
    var full = Math.floor(rating), half = rating - full >= 0.5, out = '';
    for (var i = 0; i < 5; i++) out += i < full ? '<i class="fas fa-star"></i>' : (i === full && half ? '<i class="fas fa-star-half-alt"></i>' : '<i class="far fa-star"></i>');
    return out;
  };

  /* Home: "Deals of the Week" card */
  R.dealCard = function (p) {
    var d = A.discount(p), tags = (p.chips || []).slice(0, 4);
    return '<a href="' + A.productUrl(p) + '" class="deal__card" data-pid="' + p.id + '">' +
      (d ? '<div class="deal__badge">-' + d + '%</div>' : '') +
      '<div class="deal__image ' + A.mediaClass(p) + '">' + A.media(p, 400, 400) +
        (tags.length ? '<div class="deal__specs">' + tags.map(function (t) { return '<span class="spec__tag">' + A.esc(t) + '</span>'; }).join('') + '</div>' : '') +
      '</div>' +
      '<div class="deal__info"><p class="deal__category">' + A.esc(A.categoryName(p)) + '</p>' +
        '<h3 class="deal__title">' + A.esc(A.shortName(p)) + '</h3>' +
        '<div class="deal__price">' + R.prices(p) + '</div></div></a>';
  };

  /* Home: "Top Selling" card */
  R.topSellingCard = function (p) {
    var d = A.discount(p);
    return '<a href="' + A.productUrl(p) + '" class="top-selling__card" data-pid="' + p.id + '">' +
      (p.upcoming ? '<div class="top-selling__badge top-selling__badge--soon">' + (A.preorder(p) ? 'Pre-order' : p.expected ? A.esc(p.expected) : 'Soon') + '</div>' : d ? '<div class="top-selling__badge">-' + d + '%</div>' : '') +
      '<div class="top-selling__image ' + A.mediaClass(p) + '">' + A.media(p, 400, 400) + '</div>' +
      '<div class="top-selling__info"><p class="top-selling__category">' + A.esc(A.categoryName(p)) + '</p>' +
        '<h3 class="top-selling__product-title">' + A.esc(A.shortName(p)) + '</h3>' +
        '<div class="top-selling__price">' + R.prices(p) + '</div></div></a>';
  };

  /* Home: "Gaming Essentials" card */
  R.gamingCard = function (p) {
    var d = A.discount(p);
    return '<a href="' + A.productUrl(p) + '" class="gaming-product__card" data-pid="' + p.id + '">' +
      (d ? '<div class="gaming-product__badge">-' + d + '%</div>' : '') +
      '<div class="gaming-product__image ' + A.mediaClass(p) + '">' + A.media(p, 300, 300) + '</div>' +
      '<div class="gaming-product__info"><p class="gaming-product__category">' + A.esc(A.categoryName(p)) + '</p>' +
        '<h3 class="gaming-product__title">' + A.esc(A.shortName(p)) + '</h3>' +
        '<div class="gaming-product__price">' + R.prices(p) + '</div></div></a>';
  };

  /* Home: smartphone deal row */
  R.smartphoneCard = function (p) {
    var d = A.discount(p);
    return '<a href="' + A.productUrl(p) + '" class="smartphone-deal__card" data-pid="' + p.id + '">' +
      '<div class="smartphone-deal__image ' + A.mediaClass(p) + '">' + A.media(p, 200, 200) + '</div>' +
      '<div class="smartphone-deal__info"><p class="smartphone-deal__category">' + A.esc(A.categoryName(p)) + '</p>' +
        '<h3 class="smartphone-deal__title">' + A.esc(A.shortName(p)) + '</h3>' +
        '<div class="smartphone-deal__price">' + R.prices(p) + '</div>' +
        '<div class="smartphone-deal__badges">' + R.stockPill(p) + (d ? '<span class="badge-discount">-' + d + '% off</span>' : '') + '</div>' +
      '</div></a>';
  };
  R.stockPill = function (p) {
    return p.upcoming ? '<span class="badge-btn badge-btn--muted">' + (A.preorder(p) ? 'Pre-order' : 'Coming soon') + '</span>' : p.stock === 'out' ? '<span class="badge-btn badge-btn--muted">Out of stock</span>' : p.stock === 'order' ? '<span class="badge-btn badge-btn--muted">On order</span>' : '<span class="badge-btn badge-btn--primary">' + (p.stock === 'low' ? 'Few left' : 'In stock') + '</span>';
  };

  /* Home: featured sidebar row */
  R.sidebarProduct = function (p) {
    return '<a href="' + A.productUrl(p) + '" class="sidebar__product" data-pid="' + p.id + '">' +
      '<div class="sidebar__product-image ' + A.mediaClass(p) + '">' + A.media(p, 200, 200) + '</div>' +
      '<div class="sidebar__product-info"><p class="sidebar__product-category">' + A.esc(A.categoryName(p)) + '</p>' +
        '<h3 class="sidebar__product-title h4">' + A.esc(A.shortName(p)) + '</h3>' +
        '<div class="sidebar__product-price">' + R.prices(p, 'price-current', 'price-old') + '</div></div></a>';
  };

  /* Listing pages: product card (grid / list view) */
  /* What a listing card can be filtered and sorted by. The card carries these as data- attributes; on long listing pages
     the browser reads them straight from here for the cards that are not in the page yet (see pages/listing.js). */
  A.cardData = function (p) {
    var out = { pid: p.id, price: String(p.price), brand: String(p.brand), sub: String(p.subcategory), cat: String(p.category), discount: String(A.discount(p)), stock: String(p.stock),
      'new': (p.badges || []).indexOf('new') !== -1 ? '1' : '0', rank: String(p.rank || 0) };
    var f = A.facets(p);
    Object.keys(f).forEach(function (k) { out['f-' + k] = String(f[k]); });
    return out;
  };
  R.listingCard = function (p) {
    var d = A.discount(p), cat = A.category(p.category) || {};
    var icons = p.chipIcons || cat.chipIcons || [];
    var badges = (p.offer ? '<span class="badge badge-offer">' + A.esc(p.offer) + '</span>' : '') +
      (p.badges || []).slice(0, p.offer || (p.gifts || []).length ? 1 : 6).map(function (b) { var def = BADGES[b]; return def ? '<span class="badge ' + def[0] + '">' + def[1] + '</span>' : ''; }).join('') +
      (d ? '<span class="badge badge-discount">-' + d + '%</span>' : '') + (p.upcoming ? '<span class="badge badge-soon">' + (A.preorder(p) ? 'Pre-order' : 'Coming soon') + '</span>' : p.stock === 'out' ? '<span class="badge badge-out">Sold out</span>' : '') +
      ((p.gifts || []).length ? '<span class="badge badge-gift"><i class="fas fa-gift"></i> Free gift</span>' : '');
    var emi = A.emi.from(p);
    var chips = (p.chips || []).slice(0, 3).map(function (c, i) { return '<span>' + (icons[i] ? '<i class="fas ' + icons[i] + '"></i> ' : '') + A.esc(c) + '</span>'; }).join('');
    var cd = A.cardData(p), data = '';
    Object.keys(cd).forEach(function (k) { data += ' data-' + k + '="' + A.esc(cd[k]) + '"'; });
    return '<div class="product-card"' + data + '>' +
      '<div class="product-image ' + A.mediaClass(p) + '">' +
        '<a href="' + A.productUrl(p) + '" class="product-image__link" tabindex="-1" aria-hidden="true">' + A.media(p, 400, 300) + '</a>' +
        (badges ? '<div class="product-badges">' + badges + '</div>' : '') +
        '<div class="product-actions">' +
          '<button type="button" class="action-btn" data-action="wishlist" data-pid="' + p.id + '" title="Add to Wishlist" aria-label="Add to wishlist"><i class="far fa-heart"></i></button>' +
          '<button type="button" class="action-btn" data-action="quickview" data-pid="' + p.id + '" title="Quick View" aria-label="Quick view"><i class="fas fa-eye"></i></button>' +
          '<button type="button" class="action-btn" data-action="compare" data-pid="' + p.id + '" title="Compare" aria-label="Compare"><i class="fas fa-exchange-alt"></i></button>' +
        '</div>' +
      '</div>' +
      '<div class="product-content">' +
        '<div class="product-category">' + A.esc(p.brand) + '</div>' +
        '<h3 class="product-title"><a href="' + A.productUrl(p) + '">' + A.esc(p.name) + '</a></h3>' +
        (chips ? '<div class="product-specs">' + chips + '</div>' : '') +
        '<div class="product-price">' + R.prices(p, 'price-current', 'price-original') + '</div>' +
        (emi ? '<div class="product-emi">EMI from <strong data-price="' + emi.quote.monthly + '">' + A.money(emi.quote.monthly, 'NPR') + '</strong>/month</div>' : '') +
        A.dealLine(p) +
        (p.offers && !p.upcoming ? '<div class="product-seller"><i class="fas fa-store"></i> ' + A.esc(A.sellerName(p.seller)) + (p.offers.length > 1 ? ' &middot; best of ' + p.offers.length + ' stores' : '') + '</div>' : '') +
        (p.upcoming && !A.preorder(p) ? '<a class="product-card__cart product-card__cart--soon" href="' + A.productUrl(p) + '#notify"><i class="fas fa-bell"></i> ' + (p.expected ? 'Expected ' + A.esc(p.expected) : 'Tell me when it arrives') + '</a>' :
        '<button type="button" class="product-card__cart" data-action="add-to-cart" data-pid="' + p.id + '"' + (p.seller ? ' data-seller="' + A.esc(p.seller) + '"' : '') + (p.stock === 'out' && !p.ask ? ' disabled' : '') + '><i class="fas ' + (p.ask ? 'fa-comment-dollar' : 'fa-shopping-cart') + '"></i> ' + (p.ask ? 'Ask for price' : p.stock === 'out' ? 'Sold out' : A.preorder(p) ? 'Pre-order' : 'Add to Cart') + '</button>') +
      '</div></div>';
  };

  /* Product page: related / recently viewed card */
  R.miniCard = function (p) {
    var d = A.discount(p);
    return '<div class="product-card" data-pid="' + p.id + '">' +
      '<div class="product-card__image ' + A.mediaClass(p) + '">' +
        '<a href="' + A.productUrl(p) + '" tabindex="-1" aria-hidden="true">' + A.media(p, 400, 300) + '</a>' +
        (d ? '<span class="badge-discount">' + d + '% OFF</span>' : '') +
        '<button class="btn-wishlist" type="button" data-action="wishlist" data-pid="' + p.id + '" aria-label="Add to wishlist"><i class="far fa-heart"></i></button>' +
      '</div>' +
      '<div class="product-card__content">' +
        '<h4 class="h5"><a href="' + A.productUrl(p) + '">' + A.esc(A.shortName(p)) + '</a></h4>' +
        ((p.chips || []).length ? '<p class="product-specs">' + p.chips.slice(0, 3).map(A.esc).join(' • ') + '</p>' : '') +
        '<div class="product-price">' + R.prices(p, 'current-price', 'original-price') + '</div>' +
      '</div></div>';
  };

  /* Search overlay result */
  R.searchResult = function (p) {
    return '<a href="' + A.productUrl(p) + '" class="result-card">' +
      '<span class="result-image ' + A.mediaClass(p) + '">' + A.media(p, 160, 160) + '</span>' +
      '<div class="result-content"><h4 class="result-title">' + A.esc(A.shortName(p)) + '</h4>' +
      (p.ask ? '<div class="result-price">Ask for price</div>' : '<div class="result-price" data-price="' + p.price + '">' + A.money(p.price, 'NPR') + '</div>') +
      '<div class="result-rating"><span class="count">' + A.esc(p.brand) + ' · ' + A.esc(A.categoryName(p)) + '</span></div></div></a>';
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = A;
})(typeof window !== 'undefined' ? window : globalThis);
