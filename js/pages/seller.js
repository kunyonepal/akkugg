/* "My store": the panel of a marketplace store. Orders, prices, own products, statement, store profile.
   Everything is checked again by the server (server/lib/market.mjs); this page only draws it. */
(function () {
  'use strict';
  var A = window.Akku, $ = A.$, $$ = A.$$, esc = A.esc;
  var money = function (n) { return A.money(n, 'NPR'); };
  var day = function (iso) { var d = new Date(iso); return isNaN(d) ? '' : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }); };
  var STATUS = { placed: 'New', confirmed: 'Confirmed', packed: 'Packed', shipped: 'On the way', delivered: 'Delivered', cancelled: 'Cancelled' };
  var NEXT = { confirmed: 'Confirm order', packed: 'Mark packed', shipped: 'Mark sent out', delivered: 'Mark delivered' };
  var state = null, tab = 'orders', found = [], photos = [];

  function boot() {
    var app = $('[data-seller-app]');
    if (!app) return;
    var status = $('[data-seller-status]', app), body = $('[data-seller-body]', app);
    var say = function (html) { status.hidden = false; status.innerHTML = html; body.hidden = true; };

    function load() {
      return A.api('GET', 'seller').then(function (r) { state = r; draw(); }, function (err) {
        if (err.status === 401) say('<a class="btn btn-primary" href="' + A.root + 'login.html?next=seller.html">Sign in to open My store</a>');
        else if (err.status === 404) say('This account has no store yet. <a href="' + A.root + 'sell.html#apply">Open your store</a>.');
        else say(esc(err.message));
      });
    }

    function draw() {
      var s = state.seller;
      $('h1', app).textContent = s.name;
      if (s.status !== 'active') {
        say(s.status === 'pending' ? '<strong>Your store is waiting for approval.</strong> We are checking the details you sent and will message you. You can correct them below.'
          : s.status === 'paused' ? '<strong>Your store is paused.</strong> Its products are hidden for now. Please contact us.'
          : '<strong>We could not approve this store.</strong> ' + esc(s.reason || '') + ' <a href="' + A.root + 'contact-us.html">Contact us</a> if you have questions.');
        body.hidden = false; body.innerHTML = '<div class="akku-seller__panel">' + profileForm() + '</div>';
        return;
      }
      status.hidden = true; body.hidden = false;
      var open = state.orders.filter(function (o) { return o.nextStatus; }).length, st = state.statement;
      var tabs = [['orders', 'Orders', open], ['products', 'Products and prices', state.offers.length], ['add', 'Add a product'], ['statement', 'Statement'], ['profile', 'Store profile']];
      body.innerHTML =
        '<div class="akku-seller__stats">' +
          stat('Orders to handle', open) + stat('Products on sale', state.offers.filter(function (o) { return o.status === 'active' && o.productStatus === 'active' && o.stock > 0; }).length) +
          stat('Delivered sales', money(st.sales)) + (st.balance ? stat(st.balance > 0 ? A.site.brand.name + ' owes you' : 'You owe ' + A.site.brand.name, money(Math.abs(st.balance))) : stat('Balance with ' + A.site.brand.name, 'Settled')) +
        '</div>' +
        '<div class="akku-seller__tabs" role="tablist">' + tabs.map(function (t) { return '<button type="button" role="tab" data-tab="' + t[0] + '" aria-selected="' + (t[0] === tab) + '" class="' + (t[0] === tab ? 'is-active' : '') + '">' + t[1] + (t[2] ? ' <span>' + t[2] + '</span>' : '') + '</button>'; }).join('') + '</div>' +
        '<div class="akku-seller__panel" data-panel="' + tab + '">' + ({ orders: ordersTab, products: productsTab, add: addTab, statement: statementTab, profile: profileForm })[tab]() + '</div>';
      A.refresh(body);
    }
    var stat = function (label, value) { return '<div><small>' + esc(label) + '</small><strong>' + value + '</strong></div>'; };
    var input = function (name, label, value, attrs, hint) { return '<div class="form-group"><label for="sf-' + name + '">' + label + '</label><input id="sf-' + name + '" name="' + name + '" value="' + esc(value === undefined || value === null ? '' : value) + '" ' + (attrs || 'type="text"') + '>' + (hint ? '<small class="akku-muted">' + hint + '</small>' : '') + '<span class="error-message"></span></div>'; };

    /* ---------- orders ---------- */
    function ordersTab() {
      if (!state.orders.length) return '<p class="akku-muted">No orders yet. When a customer orders from your store you get a message, and the order shows here.</p>';
      return state.orders.map(function (o) {
        var c = o.customer || {}, own = o.deliver === 'seller';
        var next = o.nextStatus ? (o.nextStatus === 'packed' && !own ? 'Ready to hand over' : NEXT[o.nextStatus]) : '';
        return '<article class="akku-seller-order" data-order="' + esc(o.id) + '">' +
          '<header><strong>' + esc(o.id) + '</strong><span class="akku-seller-badge is-' + o.status + '">' + (STATUS[o.status] || o.status) + '</span><time datetime="' + esc(o.createdAt) + '">' + esc(day(o.createdAt)) + '</time></header>' +
          '<ul>' + o.items.map(function (i) { return '<li>' + i.qty + ' &times; ' + esc(i.name) + ' <span>' + money(i.total) + '</span></li>'; }).join('') + '</ul>' +
          '<p class="akku-seller-order__sum">Items ' + money(o.subtotal) + (o.fee ? ' &middot; delivery ' + money(o.fee) : '') + ' &middot; <strong>total ' + money(o.total) + '</strong> &middot; commission ' + money(o.commission) + '</p>' +
          '<p class="akku-seller-order__pay">' + (o.status === 'cancelled' ? '<i class="fas fa-ban"></i> Cancelled: nothing to collect.' : o.collect === 'seller' ? '<i class="fas fa-money-bill-wave"></i> ' + (o.status === 'delivered' ? 'You collected ' + money(o.total) + ' in cash.' : 'Collect ' + money(o.total) + ' in cash from the customer.')
            : '<i class="fas fa-wallet"></i> ' + esc(A.site.brand.name) + ' takes the payment (' + esc(o.paymentName || '') + ').') + '</p>' +
          (own ? '<p class="akku-seller-order__to"><i class="fas fa-map-marker-alt"></i> <strong>' + esc(c.name || '') + '</strong>, <a href="tel:' + esc(c.phone || '') + '">' + esc(c.phone || '') + '</a><br>' + esc([c.street, c.city, c.province].filter(Boolean).join(', ')) + (c.landmark ? ' (near ' + esc(c.landmark) + ')' : '') + (o.area ? '<br>' + esc(o.area) : '') + (o.note ? '<br>Note: ' + esc(o.note) : '') + '</p>'
            : '<p class="akku-seller-order__to"><i class="fas fa-truck"></i> ' + esc(A.site.brand.name) + ' delivers this order' + (c.city ? ' to ' + esc(c.city) : '') + '. Pack it and hand it over.</p>') +
          (next || o.canCancel ? '<footer>' + (next ? '<button type="button" class="btn btn-primary" data-next="' + o.nextStatus + '">' + next + '</button>' : '') +
            (o.canCancel ? '<button type="button" class="btn btn-secondary" data-cancel-open>Cannot supply</button><span class="akku-seller-order__cancel" hidden><input type="text" maxlength="200" placeholder="Why? (the customer is told)" aria-label="Why you cannot supply this order"><button type="button" class="btn btn-secondary" data-cancel>Cancel order</button></span>' : '') + '</footer>' : '') +
          '</article>';
      }).join('');
    }

    /* ---------- products and prices ---------- */
    function offerRow(o) {
      var note = o.pending ? '<span class="akku-seller-badge is-pending">Waiting for approval</span>' : o.productStatus !== 'active' ? '<span class="akku-seller-badge is-cancelled">Not on the site</span>' : o.status === 'paused' ? '<span class="akku-seller-badge is-pending">Paused</span>' : o.stock <= 0 ? '<span class="akku-seller-badge is-cancelled">Out of stock</span>' : '<span class="akku-seller-badge is-delivered">On sale</span>';
      return '<tr data-offer="' + esc(o.productId) + '">' +
        '<td class="akku-seller-prod">' + (o.image ? '<img src="' + esc(/^https?:/.test(o.image) ? o.image : A.root + o.image) + '" alt="" width="48" height="48" loading="lazy">' : '') + '<span>' + (o.productStatus === 'active' ? '<a href="' + A.root + 'product/' + esc(o.productId) + '.html">' + esc(o.name) + '</a>' : esc(o.name)) + '<br>' + note + (o.own ? ' <small class="akku-muted">Your own product</small>' : '') + '</span></td>' +
        '<td><input type="number" name="price" min="1" value="' + o.price + '" aria-label="Your price for ' + esc(o.name) + '"></td>' +
        '<td><input type="number" name="oldPrice" min="0" value="' + (o.oldPrice || '') + '" placeholder="-" aria-label="Price before discount"></td>' +
        '<td><input type="number" name="stock" min="0" max="9999" value="' + o.stock + '" aria-label="Stock"></td>' +
        '<td><input type="text" name="warranty" maxlength="80" value="' + esc(o.warranty) + '" placeholder="e.g. 1 year" aria-label="Warranty"></td>' +
        '<td class="akku-seller-acts"><button type="button" class="btn btn-primary" data-save>Save</button><button type="button" class="btn btn-secondary" data-pause>' + (o.status === 'paused' ? 'Resume' : 'Pause') + '</button>' + (o.own ? '' : '<button type="button" class="btn btn-secondary" data-remove aria-label="Remove ' + esc(o.name) + '"><i class="fas fa-trash-alt"></i></button>') + '</td></tr>';
    }
    function productsTab() {
      return '<div class="akku-seller-find"><label for="sellerFind">Sell a product that is already on ' + esc(A.site.brand.name) + '</label><div><input id="sellerFind" type="search" placeholder="Search by name or brand" autocomplete="off"><button type="button" class="btn btn-secondary" data-find>Search</button></div><div data-found>' + foundList() + '</div></div>' +
        (state.offers.length ? '<div class="akku-table-wrap"><table class="akku-table akku-seller-offers"><thead><tr><th scope="col">Product</th><th scope="col">Your price (Rs.)</th><th scope="col">Before discount</th><th scope="col">Stock</th><th scope="col">Warranty</th><th scope="col"></th></tr></thead><tbody>' + state.offers.map(offerRow).join('') + '</tbody></table></div>'
          : '<p class="akku-muted">You have no products yet. Search above to add your price to a product, or add your own product.</p>');
    }
    function foundList() {
      return found.map(function (p) {
        return '<div class="akku-seller-found" data-found-id="' + esc(p.id) + '"><span>' + esc(p.name) + '<small class="akku-muted"> ' + esc(A.site.brand.name) + ' price ' + money(p.price) + '</small></span>' +
          (p.listed ? '<em>Already in your list</em>' : '<input type="number" name="price" min="1" placeholder="Your price" aria-label="Your price for ' + esc(p.name) + '"><input type="number" name="stock" min="0" max="9999" placeholder="Stock" aria-label="Stock of ' + esc(p.name) + '"><button type="button" class="btn btn-primary" data-add-offer>Add</button>') + '</div>';
      }).join('');
    }

    /* ---------- add an own product ---------- */
    function addTab() {
      var cats = state.categories;
      return '<form class="akku-form" data-product-form novalidate>' +
        '<p class="akku-muted">A product that is not on ' + esc(A.site.brand.name) + ' yet. We check each new product before it shows; you get a message when it is live.</p>' +
        '<div class="akku-form__grid">' + input('name', 'Product name', '', 'type="text" maxlength="120" required', 'Brand, model and the main detail, for example "Fantech Aria XD7 Wireless Mouse"') + input('brand', 'Brand', '', 'type="text" maxlength="40"') +
          '<div class="form-group"><label for="sf-category">Category</label><select id="sf-category" name="category" required><option value="">Choose</option>' + cats.map(function (c) { return '<option value="' + esc(c.id) + '">' + esc(c.name) + ' (commission ' + state.rates[c.id] + '%)</option>'; }).join('') + '</select><span class="error-message"></span></div>' +
          '<div class="form-group"><label for="sf-subcategory">Type</label><select id="sf-subcategory" name="subcategory"><option value="">-</option></select></div>' +
          input('price', 'Your price (Rs.)', '', 'type="number" min="1" required') + input('oldPrice', 'Price before discount (optional)', '', 'type="number" min="0"') +
          input('stock', 'Stock', '', 'type="number" min="0" max="9999" required') + input('warranty', 'Warranty', '', 'type="text" maxlength="80" placeholder="e.g. 1 year from the importer"') +
          '<div class="form-group"><label for="sf-condition">Condition</label><select id="sf-condition" name="condition"><option value="new">New</option><option value="refurbished">Refurbished</option><option value="used">Used</option></select></div>' +
          input('tagline', 'One-line summary (optional)', '', 'type="text" maxlength="120"') +
        '</div>' +
        '<div class="form-group"><label for="sf-description">Description</label><textarea id="sf-description" name="description" rows="5" maxlength="3000" required></textarea><span class="error-message"></span></div>' +
        '<div class="form-group"><label for="sf-specs">Specifications, one per line as "Name: value"</label><textarea id="sf-specs" name="specs" rows="5" placeholder="Sensor: PixArt 3395&#10;Weight: 53 g"></textarea></div>' +
        '<div class="form-group"><label for="sf-photos">Photos (up to 6; JPEG, PNG or WebP)</label><input id="sf-photos" name="images" type="file" accept="image/jpeg,image/png,image/webp" multiple><div class="akku-seller-photos" data-photos>' + photoList() + '</div><span class="error-message"></span></div>' +
        '<button type="submit" class="btn btn-primary"><i class="fas fa-paper-plane"></i> Send for approval</button></form>';
    }
    function photoList() { return photos.map(function (p, i) { return '<span><img src="' + A.root + esc(p) + '" alt="Photo ' + (i + 1) + '" width="72" height="72"><button type="button" data-photo-remove="' + i + '" aria-label="Remove photo ' + (i + 1) + '">&times;</button></span>'; }).join(''); }

    /* ---------- statement ---------- */
    function statementTab() {
      var st = state.statement, s = state.seller, name = esc(A.site.brand.name);
      return '<p class="akku-seller-balance">' + (st.balance > 0 ? name + ' owes you <strong>' + money(st.balance) + '</strong>' : st.balance < 0 ? 'You owe ' + name + ' <strong>' + money(-st.balance) + '</strong>' : 'Nothing is owed either way.') + '</p>' +
        '<p class="akku-muted">' + (s.deliver === 'seller' ? 'When you deliver a cash-on-delivery order you keep the cash and owe ' + name + ' the commission. ' + (s.pay === 'seller' ? '' : 'When the customer pays ' + name + ' online, ' + name + ' owes you the item price minus the commission, plus the delivery charge. ')
          : name + ' delivers your orders and takes the payment, and owes you the item price minus the commission. ') +
          ' An order counts once it is delivered. ' + (st.openOrders ? st.openOrders + ' ' + (st.openOrders === 1 ? 'order is' : 'orders are') + ' not delivered yet.' : '') + '</p>' +
        (st.rows.length ? '<div class="akku-table-wrap"><table class="akku-table"><thead><tr><th scope="col">Date</th><th scope="col">What</th><th scope="col">Details</th><th scope="col">Amount</th></tr></thead><tbody>' +
          st.rows.map(function (r) {
            var what = r.kind === 'order' ? 'Order ' + esc(r.ref) : r.kind === 'payout' ? 'Paid to you' : r.kind === 'received' ? 'Paid by you' : 'Correction';
            return '<tr><td>' + esc(day(r.at)) + '</td><td>' + what + '</td><td>' + esc(r.note || '') + '</td><td class="' + (r.amount < 0 ? 'is-minus' : 'is-plus') + '">' + (r.amount < 0 ? '&minus; ' : '+ ') + money(Math.abs(r.amount)) + '</td></tr>';
          }).join('') + '</tbody></table></div><p class="akku-muted">+ is in your favour, &minus; is in ' + name + '\'s favour.</p>' : '<p class="akku-muted">No delivered orders or payments yet.</p>');
    }

    /* ---------- store profile ---------- */
    function profileForm() {
      var s = state.seller;
      return '<form class="akku-form" data-profile-form novalidate>' +
        (s.status === 'active' ? '<p class="akku-seller-terms"><i class="fas fa-info-circle"></i> Commission: <strong>' + state.defaultRate + '%</strong> of the item price on delivered orders' + (Object.keys(state.rates).some(function (k) { return state.rates[k] !== state.defaultRate; }) ? ' (some categories differ)' : '') + '. ' +
          'Delivery: <strong>' + (s.deliver === 'seller' ? 'you deliver' : esc(A.site.brand.name) + ' delivers') + '</strong>. Payment: <strong>' + (s.pay === 'seller' ? 'cash on delivery only, collected by you' : s.deliver === 'seller' ? 'online to ' + esc(A.site.brand.name) + ', or cash on delivery collected by you' : 'every method, collected by ' + esc(A.site.brand.name)) + '</strong>. Ask us to change these. <a href="' + A.root + 'store/' + esc(s.id) + '.html">See your store page</a></p>' : '') +
        '<div class="akku-form__grid">' + input('contact', 'Contact person', s.contact, 'type="text" maxlength="80"') + input('phone', 'Phone (shown on your store page)', s.phone, 'type="tel" maxlength="15" required') +
          input('address', 'Address of the store', s.address, 'type="text" maxlength="160" required') + input('city', 'City', s.city, 'type="text" maxlength="60" required') +
          input('pan', 'PAN / VAT number', s.pan, 'type="text" maxlength="9" inputmode="numeric"') + input('regNo', 'Business registration number', s.regNo, 'type="text" maxlength="40"') + '</div>' +
        '<div class="form-group"><label for="sf-about">About the store</label><textarea id="sf-about" name="about" rows="3" maxlength="600">' + esc(s.about) + '</textarea></div>' +
        '<div class="form-group"><label for="sf-payoutNote">How we should pay you (bank and account name, or a wallet)</label><textarea id="sf-payoutNote" name="payoutNote" rows="2" maxlength="300">' + esc(s.payoutNote) + '</textarea><small class="akku-muted">Only ' + esc(A.site.brand.name) + ' staff see this.</small></div>' +
        '<div class="form-group"><label for="sf-logo">Store logo (square works best)</label><input id="sf-logo" type="file" accept="image/jpeg,image/png,image/webp" data-logo><div class="akku-seller-photos" data-logo-preview>' + (s.logo ? '<span><img src="' + A.root + esc(s.logo) + '" alt="Store logo" width="72" height="72"></span>' : '') + '</div><input type="hidden" name="logo" value="' + esc(s.logo) + '"></div>' +
        '<button type="submit" class="btn btn-primary">Save store profile</button></form>';
    }

    /* ---------- actions ---------- */
    function upload(file) {
      return fetch(A.root + 'api/seller/uploads', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': file.type || 'application/octet-stream' }, body: file })
        .then(function (res) { return res.json().then(function (d) { if (!res.ok) throw new Error(d.error || 'The photo could not be uploaded.'); return d.path; }); });
    }
    var fail = function (err) { A.toast(err.message, { type: 'error', duration: 7000 }); };
    var rowData = function (row) { var d = {}; $$('input', row).forEach(function (i) { if (i.name) d[i.name] = i.value; }); return d; };

    body.addEventListener('click', function (e) {
      var t = e.target.closest('button'); if (!t) return;
      if (t.hasAttribute('data-tab')) { tab = t.getAttribute('data-tab'); draw(); return; }
      var order = t.closest('[data-order]'), offer = t.closest('[data-offer]'), hit = t.closest('[data-found-id]');
      if (order && t.hasAttribute('data-next')) {
        t.disabled = true;
        A.api('POST', 'seller/orders/' + encodeURIComponent(order.getAttribute('data-order')) + '/status', { status: t.getAttribute('data-next') }).then(function () { A.toast('Order updated'); return load(); }, function (err) { t.disabled = false; fail(err); });
      } else if (order && t.hasAttribute('data-cancel-open')) { $('.akku-seller-order__cancel', order).hidden = false; $('.akku-seller-order__cancel input', order).focus(); t.hidden = true;
      } else if (order && t.hasAttribute('data-cancel')) {
        A.api('POST', 'seller/orders/' + encodeURIComponent(order.getAttribute('data-order')) + '/status', { status: 'cancelled', note: $('.akku-seller-order__cancel input', order).value }).then(function () { A.toast('Order cancelled', { type: 'info' }); return load(); }, fail);
      } else if (offer && (t.hasAttribute('data-save') || t.hasAttribute('data-pause'))) {
        var d = rowData(offer), cur = state.offers.filter(function (o) { return o.productId === offer.getAttribute('data-offer'); })[0];
        d.productId = cur.productId; d.note = cur.note;
        d.status = t.hasAttribute('data-pause') ? (cur.status === 'paused' ? 'active' : 'paused') : cur.status;
        t.disabled = true;
        A.api('PUT', 'seller/offers', d).then(function () { A.toast(t.hasAttribute('data-pause') ? (d.status === 'paused' ? 'Paused' : 'Back on sale') : 'Saved'); return load(); }, function (err) { t.disabled = false; fail(err); });
      } else if (offer && t.hasAttribute('data-remove')) {
        A.api('DELETE', 'seller/offers/' + encodeURIComponent(offer.getAttribute('data-offer'))).then(function () { A.toast('Removed from your list', { type: 'info' }); return load(); }, fail);
      } else if (t.hasAttribute('data-find')) { find();
      } else if (hit && t.hasAttribute('data-add-offer')) {
        var f = rowData(hit); f.productId = hit.getAttribute('data-found-id');
        A.api('PUT', 'seller/offers', f).then(function () { found = []; A.toast('Added to your products'); return load(); }, fail);
      } else if (t.hasAttribute('data-photo-remove')) { photos.splice(Number(t.getAttribute('data-photo-remove')), 1); $('[data-photos]', body).innerHTML = photoList(); }
    });
    function find() {
      var q = $('#sellerFind', body).value.trim();
      if (q.length < 2) { A.toast('Type at least 2 letters.', { type: 'info' }); return; }
      A.api('GET', 'seller/catalog?q=' + encodeURIComponent(q)).then(function (r) {
        found = r.products;
        $('[data-found]', body).innerHTML = found.length ? foundList() : '<p class="akku-muted">Nothing on the site matches that. You can add it as your own product.</p>';
      }, fail);
    }
    body.addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.target.id === 'sellerFind') { e.preventDefault(); find(); } });
    body.addEventListener('change', function (e) {
      var el = e.target;
      if (el.id === 'sf-category') {
        var c = state.categories.filter(function (x) { return x.id === el.value; })[0];
        $('#sf-subcategory', body).innerHTML = '<option value="">-</option>' + (c ? c.subcategories : []).map(function (s) { return '<option value="' + esc(s.id) + '">' + esc(s.name) + '</option>'; }).join('');
      } else if (el.id === 'sf-photos') {
        var files = [].slice.call(el.files || [], 0, 6 - photos.length);
        files.reduce(function (p, f) { return p.then(function () { return upload(f).then(function (path) { photos.push(path); $('[data-photos]', body).innerHTML = photoList(); }); }); }, Promise.resolve()).then(function () { el.value = ''; }, function (err) { el.value = ''; fail(err); });
      } else if (el.hasAttribute('data-logo') && el.files[0]) {
        upload(el.files[0]).then(function (path) { el.form.elements.logo.value = path; $('[data-logo-preview]', body).innerHTML = '<span><img src="' + A.root + esc(path) + '" alt="Store logo" width="72" height="72"></span>'; }, fail);
      }
    });
    body.addEventListener('submit', function (e) {
      var form = e.target; e.preventDefault();
      $$('.is-invalid', form).forEach(function (el) { el.classList.remove('is-invalid'); });
      $$('.error-message', form).forEach(function (el) { el.style.display = 'none'; });
      var d = {}; $$('input[name], select[name], textarea[name]', form).forEach(function (i) { if (i.type !== 'file') d[i.name] = i.value.trim(); });
      var btn = $('button[type="submit"]', form); btn.disabled = true;
      if (form.hasAttribute('data-profile-form')) {
        A.api('PUT', 'seller/profile', d).then(function () { A.toast('Store profile saved'); return load(); }, function (err) { btn.disabled = false; A.formErrors(form, err); });
      } else if (form.hasAttribute('data-product-form')) {
        d.images = photos.slice();
        A.api('POST', 'seller/products', d).then(function () { photos = []; tab = 'products'; A.toast('Sent for approval. We will message you when it is live.', { duration: 7000 }); return load(); },
          function (err) { btn.disabled = false; A.formErrors(form, err, { images: 'sf-photos' }); });
      }
    });

    if (!A.site.backend) { say('My store works on the live site.'); return; }
    load();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
