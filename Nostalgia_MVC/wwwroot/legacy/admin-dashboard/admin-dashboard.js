(function () {
    'use strict';
    var auth = window.NostalgiaAuth;
    if (!auth) return;
    auth.ready.then(function (user) {
    var gate = document.getElementById('admin-gate');
    var app = document.getElementById('admin-app');
    if (!auth || !auth.isAdmin()) {
        gate.hidden = false;
        if (user) {
            document.getElementById('gate-text').textContent = 'You are signed in as a regular member. The admin dashboard is only available to administrators.';
            var action = document.getElementById('gate-action');
            action.textContent = 'Back to my account';
            action.href = '../profile/profile.html';
        }
        return;
    }
    app.hidden = false;
    var NC = window.NC, fmt = NC.fmt;
    var $ = function (id) { return document.getElementById(id); };
    var range = '30d', metric = 'gmv', snapshot = null, queue = [], auctions = [];
    var statusClass = { 'awaiting payment': 'warning', 'order confirmed': 'info', preparing: 'warning', 'courier assigned': 'info', 'picked up': 'gold', 'out for delivery': 'gold', delivered: 'success', completed: 'success', cancelled: 'error' };
    var categoryColors = ['#8E3B46', '#C9952B', '#3B6FB6', '#D9774A', '#00857A'];
    // Told from the administrator's side; the stored sentences speak to the buyer.
    var steps = { 'Order Confirmed': 'New order placed', 'Awaiting Payment': 'Waiting for the payment', 'Preparing': 'The seller is preparing the item', 'Pickup Scheduled': 'The seller added a pickup address', 'Courier Assigned': 'A courier took the delivery', 'Pickup In Progress': 'The courier reached the seller', 'Picked Up': 'The courier collected the item', 'Out for Delivery': 'The item is on its way to the buyer', 'Delivered Awaiting Buyer': 'The item was delivered', 'Delivered': 'The item was delivered', 'Delivery Confirmed': 'The buyer confirmed receiving it', 'Cancelled': 'The order was cancelled' };
    function esc(value) { return String(value == null ? '' : value).replace(/[&<>"']/g, function (c) { return { '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]; }); }
    function arr(value) { return Array.isArray(value) ? value : value && (value.items || value.results) || []; }
    function money(value) { return Number(value || 0).toLocaleString('en-US', { maximumFractionDigits: 2 }) + ' JD'; }
    function photo(source, size) {
        if (!source) return '<span class="' + size + '"></span>';
        var url = /^(https?:|data:image\/|\/)/i.test(source) ? source : '/legacy/assets/images/' + source;
        return '<span class="' + size + '"><img src="' + esc(url) + '" alt="" loading="lazy" data-photo></span>';
    }
    function toast(message) { var node = document.createElement('div'); node.className = 'd-toast'; node.textContent = message; $('toasts').appendChild(node); setTimeout(function () { node.classList.add('is-out'); setTimeout(function () { node.remove(); }, 320); }, 2600); }
    function setText(id, value) { var node = $(id); if (node) node.textContent = value == null ? '—' : String(value); }
    function renderKpis() {
        var rows = [
            ['Total sales', snapshot.grossSales, money, 'Gross merchandise value'],
            ['Platform revenue', snapshot.platformRevenue, money, 'Commission from completed orders'],
            ['Completed orders', snapshot.completedOrders, fmt.num, 'Selected period'],
            ['Active members', snapshot.activeMembers, fmt.num, 'Current accounts'],
            ['New listings', snapshot.newListings, fmt.num, 'Selected period'],
            ['Live auctions', snapshot.liveAuctions, fmt.num, 'Currently active'],
            ['Completion rate', snapshot.conversionRate, function (v) { return Number(v || 0).toFixed(1) + '%'; }, 'Orders that were completed'],
            ['Average order value', snapshot.averageOrderValue, money, 'Completed orders']
        ];
        $('kpi-grid').innerHTML = rows.map(function (row, index) {
            return '<article class="kpi span-3"><div class="kpi-top"><span class="kpi-label">' + esc(row[0]) + '</span></div><p class="kpi-value">' + esc(row[2](row[1])) + '</p><div class="kpi-note">' + esc(row[3]) + '</div></article>';
        }).join('');
    }
    function total(values) { return values.reduce(function (a, b) { return a + Number(b || 0); }, 0); }
    function renderPerformance() {
        var period = snapshot.periods && snapshot.periods[range];
        var labels = period && period.labels || [], current = period && period.sales || [], previous = period && period.previousSales || [], orders = period && period.orders || [];
        if (!labels.length || !current.length) { $('perf-chart').textContent = 'No report data is available for this period.'; $('perf-table').textContent = ''; return; }
        var members = period.newMembers || [];
        var previousMembers = period.previousNewMembers || [];
        var values = metric === 'orders' ? orders : metric === 'users' ? members : current;
        var previousValues = metric === 'orders' ? (period.previousOrders || []) : metric === 'users' ? previousMembers : previous;
        var label = metric === 'orders' ? 'Orders' : metric === 'users' ? 'New members' : 'Sales';
        $('perf-legend').innerHTML = '<span class="perf-key"><i></i><span>This period</span> <b>' + esc(metric === 'gmv' ? money(total(values)) : fmt.num(total(values))) + '</b></span><span class="perf-key perf-key--before"><i></i><span>Previous period</span> <b>' + esc(metric === 'gmv' ? money(total(previousValues)) : fmt.num(total(previousValues))) + '</b></span>';
        $('perf-sub').textContent = 'Compared with the previous period';
        var isMoney = metric === 'gmv';
        NC.line($('perf-chart'), { labels: labels, height: 310, format: isMoney ? fmt.moneyCompact : fmt.compact, tipFormat: isMoney ? fmt.money : fmt.num, label: label + ' over time', series: [{ name: 'This period', color: '#8E3B46', values: values }, { name: 'Previous period', color: '#a99a93', values: previousValues, dashed: true }] });
        $('perf-table').innerHTML = '<table class="dtable"><thead><tr><th>Date</th><th>This period</th><th>Previous</th></tr></thead><tbody>' + labels.map(function (day, i) { return '<tr><td>' + esc(day) + '</td><td>' + esc(values[i]) + '</td><td>' + esc(previousValues[i] == null ? '—' : previousValues[i]) + '</td></tr>'; }).join('') + '</tbody></table>';
    }
    function renderBreakdowns() {
        var categories = arr(snapshot.categoryMix).map(function (x, i) { return { name: x.name, value: Number(x.value) || 0, color: categoryColors[i] }; });
        // Five slices can be told apart; the smallest ones share the last.
        if (categories.length > 5) categories = categories.slice(0, 4).concat({ name: 'Other categories', value: total(categories.slice(4).map(function (x) { return x.value; })), color: '#a99a93' });
        if (categories.length) NC.donut($('channel-donut'), { items: categories, format: money, centerValue: money(snapshot.grossSales), centerLabel: 'Total sales', tipName: 'Sales', label: 'Sales by category' }); else $('channel-donut').innerHTML = '<p class="empty">No sales in this period yet.</p>';
        var insight = $('channel-insight'), sum = total(categories.map(function (x) { return x.value; }));
        insight.hidden = categories.length < 2 || !sum;
        if (!insight.hidden) insight.innerHTML = '<span>Best category in this period:</span> <b>' + esc(categories[0].name) + '</b>';
        var stands = arr(snapshot.ordersByStatus);
        if (stands.length) NC.bars($('status-bars'), { labels: stands.map(function (x) { return x.name; }), values: stands.map(function (x) { return Number(x.orders) || 0; }), horizontal: true, rowHeight: 38, format: fmt.compact, tipFormat: fmt.num, name: 'Orders', color: '#8E3B46', label: 'Orders by status' }); else $('status-bars').innerHTML = '<p class="empty">No orders in this period yet.</p>';
        var cities = arr(snapshot.ordersByCity);
        if (cities.length) NC.bars($('city-bars'), { labels: cities.map(function (x) { return x.name || x.city; }), values: cities.map(function (x) { return Number(x.orders || x.value) || 0; }), horizontal: true, rowHeight: 38, format: fmt.compact, tipFormat: fmt.num, name: 'Orders', color: '#B88932', label: 'Orders by city' }); else $('city-bars').innerHTML = '<p class="empty">No completed deliveries in this period yet.</p>';
        var funnel = arr(snapshot.funnel);
        $('funnel').innerHTML = funnel.map(function (step, i) { var count = Number(step.count || 0), pct = Number(step.percentage || 0); return '<div class="funnel-step"><div class="funnel-row"><span>' + esc(step.name) + '</span><span><b>' + esc(fmt.num(count)) + '</b><em>' + esc(pct.toFixed(1)) + '%</em></span></div><div class="funnel-bar"><i style="width:' + Math.max(0, Math.min(100, pct)) + '%"></i></div></div>'; }).join('');
    }
    function renderAuctions() {
        auctions = arr(snapshot.auctions);
        var live = auctions.length > 0, shown = live ? auctions : arr(snapshot.endedAuctions);
        $('auctions-title').textContent = live ? 'Live auctions' : 'Latest auction results';
        $('auctions-sub').textContent = live ? 'Ending soonest first' : 'No auction is live right now';
        $('auction-count').hidden = !live; $('auction-count').textContent = snapshot.liveAuctions + ' live';
        $('auction-list').innerHTML = shown.map(function (a) {
            return '<li class="auction">' + photo(a.image, 'auction-img') + '<div><p class="auction-title" data-no-translate dir="auto">' + esc(a.title) + '</p><div class="auction-meta"><span data-no-translate>' + esc(a.sellerName || '') + '</span><span><span>Bids</span> <b>' + esc(a.bidCount || 0) + '</b></span>' + (live ? '<span><span>Watching</span> <b>' + esc(a.watcherCount || 0) + '</b></span>' : '') + '</div></div><div class="auction-bid"><strong>' + esc(money(a.currentBid || a.startingPrice)) + '</strong><small>' + (live ? 'Highest bid' : 'Final price') + '</small></div><span class="timer"><span>' + (live ? 'Ends' : 'Ended on') + '</span> ' + esc(live ? window.NostalgiaTime.dateTime(a.endsAt) : window.NostalgiaTime.date(a.endsAt)) + '</span></li>';
        }).join('') || '<li class="empty">Results will show here after the first auction.</li>';
        setText('ms-bids', fmt.num(snapshot.bidsToday || 0)); setText('ms-bidders', fmt.num(snapshot.activeBidders || 0)); setText('ms-uplift', (Number(snapshot.bidUplift) || 0) + '%');
    }
    function renderOrders() {
        var q = $('order-search').value.trim().toLowerCase(), status = $('order-status').value;
        var rows = arr(snapshot.recentOrders).filter(function (o) { return (status === 'all' || o.status === status) && (!q || JSON.stringify(o).toLowerCase().indexOf(q) >= 0); });
        var narrowed = q || status !== 'all';
        $('orders-body').innerHTML = (narrowed ? rows : rows.slice(0, 7)).map(function (o) { var st = String(o.status || 'Pending'); return '<tr><td><a class="strong order-link" dir="ltr" href="../order-tracking/order-tracking.html?order=' + encodeURIComponent(o.id) + '">' + esc(o.orderNumber || o.id) + '</a></td><td><div class="cell-item">' + photo(o.image, 'ph') + '<div><span data-no-translate dir="auto">' + esc(o.listingTitle || '') + '</span><small>' + esc(o.categoryName || '') + '</small></div></div></td><td data-no-translate>' + esc(o.buyerName || '') + '</td><td class="muted" data-no-translate>' + esc(o.sellerName || '') + '</td><td class="num strong order-amount">' + esc(money(o.totalAmount)) + '</td><td><span class="pill pill--' + (statusClass[st.toLowerCase()] || 'muted') + '">' + esc(st) + '</span></td><td class="muted order-date">' + esc(window.NostalgiaTime.date(o.createdAt)) + '</td></tr>'; }).join('');
        $('orders-empty').hidden = rows.length > 0;
    }
    function fillOrderStatuses() {
        var select = $('order-status'), picked = select.value, seen = {};
        arr(snapshot.recentOrders).forEach(function (o) { seen[o.status] = true; });
        select.replaceChildren(new Option('All statuses', 'all'));
        Object.keys(seen).sort().forEach(function (name) { select.add(new Option(name, name)); });
        select.value = seen[picked] ? picked : 'all';
    }
    function renderQueue() {
        queue = arr(snapshot.pendingListings);
        $('queue-count').textContent = queue.length ? queue.length + ' pending' : 'All clear';
        $('queue').innerHTML = queue.map(function (item, i) { return '<li>' + photo(item.image, 'ph') + '<div><strong data-no-translate dir="auto">' + esc(item.title) + '</strong><small>' + esc(item.sellerName || '') + '</small><span class="pill pill--warning">' + esc(item.reviewReason || 'Pending review') + '</span></div><div class="queue-actions"><button class="icon-btn ok" type="button" data-review="approve" data-index="' + i + '" aria-label="Approve">✓</button><button class="icon-btn no" type="button" data-review="return" data-index="' + i + '" aria-label="Return to seller with a reason">×</button></div></li>'; }).join('');
        $('queue-count').className = 'pill pill--' + (queue.length ? 'warning' : 'success');
        if (!queue.length) $('queue').innerHTML = '<li class="queue-clear"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7"/></svg><span>No listings are waiting for review.</span></li>';
    }
    function renderSellers() {
        $('sellers').innerHTML = arr(snapshot.topSellers).map(function (s) {
            var facts = (s.city ? '<span>' + esc(s.city) + '</span> · ' : '') + (s.rating == null ? '<span>No reviews yet</span>' : '<span data-no-translate>★ ' + esc(Number(s.rating).toFixed(1)) + '</span>');
            return '<li><span class="av" data-no-translate>' + esc(String(s.name || '').split(/\s+/).map(function (p) { return p[0] || ''; }).join('')) + '</span><div><strong data-no-translate>' + esc(s.name) + '</strong><small>' + facts + '</small></div><div class="amount">' + esc(money(s.sales)) + '</div></li>';
        }).join('') || '<li class="empty">No sales in this period yet.</li>';
    }
    function renderInsights() {
        var bids = arr(snapshot.bidsByHour), labels = bids.map(function (_, i) { return String(i).padStart(2, '0'); }), values = bids.map(function (x) { return Number(x.count || x.value) || 0; });
        if (labels.length) NC.bars($('bids-chart'), { labels: labels, values: values, height: 230, color: '#B88932', name: 'Bids', format: fmt.compact, tipFormat: fmt.num, label: 'Bids per hour' }); else $('bids-chart').textContent = 'No bid activity data is available.';
        var days = arr(snapshot.heatmapDays), hours = arr(snapshot.heatmapHours).map(String); if (days.length && hours.length) NC.heatmap($('heatmap'), { rows: days.map(function (x) { return x.day; }), cols: hours, data: days.map(function (x) { return arr(x.values); }), unit: 'Visits' }); else $('heatmap').textContent = 'No activity heatmap data is available.';
        $('health').innerHTML = arr(snapshot.health).map(function (x) { var value = Number(x.percentage) || 0; return '<div class="health-row"><div><span>' + esc(x.label) + '</span><b dir="ltr">' + esc(x.value) + '</b></div><div class="bar-track"><i class="bar-fill" style="width:' + Math.max(0, Math.min(100, value)) + '%"></i></div></div>'; }).join('');
        $('feed').innerHTML = arr(snapshot.activityFeed).map(function (x) { return '<li><div><span>' + esc(steps[x.status] || x.status) + '</span><small><span data-no-translate dir="auto">' + esc(x.item || '') + '</span> · ' + esc(window.NostalgiaTime.dateTime(x.createdAt)) + '</small></div></li>'; }).join('') || '<li class="empty">Nothing has happened yet.</li>';
    }
    /* Today's summary: the numbers come first, and the sentence joins them when the model has written it */
    function todayWhen(item) {
        var arabic = document.documentElement.lang === 'ar', at = window.NostalgiaTime.parse(item.when);
        var options = item.key === 'auctions' ? { hour: 'numeric', minute: '2-digit' } : { day: 'numeric', month: 'short' };
        return new Intl.DateTimeFormat(arabic ? 'ar-JO-u-nu-latn' : 'en-GB', Object.assign({ timeZone: 'Asia/Amman' }, options)).format(at);
    }
    async function loadToday() {
        if (document.hidden) return;
        var list = $('today-list'), advice = $('today-advice'), items;
        try { items = arr((await window.NostalgiaAPI.admin.resource('today')).items); }
        catch (_) { if (!list.children.length) list.innerHTML = '<li class="today-clear">The summary could not be loaded.</li>'; return; }
        list.innerHTML = items.map(function (item) {
            return '<li><a href="' + esc(item.href) + '"><b>' + esc(fmt.num(item.count)) + '</b><span><strong>' + esc(item.label) + '</strong>' + (item.when ? '<small><span>' + (item.key === 'auctions' ? 'First one ends at' : 'Oldest from') + '</span> <span data-no-translate>' + esc(todayWhen(item)) + '</span></small>' : '') + '</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg></a></li>';
        }).join('') || '<li class="today-clear"><strong>All clear</strong><span>Nothing is waiting for you right now.</span></li>';
        if (!items.length) { advice.hidden = true; return; }
        try {
            var text = (await window.NostalgiaAPI.admin.resource('today-advice')).advice;
            if (text) advice.lastElementChild.textContent = document.documentElement.lang === 'ar' ? text.arabic : text.english;
            advice.hidden = !text;
        } catch (_) { advice.hidden = true; }
    }
    async function load() {
        try {
            snapshot = await window.NostalgiaAPI.admin.dashboard({ range: range });
            if (!snapshot || typeof snapshot !== 'object') throw new Error('The dashboard API returned an invalid response.');
            renderKpis(); renderPerformance(); renderBreakdowns(); renderAuctions(); fillOrderStatuses(); renderOrders(); renderQueue(); renderSellers(); renderInsights();
        } catch (error) {
            $('kpi-grid').textContent = error.message || 'Dashboard data could not be loaded.';
            ['perf-chart','channel-donut','status-bars','city-bars','funnel','auction-list','orders-body','queue','sellers','feed','health'].forEach(function (id) { var node = $(id); if (node) node.textContent = 'Data could not be loaded.'; });
        }
    }
    // A photo that no longer exists leaves the plain tile behind it.
    app.addEventListener('error', function (event) { if (event.target.matches && event.target.matches('[data-photo]')) event.target.remove(); }, true);
    async function refreshPendingQueue() {
        if (document.hidden) return;
        try {
            snapshot.pendingListings = await window.NostalgiaAPI.admin.resource('listings', { status: 'pending' });
            renderQueue();
        } catch (_) { /* Keep the last loaded queue visible if a refresh fails. */ }
    }
    $('admin-name').textContent = user && (user.firstName || user.name) || 'Admin';
    var hour = Number(window.NostalgiaTime.format(Date.now(), { hour: '2-digit', hourCycle: 'h23' })); $('greet-part').textContent = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
    function tick() { setText('clock', window.NostalgiaTime.time(Date.now()) + ' · Jordan'); } tick(); setInterval(tick, 15000);
    $('range-seg').addEventListener('click', function (event) { var button = event.target.closest('[data-range]'); if (!button || button.dataset.range === range) return; range = button.dataset.range; $('range-seg').querySelectorAll('button').forEach(function (item) { item.setAttribute('aria-pressed', String(item === button)); }); load(); });
    $('metric-seg').addEventListener('click', function (event) { var button = event.target.closest('[data-metric]'); if (!button) return; metric = button.dataset.metric; $('metric-seg').querySelectorAll('button').forEach(function (item) { item.setAttribute('aria-pressed', String(item === button)); }); renderPerformance(); });
    $('order-search').addEventListener('input', renderOrders); $('order-status').addEventListener('change', renderOrders);
    $('queue').addEventListener('click', async function (event) { var button = event.target.closest('[data-review]'); if (!button) return; var item = queue[Number(button.dataset.index)], decision = button.dataset.review, payload = { decision: decision === 'approve' ? 'Approve' : 'Return' }; if (decision !== 'approve') { payload.reason = await window.NostalgiaDialogs.prompt('Share what the seller needs to update before this listing can be approved.', { title: 'Request listing changes', inputLabel: 'Reason for return', placeholder: 'Add a clear note for the seller…', confirmText: 'Send back for changes', requiredMessage: 'Add a reason so the seller knows what to fix.', tone: 'warning' }); if (!payload.reason || !payload.reason.trim()) return; } try { await window.NostalgiaAPI.listings.review(item.id || item.listingId, payload); toast(decision === 'approve' ? 'Listing approved and published.' : 'Changes requested. The seller has been notified.'); load(); } catch (error) { toast(error.message || 'The listing review could not be saved.'); } });
    $('export-btn').addEventListener('click', function () { var series = snapshot && snapshot.periods && snapshot.periods[range]; if (!series) return toast('No report data is available.'); var rows = [['Date', 'Sales', 'Orders']]; series.labels.forEach(function (label, i) { rows.push([label, series.sales[i], series.orders[i]]); }); var link = document.createElement('a'); link.href = URL.createObjectURL(new Blob([rows.map(function (row) { return row.map(function (value) { return '"' + String(value == null ? '' : value).replace(/"/g, '""') + '"'; }).join(','); }).join('\n')], { type: 'text/csv' })); link.download = 'nostalgia-dashboard-' + range + '.csv'; link.click(); URL.revokeObjectURL(link.href); });
    $('table-toggle').addEventListener('click', function () { var showTable = $('perf-chart').hidden; $('perf-chart').hidden = !showTable; $('perf-table').hidden = showTable; $('table-toggle').setAttribute('aria-pressed', String(showTable)); $('table-toggle').textContent = showTable ? 'Chart' : 'Table'; });
    load();
    loadToday();
    window.setInterval(refreshPendingQueue, 30000);
    window.setInterval(loadToday, 120000);
    });
})();
