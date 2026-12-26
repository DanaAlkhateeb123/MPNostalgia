/* Seller listings are loaded and mutated through the API. */
(function () {
    'use strict';
    var auth = window.NostalgiaAuth;
    if (!auth) return;
    auth.ready.then(function (user) {
    if (!user) { document.getElementById('page-gate').hidden = false; return; }
    document.getElementById('page-app').hidden = false;

    var NC = window.NC, fmt = NC.fmt, C = NC.colors;
    var resubmitDialog = document.getElementById('listing-resubmit-dialog');
    var resubmitForm = document.getElementById('listing-resubmit-form');
    var resubmitImage = document.getElementById('resubmit-image');
    var resubmitRecordId = null;
    function $(id) { return document.getElementById(id); }
    function sum(a) { return a.reduce(function (x, y) { return x + y; }, 0); }
    function toast(m) { var t = document.createElement('div'); t.className = 'd-toast'; t.textContent = m; $('toasts').appendChild(t); setTimeout(function () { t.classList.add('is-out'); setTimeout(function () { t.remove(); }, 320); }, 2800); }
    var ICON = {
        eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
        heart: '<path d="M20.8 8.8c0 5.2-8.8 10.2-8.8 10.2S3.2 14 3.2 8.8A4.7 4.7 0 0 1 12 6.4a4.7 4.7 0 0 1 8.8 2.4Z"/>',
        box: '<path d="M4 7.5 12 3l8 4.5v9L12 21l-8-4.5z"/><path d="m4.5 7.7 7.5 4.2 7.5-4.2M12 12v9"/>',
        gavel: '<path d="m13 4 7 7M9 8l7 7M4 20l7-7M10.5 3.5l4 4-5 5-4-4zM14 11l4 4-3 3-4-4z"/>',
        bag: '<path d="M5 8h14l-1 12H6zM9 8V6a3 3 0 0 1 6 0v2"/>', trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5"/>',
        money: '<circle cx="12" cy="12" r="9"/><path d="M12 6.5v11M9.3 9.6c0-1 1.1-1.6 2.7-1.6s2.7.6 2.7 1.7c0 2.2-5.4 1.1-5.4 3.5 0 1.1 1.1 1.8 2.7 1.8s2.7-.7 2.7-1.7"/>'
    };
    function svg(n) { return '<svg viewBox="0 0 24 24" aria-hidden="true">' + ICON[n] + '</svg>'; }

    var LIST = [];
    function mapListings(rows) {
        return (Array.isArray(rows) ? rows : rows && rows.items || []).map(function (item) {
            var status = String(item.status || 'draft').toLowerCase();
            var created = item.createdAt ? window.NostalgiaTime.parse(item.createdAt) : NaN;
            var publishedStatus = status === 'published';
            var auctionType = String(item.listingType || item.type || '').toLowerCase() === 'auction';
            var auctionStatus = String(item.auctionStatus || '').toLowerCase();
            var endsAt = item.endsAt ? window.NostalgiaTime.parse(item.endsAt) : 0;
            var startsAt = item.startsAt ? window.NostalgiaTime.parse(item.startsAt) : 0;
            var cardStatus = publishedStatus ? (auctionType ? (auctionStatus === 'ended' || (endsAt && endsAt <= Date.now()) ? 'ended' : auctionStatus === 'paused' ? 'paused' : startsAt > Date.now() ? 'upcoming' : 'auction') : 'active') : status;
            if (publishedStatus && item.orderStatus) cardStatus = item.orderStatus === 'Completed' ? 'sold' : 'reserved';
            return { isAuction: auctionType, orderStatus: item.orderStatus || "", hasOrder: item.hasOrder === true, canEdit: item.canEdit === true, canDelete: item.canDelete === true, id: item.id || item.listingId, t: item.title || 'Untitled listing', cat: item.categoryName || item.category || 'Other', st: cardStatus, price: Number(item.currentBid || item.price) || 0, salePrice: item.saleAmount != null ? Number(item.saleAmount) : item.finalSaleAmount != null ? Number(item.finalSaleAmount) : null, currencyCode: item.currencyCode || 'JOD', createdAt: item.createdAt || '', age: Number.isFinite(created) ? Math.max(0, Math.floor((Date.now() - created) / 86400000)) : null, bids: Number(item.bidCount || item.bids) || 0, endsAt: item.endsAt ? window.NostalgiaTime.parse(item.endsAt) : 0, views: Number(item.viewCount) || 0, saves: Number(item.favoriteCount || item.saveCount) || 0, ph: '#eee7df', icon: auctionType ? 'gavel' : 'box', image: item.imageUrl || item.image || '', reason: item.reviewReason || '', description: item.description || '', images: item.images || [], trend: Array.isArray(item.viewTrend) ? item.viewTrend : [] };
        });
    }
    function escapeHtml(value) { return String(value == null ? '' : value).replace(/[&<>"']/g, function (char) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]; }); }
    function showResubmitImage(source) {
        var host = $('resubmit-photo-preview');
        host.replaceChildren();
        if (!source) { host.textContent = 'No photo selected'; return; }
        var image = document.createElement('img'); image.src = source; image.alt = 'Listing photo preview'; host.appendChild(image);
    }
    var NAMES = { active: 'Published', auction: 'Auction', sold: 'Sold', draft: 'Draft', pending: 'Awaiting review', blocked: 'Blocked', paused: 'Auction paused', ended: 'Auction ended', upcoming: 'Scheduled', reserved: 'Reserved', rejected: 'Rejected' };
    var PILL = { active: 'success', auction: 'gold', sold: 'info', draft: 'muted', pending: 'gold', blocked: 'error', paused: 'muted', ended: 'muted', upcoming: 'gold', reserved: 'gold', rejected: 'error' };
    var state = { filter: 'all', q: '', sort: 'recent', metric: 'views' };
    function renderKpis() {
        var live = LIST.filter(function (l) { return l.st === 'active' || l.st === 'auction'; }).length, sold = LIST.filter(function (l) { return l.st === 'sold'; });
        var saleAmountsAvailable = sold.length > 0 && sold.every(function (l) { return l.salePrice !== null; });
        var list = [
            ['Live listings', live, 'box', '', LIST.filter(function (l) { return l.st === 'auction'; }).length + ' auctions'],
            ['Total views', sum(LIST.map(function (l) { return l.views; })), 'eye', '', 'On all your listings'],
            ['Saved by others', sum(LIST.map(function (l) { return l.saves; })), 'heart', '', 'People who saved your items'],
            ['Sales amount', saleAmountsAvailable ? sum(sold.map(function (l) { return l.salePrice; })) : null, 'money', '', sold.length + ' sold listings']
        ];
        $('kpi-grid').innerHTML = list.map(function (k, i) {
            return '<article class="kpi span-3" style="animation: dash-rise .7s var(--ease-out) both; animation-delay:' + i * 70 + 'ms"><div class="kpi-top"><span class="kpi-label">' + k[0] + '</span><span class="kpi-icon">' + svg(k[2]) + '</span></div><p class="kpi-value" data-k="' + i + '">0</p><div class="kpi-note">' + k[4] + '</div></article>';
        }).join('');
        list.forEach(function (k, i) { var value = document.querySelector('[data-k="' + i + '"]'); if (k[1] == null) value.textContent = '—'; else NC.countUp(value, k[1], { prefix: k[3], duration: 1200 }); });
    }

    async function renderChart() {
        $('views-chart').textContent = 'Loading performance…';
        try {
            var result = await window.NostalgiaAPI.listings.analytics({ metric: state.metric });
            var labels = result.labels || [], values = result.values || [];
            if (!labels.length || !values.length) { $('views-chart').textContent = 'No performance history is available.'; return; }
            NC.line($('views-chart'), { labels: labels, height: 270, whole: true, format: fmt.compact, tipFormat: fmt.num, label: state.metric, series: [{ name: state.metric === 'views' ? 'Views' : 'Saves', color: C[0], values: values }] });
        } catch (error) { $('views-chart').textContent = error.message || 'Performance history could not be loaded.'; }
    }

    // Price check: only fixed-price items that are on sale or awaiting review. It runs when the seller asks, a few items at a time.
    var PER_CHECK = 4, advice = {}, batch = [], checking = null, adviceError = '';
    function money(value) { return new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(value) + ' JD'; }
    function priceable() { return LIST.filter(function (l) { return !l.isAuction && (l.st === 'active' || l.st === 'pending') && l.price > 0; }); }
    function adviceText(item) {
        var found = advice[item.id];
        if (!found.enough) return ['Not enough similar items to compare yet.', ''];
        var range = found.low === found.high ? 'Similar items cost ' + money(found.low) : 'Similar items: ' + money(found.low) + ' to ' + money(found.high);
        return [range, item.price > found.high ? 'Your price is higher than similar items.' : item.price < found.low ? 'Your price is lower than similar items.' : 'Your price is in the usual range.'];
    }
    // One item when the seller picked it from the list, otherwise all of them.
    function chosen() {
        var id = $('insights-item').value;
        return priceable().filter(function (l) { return !id || String(l.id) === id; });
    }
    function renderPicker() {
        var select = $('insights-item'), before = select.value, items = priceable();
        select.innerHTML = '<option value="">All my items</option>' + items.map(function (l) { return '<option data-no-translate value="' + escapeHtml(l.id) + '">' + escapeHtml(l.t) + '</option>'; }).join('');
        select.value = items.some(function (l) { return String(l.id) === before; }) ? before : '';
        select.hidden = items.length < 2;
    }
    function renderInsights() {
        if (!checking) renderPicker();
        var items = chosen(), picked = !!$('insights-item').value || items.length === 1, done = items.filter(function (l) { return advice[l.id]; }), left = items.length - done.length, button = $('insights-check');
        // One item shows every detail. Several show in short, four at a time, so the box needs no scrolling.
        var shown = picked ? done : done.filter(function (l) { return batch.indexOf(l.id) >= 0; });
        if (!shown.length && !checking) shown = done.slice(0, PER_CHECK);
        $('insights').classList.toggle('is-short', !picked);
        var rows = shown.map(function (l) {
            var text = adviceText(l), name = '<strong data-no-translate><bdi>' + escapeHtml(l.t) + '</bdi></strong>';
            if (!picked) return '<li>' + name + '<em>' + money(l.price) + '</em>' + (text[1] ? '<b>' + text[1] + '</b>' : '<span>' + text[0] + '</span>') + '</li>';
            return '<li>' + name + '<span>Your price: ' + money(l.price) + '</span><span>' + text[0] + '</span>' + (text[1] ? '<b>' + text[1] + '</b>' : '') + '</li>';
        });
        if (checking) rows.push('<li><strong data-no-translate><bdi>' + escapeHtml(checking.t) + '</bdi></strong><span>Comparing with similar items…</span></li>');
        if (!rows.length) rows.push('<li><span>' + (items.length ? picked ? 'Press the button to compare this price with similar items.' : 'Press the button to compare your prices with similar items.' : 'You have no fixed-price listings to compare.') + '</span></li>');
        if (adviceError) rows.push('<li><span>' + escapeHtml(adviceError) + '</span></li>');
        $('insights').innerHTML = rows.join('');
        button.hidden = !left;
        button.disabled = $('insights-item').disabled = !!checking;
        button.textContent = picked ? 'Check this price' : done.length ? 'Check more items' : 'Check my prices';
    }
    $('insights-item').addEventListener('change', function () { adviceError = ''; renderInsights(); });
    $('insights-check').addEventListener('click', async function () {
        if (checking) return;
        adviceError = '';
        var next = chosen().filter(function (l) { return !advice[l.id]; }).slice(0, PER_CHECK);
        batch = next.map(function (l) { return l.id; });
        for (var i = 0; i < next.length; i++) {
            checking = next[i]; renderInsights();
            try {
                advice[checking.id] = await window.NostalgiaAPI.request('/discovery/price', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: checking.t, listingId: checking.id }) });
            } catch (error) { adviceError = error.message || 'Price comparison is not available right now.'; break; }
        }
        checking = null; renderInsights();
    });

    function renderChips() {
        var counts = { all: LIST.length }; Object.keys(NAMES).forEach(function (k) { counts[k] = LIST.filter(function (l) { return l.st === k; }).length; });
        $('l-chips').innerHTML = ['all', 'active', 'pending', 'blocked', 'paused', 'auction', 'ended', 'upcoming', 'reserved', 'sold', 'rejected', 'draft'].map(function (k) {
            return '<button class="chip" type="button" data-f="' + k + '" aria-pressed="' + (state.filter === k) + '">' + (k === 'all' ? 'All' : NAMES[k]) + '<b>' + counts[k] + '</b></button>';
        }).join('');
    }

    function timeLeft(ms) {
        if (ms <= 0) return 'Ending…';
        var s = Math.floor(ms / 1000), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), sec = s % 60, p = function (n) { return String(n).padStart(2, '0'); };
        return h ? h + 'h ' + p(m) + 'm' : p(m) + ':' + p(sec);
    }

    function renderGrid() {
        var q = state.q.toLowerCase();
        var rows = LIST.filter(function (l) { return (state.filter === 'all' || l.st === state.filter) && (!q || (l.t + l.cat).toLowerCase().indexOf(q) > -1); });
        rows.sort(function (a, b) { return state.sort === 'views' ? b.views - a.views : state.sort === 'price' ? b.price - a.price : (window.NostalgiaTime.parse(b.createdAt) || 0) - (window.NostalgiaTime.parse(a.createdAt) || 0); });
        $('list-count').textContent = rows.length + (rows.length === 1 ? ' listing' : ' listings');
        $('l-grid').innerHTML = rows.map(function (l, i) {
            return '<article class="lcard" data-id="' + escapeHtml(l.id) + '" style="--d:' + i * 55 + 'ms"><div class="lcard-img" style="--ph:' + l.ph + '">' + (l.image ? '<img src="' + escapeHtml(l.image) + '" alt="' + escapeHtml(l.t) + '">' : svg(l.icon)) + '<div class="lcard-badges"><span class="pill pill--' + (PILL[l.st] || 'muted') + '">' + (NAMES[l.st] || escapeHtml(l.st)) + '</span></div></div>' +
                '<div class="lcard-body"><div><h4 class="lcard-title">' + escapeHtml(l.t) + '</h4><small style="color:var(--color-muted)">' + escapeHtml(l.cat) + (l.age == null ? '' : ' · listed ' + l.age + 'd ago') + '</small></div>' +
                '<div class="lcard-price"><strong>' + fmt.money(l.price) + '</strong><small>' + (['auction', 'ended', 'upcoming', 'paused'].includes(l.st) ? 'Current bid' : l.st === 'sold' ? 'Sold price' : l.st === 'draft' ? 'Not published' : 'Asking price') + '</small></div>' +
                (l.st === 'auction' ? '<div class="lcard-auction"><span>' + svg('gavel').replace('<svg', '<svg width="14" height="14" style="vertical-align:-2px;fill:none;stroke:currentColor;stroke-width:1.7"') + ' <b>' + l.bids + '</b> bids</span><span class="timer" data-end="' + l.id + '">--</span></div>' : '') +
                (l.st === 'reserved' && l.orderStatus ? '<div class="lcard-ai"><strong>Order status:</strong> ' + escapeHtml(l.orderStatus) + '</div>' : '') +
                (l.reason ? '<div class="lcard-ai"><strong>Admin feedback:</strong> ' + escapeHtml(l.reason) + '</div>' : '') +
                (l.ai ? '<div class="lcard-ai">✦ ' + l.ai + '</div>' : '') +
                '<div class="lcard-stats"><span title="Views">' + svg('eye') + fmt.num(l.views) + '</span><span title="Saves">' + svg('heart') + l.saves + '</span><div class="lcard-spark" data-sp="' + l.id + '"></div></div>' +
                '<div class="lcard-actions">' + (l.hasOrder ? '<a class="d-btn d-btn--ghost d-btn--sm" href="../user-selling/user-selling.html">View orders</a>' : l.st === 'sold' ? '<span class="d-btn d-btn--ghost d-btn--sm">Marked sold</span>' : !l.canEdit ? '<span class="d-btn d-btn--ghost d-btn--sm">Editing unavailable</span>' : l.st === 'blocked' && l.isAuction ? '<a class="d-btn d-btn--sm" href="../selling/selling.html?edit=' + encodeURIComponent(l.id) + '">Edit &amp; resubmit</a>' : l.st === 'blocked' ? '<button class="d-btn d-btn--sm" type="button" data-resubmit="' + escapeHtml(l.id) + '">Edit &amp; resubmit</button>' : l.st === 'pending' ? '<span class="d-btn d-btn--ghost d-btn--sm">Under admin review</span>' : '<a class="d-btn d-btn--ghost d-btn--sm" href="../selling/selling.html?edit=' + encodeURIComponent(l.id) + '">' + (l.st === 'draft' ? 'Finish &amp; publish' : 'Edit') + '</a>') +
                (l.canDelete ? '<button class="icon-btn" type="button" data-del="' + l.id + '" aria-label="Delete ' + escapeHtml(l.t) + '">' + svg('trash') + '</button>' : '') + '</div></div></article>';
        }).join('');
        $('l-empty').hidden = rows.length > 0;
        rows.forEach(function (l) { var c = document.querySelector('[data-sp="' + l.id + '"]'); if (c && l.trend.length) NC.spark(c, l.trend, l.st === 'sold' ? C[2] : C[0]); });
        tick();
    }
    function tick() { LIST.forEach(function (l) { var t = document.querySelector('[data-end="' + l.id + '"]'); if (!t) return; var left = l.endsAt - Date.now(); t.textContent = l.st === 'ended' ? 'Ended' : l.st === 'paused' ? 'Paused' : l.st === 'upcoming' ? 'Scheduled' : timeLeft(left); t.classList.toggle('is-soon', l.st === 'auction' && left > 0 && left < 3600000); }); }
    setInterval(tick, 1000);

    $('l-chips').addEventListener('click', function (e) { var b = e.target.closest('[data-f]'); if (!b) return; state.filter = b.dataset.f; renderChips(); renderGrid(); });
    $('l-search').addEventListener('input', function (e) { state.q = e.target.value.trim(); renderGrid(); });
    $('l-sort').addEventListener('change', function (e) { state.sort = e.target.value; renderGrid(); });
    $('metric-seg').addEventListener('click', function (e) {
        var b = e.target.closest('[data-metric]'); if (!b || b.dataset.metric === state.metric) return;
        state.metric = b.dataset.metric; $('metric-title').textContent = state.metric === 'views' ? 'Views on your listings' : 'Saves on your listings'; $('metric-seg').querySelectorAll('button').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); }); renderChart();
    });
    $('l-grid').addEventListener('click', async function (e) {
        var del = e.target.closest('[data-del]'), resubmit = e.target.closest('[data-resubmit]');
        if (!del && !resubmit) return;
        if (resubmit) {
            var target = LIST.find(function (entry) { return String(entry.id) === String(resubmit.dataset.resubmit); });
            if (!target) return;
            resubmitRecordId = target.id;
            $('resubmit-item-title').textContent = target.t || 'Untitled listing';
            $('resubmit-description').value = target.description || '';
            resubmitImage.value = '';
            showResubmitImage(target.image || '');
            resubmitDialog.showModal();
            return;
        }
        var id = del.dataset.del, item = LIST.filter(function (l) { return String(l.id) === String(id); })[0], card = del.closest('.lcard');
        if (!item) return;
        if (del && !await window.NostalgiaDialogs.confirm('Delete “' + item.t + '”? This action cannot be undone.', { title: 'Delete this listing?', confirmText: 'Delete listing', cancelText: 'Keep listing', tone: 'danger' })) return;
        try {
            await window.NostalgiaAPI.listings.remove(id); LIST.splice(LIST.indexOf(item), 1); toast('Listing deleted'); renderInsights();
            card.classList.add('is-leaving'); renderKpis(); renderChips(); renderGrid();
        } catch (error) { toast(error.message || 'Could not update this listing.'); }
    });

    document.querySelectorAll('[data-resubmit-close]').forEach(function (button) { button.addEventListener('click', function () { resubmitDialog.close(); }); });
    resubmitDialog.addEventListener('click', function (event) { if (event.target === resubmitDialog) resubmitDialog.close(); });
    resubmitImage.addEventListener('change', function () {
        var file = resubmitImage.files && resubmitImage.files[0];
        if (file && file.type.indexOf('image/') === 0) showResubmitImage(URL.createObjectURL(file));
        else if (file) { resubmitImage.value = ''; toast('Choose an image file.'); }
    });
    resubmitForm.addEventListener('submit', async function (event) {
        event.preventDefault();
        if (!resubmitRecordId) return;
        var file = resubmitImage.files && resubmitImage.files[0];
        var submit = resubmitForm.querySelector('[type="submit"]');
        submit.disabled = true;
        try {
            await window.NostalgiaAPI.listings.updateWithImages(resubmitRecordId, { description: $('resubmit-description').value.trim(), status: 'Pending' }, file ? [file] : []);
            resubmitDialog.close(); toast('Your updated listing was sent for review.');
            window.setTimeout(function () { window.location.reload(); }, 450);
        } catch (error) { toast(error.message || 'Could not resubmit this listing.'); }
        finally { submit.disabled = false; }
    });

    window.NostalgiaAPI.listings.mine().then(function (rows) { LIST = mapListings(rows); renderKpis(); renderChart(); renderInsights(); renderChips(); renderGrid(); })
        .catch(function (error) { toast(error.message || 'Could not load your listings.'); renderKpis(); renderChart(); renderInsights(); renderChips(); renderGrid(); });
    });
})();
