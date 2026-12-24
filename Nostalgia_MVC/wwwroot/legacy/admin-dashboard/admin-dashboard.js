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
    var statusClass = { paid: 'info', preparing: 'warning', shipped: 'gold', delivered: 'success', disputed: 'error', pending: 'warning', published: 'success', blocked: 'error' };
    function esc(value) { return String(value == null ? '' : value).replace(/[&<>"']/g, function (c) { return { '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]; }); }
    function arr(value) { return Array.isArray(value) ? value : value && (value.items || value.results) || []; }
    function money(value) { return (snapshot && snapshot.currencyCode || 'JOD') + ' ' + Number(value || 0).toLocaleString('en-US', { maximumFractionDigits: 2 }); }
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
            ['Conversion rate', snapshot.conversionRate, function (v) { return Number(v || 0).toFixed(1) + '%'; }, 'Orders that were completed'],
            ['Average order value', snapshot.averageOrderValue, money, 'Completed orders']
        ];
        $('kpi-grid').innerHTML = rows.map(function (row, index) {
            return '<article class="kpi span-3"><div class="kpi-top"><span class="kpi-label">' + esc(row[0]) + '</span></div><p class="kpi-value">' + esc(row[2](row[1])) + '</p><div class="kpi-note">' + esc(row[3]) + '</div></article>';
        }).join('');
    }
    function renderPerformance() {
        var period = snapshot.periods && snapshot.periods[range];
        var labels = period && period.labels || [], current = period && period.sales || [], previous = period && period.previousSales || [], orders = period && period.orders || [];
        if (!labels.length || !current.length) { $('perf-chart').textContent = 'No report data is available for this period.'; $('perf-table').textContent = ''; return; }
        var members = period.newMembers || [];
        var previousMembers = period.previousNewMembers || [];
        var values = metric === 'orders' ? orders : metric === 'users' ? members : current;
        var previousValues = metric === 'orders' ? (period.previousOrders || []) : metric === 'users' ? previousMembers : previous;
        var label = metric === 'orders' ? 'Orders' : metric === 'users' ? 'New members' : 'Sales';
        $('perf-legend').textContent = label + ' · this period: ' + (metric === 'gmv' ? money(values.reduce(function (a,b) { return a + Number(b || 0); }, 0)) : fmt.num(values.reduce(function (a,b) { return a + Number(b || 0); }, 0)));
        $('perf-sub').textContent = 'Server report · ' + range;
        var isMoney = metric === 'gmv';
        NC.line($('perf-chart'), { labels: labels, height: 310, format: isMoney ? fmt.moneyCompact : fmt.compact, tipFormat: isMoney ? fmt.money : fmt.num, label: label + ' over time', series: [{ name: 'This period', color: '#8E3B46', values: values }, { name: 'Previous period', color: '#a99a93', values: previousValues, dashed: true }] });
        $('perf-table').innerHTML = '<table class="dtable"><thead><tr><th>Date</th><th>This period</th><th>Previous</th></tr></thead><tbody>' + labels.map(function (day, i) { return '<tr><td>' + esc(day) + '</td><td>' + esc(values[i]) + '</td><td>' + esc(previousValues[i] == null ? '—' : previousValues[i]) + '</td></tr>'; }).join('') + '</tbody></table>';
    }
    function renderBreakdowns() {
        var categories = arr(snapshot.categoryMix).map(function (x) { return { name: x.name || x.category, value: Number(x.value != null ? x.value : x.share) || 0, color: '#8E3B46' }; });
        if (categories.length) NC.donut($('channel-donut'), { items: categories, format: money, centerValue: money(snapshot.grossSales), centerLabel: 'Total sales', tipName: 'Sales', label: 'Sales by category' }); else $('channel-donut').textContent = 'No category data is available.';
        var cats = categories.slice();
        if (cats.length) NC.bars($('category-bars'), { labels: cats.map(function (x) { return x.name; }), values: cats.map(function (x) { return x.value; }), horizontal: true, rowHeight: 31, format: money, tipFormat: fmt.money, name: 'Sales', color: '#8E3B46', label: 'Sales by category' }); else $('category-bars').textContent = 'No category data is available.';
        var cities = arr(snapshot.ordersByCity);
        if (cities.length) NC.bars($('city-bars'), { labels: cities.map(function (x) { return x.name || x.city; }), values: cities.map(function (x) { return Number(x.orders || x.value) || 0; }), horizontal: true, rowHeight: 38, format: fmt.compact, tipFormat: fmt.num, name: 'Orders', color: '#B88932', label: 'Orders by city' }); else $('city-bars').textContent = 'No city data is available.';
        var funnel = arr(snapshot.funnel);
        $('funnel').innerHTML = funnel.map(function (step, i) { var count = Number(step.count || 0), pct = Number(step.percentage || 0); return '<div class="funnel-step"><div class="funnel-row"><span>' + esc(step.name) + '</span><span><b>' + esc(fmt.num(count)) + '</b><em>' + esc(pct.toFixed(1)) + '%</em></span></div><div class="funnel-bar"><i style="width:' + Math.max(0, Math.min(100, pct)) + '%"></i></div></div>'; }).join('');
    }
    function renderAuctions() {
        auctions = arr(snapshot.auctions);
        $('auction-list').innerHTML = auctions.map(function (a, i) { return '<li class="auction"><span class="auction-img"></span><div><p class="auction-title">' + esc(a.title) + '</p><div class="auction-meta"><span>' + esc(a.sellerName || '') + '</span><span>' + esc(a.bidCount || 0) + ' bids</span><span>' + esc(a.watcherCount || a.participantCount || 0) + ' watching</span></div></div><div class="auction-bid"><strong>' + esc(money(a.currentBid || a.startingPrice)) + '</strong></div><span class="timer">' + esc(a.endsAt ? window.NostalgiaTime.dateTime(a.endsAt) : '') + ' · Jordan</span></li>'; }).join('');
        setText('ms-bids', fmt.num(snapshot.bidsToday || 0)); setText('ms-bidders', fmt.num(snapshot.activeBidders || 0)); setText('ms-uplift', (Number(snapshot.bidUplift) || 0) + '%');
    }
    function renderOrders() {
        var q = $('order-search').value.trim().toLowerCase(), status = $('order-status').value;
        var rows = arr(snapshot.recentOrders).filter(function (o) { return (status === 'all' || o.status === status) && (!q || JSON.stringify(o).toLowerCase().indexOf(q) >= 0); });
        $('orders-body').innerHTML = rows.map(function (o) { var st = String(o.status || 'Pending'); return '<tr><td><a class="strong" href="../order-tracking/order-tracking.html?order=' + encodeURIComponent(o.id || o.orderId || '') + '">' + esc(o.orderNumber || o.id) + '</a></td><td><div class="cell-item"><span class="ph"></span><div>' + esc(o.listingTitle || o.itemTitle || '') + '<small>' + esc(o.categoryName || '') + '</small></div></div></td><td>' + esc(o.buyerName || '') + '</td><td class="muted">' + esc(o.sellerName || '') + '</td><td class="num strong">' + esc(money(o.totalAmount)) + '</td><td><span class="pill pill--' + (statusClass[st.toLowerCase()] || 'muted') + '">' + esc(st) + '</span></td><td class="muted">' + esc(window.NostalgiaTime.dateTime(o.createdAt)) + '</td></tr>'; }).join('');
        $('orders-empty').hidden = rows.length > 0;
    }
    function renderQueue() {
        queue = arr(snapshot.pendingListings);
        $('queue-count').textContent = queue.length ? queue.length + ' pending' : 'All clear';
        $('queue').innerHTML = queue.map(function (item, i) { return '<li><span class="ph"></span><div><strong>' + esc(item.title) + '</strong><small>' + esc(item.sellerName || '') + '</small><span class="pill pill--warning">' + esc(item.reviewReason || 'Pending review') + '</span></div><div class="queue-actions"><button class="icon-btn ok" type="button" data-review="approve" data-index="' + i + '" aria-label="Approve">✓</button><button class="icon-btn no" type="button" data-review="return" data-index="' + i + '" aria-label="Return to seller with a reason">×</button></div></li>'; }).join('');
        if (!queue.length) $('queue').innerHTML = '<li class="empty">No listings are waiting for review.</li>';
    }
    function renderSellers() { $('sellers').innerHTML = arr(snapshot.topSellers).map(function (s) { return '<li><span class="av">' + esc(String(s.name || '').split(/\s+/).map(function (p) { return p[0] || ''; }).join('')) + '</span><div><strong>' + esc(s.name) + '</strong><small>' + esc(s.city || '') + ' · ★ ' + esc(s.rating == null ? '—' : s.rating) + '</small></div><div class="amount">' + esc(money(s.sales)) + '</div></li>'; }).join(''); }
    function renderInsights() {
        var bids = arr(snapshot.bidsByHour), labels = bids.map(function (_, i) { return String(i).padStart(2, '0'); }), values = bids.map(function (x) { return Number(x.count || x.value) || 0; });
        if (labels.length) NC.bars($('bids-chart'), { labels: labels, values: values, height: 230, color: '#B88932', name: 'Bids', format: fmt.compact, tipFormat: fmt.num, label: 'Bids per hour' }); else $('bids-chart').textContent = 'No bid activity data is available.';
        var days = arr(snapshot.heatmapDays), hours = arr(snapshot.heatmapHours).map(String); if (days.length && hours.length) NC.heatmap($('heatmap'), { rows: days.map(function (x) { return x.day; }), cols: hours, data: days.map(function (x) { return arr(x.values); }), unit: 'Visits' }); else $('heatmap').textContent = 'No activity heatmap data is available.';
        $('ai-stats').innerHTML = arr(snapshot.aiStats).map(function (x) { return '<div class="ai-stat"><div class="ai-stat-row"><span>' + esc(x.label) + '</span><strong>' + esc(x.value) + '</strong></div><div class="bar-track"><i class="bar-fill" style="width:' + Math.max(0, Math.min(100, Number(x.percentage) || 0)) + '%"></i></div><small>' + esc(x.note || '') + '</small></div>'; }).join('');
        $('health').innerHTML = arr(snapshot.health).map(function (x) { var value = Number(x.percentage) || 0; return '<div class="health-row"><div><span>' + esc(x.label) + '</span><b>' + esc(x.value) + '</b></div><div class="bar-track"><i class="bar-fill" style="width:' + Math.max(0, Math.min(100, value)) + '%"></i></div></div>'; }).join('');
        $('feed').replaceChildren(); arr(snapshot.activityFeed).forEach(function (x) { var li = document.createElement('li'); var row = document.createElement('div'); row.textContent = x.message || ''; var when = document.createElement('small'); when.textContent = window.NostalgiaTime.dateTime(x.createdAt) + ' · Jordan'; li.append(row, when); $('feed').appendChild(li); });
    }
    async function load() {
        try {
            snapshot = await window.NostalgiaAPI.admin.dashboard({ range: range });
            if (!snapshot || typeof snapshot !== 'object') throw new Error('The dashboard API returned an invalid response.');
            renderKpis(); renderPerformance(); renderBreakdowns(); renderAuctions(); renderOrders(); renderQueue(); renderSellers(); renderInsights();
        } catch (error) {
            $('kpi-grid').textContent = error.message || 'Dashboard data could not be loaded.';
            ['perf-chart','channel-donut','category-bars','city-bars','funnel','auction-list','orders-body','queue','sellers','feed','ai-stats','health'].forEach(function (id) { var node = $(id); if (node) node.textContent = 'Data could not be loaded.'; });
        }
    }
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
    window.setInterval(refreshPendingQueue, 30000);
    });
})();
