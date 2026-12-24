(function () {
    'use strict';

    var section = document.querySelector('[data-admin-section]');
    if (!section) return;
    var page = section.dataset.adminSection;
    var kpiHost = section.querySelector('[data-admin-kpis]');
    var contentHost = section.querySelector('[data-admin-content]');
    var toastTimer;

    var data = { users: [], listings: [], orders: [], auctions: [], feedback: [] };

    function esc(value) {
        return String(value == null ? '' : value).replace(/[&<>"']/g, function (char) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char];
        });
    }
    function money(value) { return Number(value).toLocaleString('en-US') + ' JD'; }
    function initials(name) { return String(name).split(/\s+/).map(function (part) { return part.charAt(0); }).slice(0, 2).join('').toUpperCase(); }
    function statusClass(status) {
        var key = String(status).toLowerCase();
        if (/active|approved|delivered|completed|live|reviewed|resolved/.test(key)) return 'success';
        if (/unverified/.test(key)) return 'warning';
        if (/pending|preparing|new|follow-up|paused|paid/.test(key)) return 'warning';
        if (/reject|suspend|disput|block/.test(key)) return 'error';
        if (/shipped|auction/.test(key)) return 'gold';
        if (/scheduled|review/.test(key)) return 'info';
        return 'muted';
    }
    function pill(status) { return '<span class="pill pill--' + statusClass(status) + '">' + esc(status) + '</span>'; }
    function icon(name) {
        var paths = {
            users: '<circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6M16 5a3 3 0 0 1 0 6M18 14c2 .6 3 2.4 3 5"/>',
            box: '<path d="M4 7.5 12 3l8 4.5v9L12 21l-8-4.5z"/><path d="m4.5 7.7 7.5 4.2 7.5-4.2M12 12v9"/>',
            order: '<path d="M5 8h14l-1 12H6zM9 8V6a3 3 0 0 1 6 0v2"/>',
            gavel: '<path d="m13 4 7 7M9 8l7 7M4 20l7-7M10.5 3.5l4 4-5 5-4-4z"/>',
            star: '<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3l-5.6 2.9 1.1-6.2L3 9.6l6.2-.9z"/>',
            coin: '<circle cx="12" cy="12" r="9"/><path d="M12 6v12M15 9.5c0-1-1.3-1.7-3-1.7s-3 .7-3 1.7c0 2.6 6 1 6 3.8 0 1-1.3 1.7-3 1.7s-3-.7-3-1.7"/>',
            flag: '<path d="M5 21V4m0 1h13l-2.5 4L18 13H5"/>',
            check: '<path d="m5 12 4 4L19 6"/>',
            trend: '<path d="m4 16 6-6 4 4 6-8M14 6h6v6"/>'
        };
        return '<svg viewBox="0 0 24 24" aria-hidden="true">' + (paths[name] || paths.coin) + '</svg>';
    }
    function showToast(message) {
        var host = document.getElementById('admin-toast-stack');
        var toast = document.createElement('div');
        toast.className = 'admin-toast';
        toast.textContent = message;
        host.appendChild(toast);
        window.clearTimeout(toastTimer);
        toastTimer = window.setTimeout(function () { toast.remove(); }, 2600);
    }
    function newestFirst(a, b) {
        var dateA = a.createdAt || a.submittedAt || a.joinedAt || a.date;
        var dateB = b.createdAt || b.submittedAt || b.joinedAt || b.date;
        var timeA = dateA ? window.NostalgiaTime.parse(dateA) : 0;
        var timeB = dateB ? window.NostalgiaTime.parse(dateB) : 0;
        return (Number.isFinite(timeB) ? timeB : 0) - (Number.isFinite(timeA) ? timeA : 0) || Number(b.id || 0) - Number(a.id || 0);
    }
    function listify(value) { return Array.isArray(value) ? value : value && (value.items || value.results) || []; }
    async function loadPageData() {
        var resource = page;
        if (page === 'users') resource = 'users';
        try {
            if (page === 'reports') { window.adminReportData = await window.NostalgiaAPI.admin.dashboard({ range: reportRange }); renderReports(); return; }
            if (page === 'settings') { renderSettings(); await loadSettings(); return; }
            var rows = listify(await window.NostalgiaAPI.admin.resource(resource)).slice().sort(newestFirst);
            if (page === 'users') data.users = rows.map(function (x) { var joinedAt = x.createdAt || x.joinedAt || ''; return { id: x.id || x.userId, name: x.name || [x.firstName, x.lastName].filter(Boolean).join(' '), email: x.email, location: x.city || x.location || '', joinedAt: joinedAt, joined: window.NostalgiaTime.date(joinedAt), activity: x.activity || x.activitySummary || '', isAdmin: Boolean(x.isAdministrator), status: x.status || 'Active' }; });
            if (page === 'listings') data.listings = rows.map(function (x) { var date = x.submittedAt || x.createdAt; return Object.assign({}, x, { id: x.id || x.listingId, createdAt: date, title: x.title, seller: x.sellerName || x.seller && x.seller.name || '', category: x.categoryName || x.category || '', price: Number(x.price) || 0, status: String(x.status || 'pending').toLowerCase(), image: x.imageUrl || x.image || '', type: x.listingType || x.type, condition: x.itemCondition || x.condition, location: x.itemLocation || x.location, date: window.NostalgiaTime.dateTime(date) }); });
            if (page === 'orders') data.orders = rows.map(function (x) { return { createdAt: x.createdAt, id: x.id || x.orderId, number: x.orderNumber || x.id || x.orderId, item: x.listingTitle || x.title || '', buyer: x.buyerName || '', seller: x.sellerName || '', amount: Number(x.totalAmount) || 0, status: x.status || 'Pending', date: window.NostalgiaTime.dateTime(x.createdAt) }; });
            if (page === 'auctions') data.auctions = rows.map(function (x) { var end = window.NostalgiaTime.parse(x.endsAt || x.endTime || Date.now()), status = String(x.status || 'active').toLowerCase(); return { createdAt: x.createdAt || x.startsAt, id: x.id || x.auctionId, title: x.title || x.listing && x.listing.title, seller: x.sellerName || '', bid: Number(x.currentBid || x.price) || 0, bids: Number(x.bidCount || x.bids) || 0, watchers: Number(x.watcherCount || x.participants) || 0, remaining: Math.max(0, Math.floor((end - Date.now()) / 1000)), endsAt: x.endsAt || x.endTime, status: status === 'active' || status === 'live' ? 'Live' : status === 'paused' ? 'Paused' : (status.charAt(0).toUpperCase() + status.slice(1)).replace(/_/g, ' ') }; });
            if (page === 'feedback') data.feedback = rows.map(function (x) { return { createdAt: x.submittedAt || x.createdAt || x.date, id: x.id || x.feedbackId, name: x.name || x.reviewerName || 'Member', email: x.email || '', type: x.type || 'Buyer', rating: x.satisfactionRating || x.rating, subject: x.subject || x.topic || 'Review', message: x.message || x.messageText || x.reviewText || '', date: window.NostalgiaTime.dateTime(x.date || x.submittedAt || x.createdAt), status: x.status === 'In progress' ? 'Follow-up' : x.status === 'Resolved' || x.status === 'Closed' ? 'Reviewed' : x.status || 'New', contactId: x.contactId || null }; });
            ({ users: renderUsers, listings: renderListings, orders: renderOrders, auctions: renderAuctions, feedback: renderFeedback })[page]();
        } catch (error) {
            data[page] = [];
            showToast(error.message || 'Could not load admin data.');
            if (page === 'reports') { renderReports(); return; }
            ({ users: renderUsers, listings: renderListings, orders: renderOrders, auctions: renderAuctions, feedback: renderFeedback })[page]();
        }
    }
    function renderKpis(items) {
        kpiHost.innerHTML = items.map(function (item) {
            return '<article class="kpi span-3"><div class="kpi-top"><span class="kpi-label">' + esc(item.label) + '</span><span class="kpi-icon">' + icon(item.icon) + '</span></div><div class="kpi-value">' + esc(item.value) + '</div><div class="kpi-foot">' + (item.delta ? '<span class="delta flat">' + esc(item.delta) + '</span>' : '') + '<span class="kpi-note">' + esc(item.note) + '</span></div></article>';
        }).join('');
    }
    function panel(title, subtitle, body, extraClass) {
        return '<article class="panel span-12 admin-data-panel ' + (extraClass || '') + '"><div class="panel-head"><div><h3>' + esc(title) + '</h3><p>' + esc(subtitle) + '</p></div></div>' + body + '</article>';
    }
    function tablePanel(title, subtitle, tools, headers, rows, emptyText) {
        return panel(title, subtitle, '<div class="admin-table-tools">' + tools + '</div><div class="table-wrap"><table class="dtable"><thead><tr>' + headers.map(function (h) { return '<th>' + h + '</th>'; }).join('') + '</tr></thead><tbody data-admin-rows>' + rows + '</tbody></table></div><p class="empty" data-admin-empty hidden>' + esc(emptyText || 'No results match your filters.') + '</p>');
    }
    function userRows(records) {
        return records.map(function (u) {
            var i = data.users.indexOf(u);
            return '<tr><td><div class="cell-user"><span class="admin-initials">' + esc(initials(u.name)) + '</span><div class="admin-person-copy"><strong>' + esc(u.name) + '</strong><small>' + esc(u.email) + '</small></div></div></td><td>' + esc(u.location) + '</td><td class="muted">' + esc(u.joined) + '</td><td>' + esc(u.activity) + '</td><td>' + pill(u.status) + '</td><td>' + (u.isAdmin ? '<span class="muted">Admin</span>' : '<button class="admin-action" data-admin-action="user-toggle" data-index="' + i + '">' + (u.status === 'Suspended' ? 'Restore' : 'Suspend') + '</button>') + '</td></tr>';
        }).join('');
    }
    function listingRows(records) {
        return records.map(function (item) {
            var i = data.listings.indexOf(item);
            var decision = '<button class="admin-action admin-action--primary" data-admin-action="listing-details" data-index="' + i + '">Review details</button>';
            var details = item.image ? '<a href="' + esc(item.image) + '" target="_blank" rel="noopener">Photo</a> · ' : '';
            return '<tr><td><div class="cell-item"><span class="ph" style="--ph:' + esc(item.color || '#d6b878') + '"></span><div class="strong">' + esc(item.title) + '<small>' + esc(item.category) + ' · ' + details + esc(item.description || '') + '</small></div></div></td><td>' + esc(item.seller || item.owner || 'Seller') + '</td><td class="num strong">' + money(item.price) + '</td><td class="muted">' + esc(item.date || '') + '</td><td>' + pill(item.status) + (item.reviewReason ? '<small class="admin-muted">' + esc(item.reviewReason) + '</small>' : '') + '</td><td>' + decision + '</td></tr>';
        }).join('');
    }
    function orderRows(records) {
        return records.map(function (order) {
            var i = data.orders.indexOf(order);
            var nextStatus = order.status === 'Preparing' ? 'Picked Up' : order.status === 'Picked Up' ? 'Out for Delivery' : order.status === 'Out for Delivery' ? 'Delivered' : null;
            var action = nextStatus ? '<button class="admin-action" data-admin-action="order-advance" data-index="' + i + '">' + (nextStatus === 'Picked Up' ? 'Confirm pickup' : nextStatus === 'Delivered' ? 'Mark delivered' : 'Out for delivery') + '</button>' : '<a class="admin-action" href="../order-tracking/order-tracking.html?order=' + encodeURIComponent(order.id) + '">Details</a>';
            return '<tr><td class="strong">' + esc(order.number || order.id) + '</td><td><div class="cell-item"><span class="ph" style="--ph:#e8d6c6"></span><div>' + esc(order.item) + '</div></div></td><td>' + esc(order.buyer) + '</td><td class="muted">' + esc(order.seller) + '</td><td class="num strong">' + money(order.amount) + '</td><td>' + pill(order.status) + '</td><td class="muted">' + esc(order.date) + '</td><td>' + action + '</td></tr>';
        }).join('');
    }
    function renderUsers() {
        var active = data.users.filter(function (u) { return String(u.status).toLowerCase() === 'active'; }).length;
        var review = data.users.filter(function (u) { return String(u.status).toLowerCase() === 'suspended'; }).length;
        renderKpis([{ label: 'Members', value: String(data.users.length), note: 'registered accounts', icon: 'users' }, { label: 'Active accounts', value: String(active), note: 'currently active', icon: 'check' }, { label: 'New this week', value: String(data.users.filter(function (u) { return Date.now() - window.NostalgiaTime.parse(u.joinedAt) < 7 * 86400000; }).length), note: 'based on joined date', icon: 'trend' }, { label: 'Suspended accounts', value: String(review), note: 'access suspended', icon: 'flag' }]);
        contentHost.innerHTML = tablePanel('Member directory', 'Member accounts and marketplace activity', '<label class="search">' + icon('users') + '<input type="search" data-admin-search placeholder="Search name, email or city" aria-label="Search users"></label><select class="select" data-admin-filter aria-label="Filter users by status"><option value="all">All statuses</option><option>Active</option><option>Suspended</option></select>', ['Member', 'Location', 'Joined', 'Activity', 'Status', 'Action'], userRows(data.users), 'No members match your search.');
        bindFilteredTable(data.users, userRows);
    }
    function renderListings() {
        var live = data.listings;
        var pendingCount = live.filter(function (item) { return item.status === 'pending'; }).length;
        var publishedCount = live.filter(function (item) { return item.status === 'published'; }).length;
        renderKpis([{ label: 'Listings in system', value: String(live.length), note: 'all listing statuses', icon: 'box' }, { label: 'Published', value: String(publishedCount), delta: 'Visible', note: 'available in categories', icon: 'check' }, { label: 'Pending review', value: String(pendingCount), delta: 'Action needed', note: 'awaiting decision', icon: 'flag' }, { label: 'Blocked', value: String(live.filter(function (item) { return item.status === 'blocked'; }).length), delta: 'Seller edits', note: 'awaiting resubmission', icon: 'coin' }]);
        contentHost.innerHTML = tablePanel('Listing review queue', 'Approve a listing to publish it, or return it to the seller with a reason.', '<label class="search">' + icon('box') + '<input type="search" data-admin-search placeholder="Search item, seller or category" aria-label="Search listings"></label><select class="select" data-admin-filter aria-label="Filter listings by status"><option value="all">All statuses</option><option>pending</option><option>blocked</option><option>published</option></select>', ['Listing', 'Seller', 'Price', 'Submitted', 'Status', 'Action'], listingRows(data.listings), 'No listings match your search.');
        contentHost.insertAdjacentHTML('beforeend', '<dialog class="admin-listing-dialog" data-listing-dialog aria-labelledby="listing-dialog-title"><form method="dialog" class="admin-listing-dialog-inner"><button class="admin-listing-close" value="cancel" aria-label="Close">×</button><div data-listing-details></div><label class="admin-listing-reason">Reason for returning this listing<textarea data-listing-reason rows="4" placeholder="Explain what needs to be changed. The seller will see this reason."></textarea></label><p class="admin-listing-error" data-listing-error hidden>Please enter a reason before returning this listing.</p><footer class="admin-listing-actions"><button class="admin-action" value="cancel">Close</button><button class="admin-action admin-action--danger" type="button" data-admin-action="listing-block">Return to seller</button><button class="admin-action admin-action--primary" type="button" data-admin-action="listing-approve">Approve listing</button></footer></form></dialog>');
        bindFilteredTable(data.listings, listingRows);
    }
    function renderOrders() {
        var countStatus = function (status) { return data.orders.filter(function (o) { return String(o.status).toLowerCase() === status.toLowerCase(); }).length; };
        renderKpis([{ label: 'All orders', value: String(data.orders.length), note: 'in every status', icon: 'order' }, { label: 'Waiting for pickup', value: String(countStatus('Preparing')), note: 'prepared by sellers', icon: 'box' }, { label: 'In delivery', value: String(countStatus('Picked Up') + countStatus('Out for Delivery')), note: 'Nostalgia delivery stages', icon: 'trend' }, { label: 'Disputes', value: String(countStatus('Disputed')), note: 'need follow-up', icon: 'flag' }]);
        contentHost.innerHTML = tablePanel('Marketplace orders', 'Track each order from seller preparation through Nostalgia delivery.', '<label class="search">' + icon('order') + '<input type="search" data-admin-search placeholder="Search order, item or buyer" aria-label="Search orders"></label><select class="select" data-admin-filter aria-label="Filter orders by status"><option value="all">All statuses</option><option>Order Confirmed</option><option>Awaiting Payment</option><option>Preparing</option><option>Courier Assigned</option><option>Pickup In Progress</option><option>Picked Up</option><option>Out for Delivery</option><option>Delivered Awaiting Buyer</option><option>Delivered</option><option>Completed</option><option>Cancelled</option></select>', ['Order', 'Item', 'Buyer', 'Seller', 'Amount', 'Status', 'Date', 'Action'], orderRows(data.orders), 'No orders match your search.');
        bindFilteredTable(data.orders, orderRows);
    }
    var auctionFilters = { query: '', status: 'all' };
    function renderAuctions() {
        var live = data.auctions.filter(function (item) { return String(item.status).toLowerCase() === 'live'; });
        var bidderCount = data.auctions.reduce(function (total, item) { return total + (Number(item.watchers) || 0); }, 0);
        var bidCount = data.auctions.reduce(function (total, item) { return total + (Number(item.bids) || 0); }, 0);
        var highest = data.auctions.reduce(function (top, item) { return Math.max(top, Number(item.bid) || 0); }, 0);
        renderKpis([{ label: 'Live auctions', value: String(live.length), note: 'running now', icon: 'gavel' }, { label: 'Auction watchers', value: String(bidderCount), note: 'across all auctions', icon: 'users' }, { label: 'Bids', value: String(bidCount), note: 'across all auctions', icon: 'trend' }, { label: 'Highest bid', value: money(highest), note: 'current highest', icon: 'coin' }]);
        contentHost.innerHTML = '<article class="panel span-12 admin-data-panel"><div class="panel-head"><div><h3>Auction room</h3><p>Search auctions and monitor their current status.</p></div><span class="pill pill--gold" data-auction-count></span></div><div class="admin-table-tools admin-auction-tools"><label class="search">' + icon('gavel') + '<input type="search" data-auction-search placeholder="Search auction or seller" aria-label="Search auctions"></label><select class="select" data-auction-status aria-label="Filter auction status"><option value="all">All statuses</option><option>Live</option><option>Paused</option><option>Ended</option><option>Pending approval</option><option>Cancelled</option></select><span class="admin-muted">Newest first</span></div><div class="admin-auction-grid" data-auction-grid></div><p class="empty" data-auction-empty hidden>No auctions match your filters.</p></article>';
        var search = contentHost.querySelector('[data-auction-search]');
        var status = contentHost.querySelector('[data-auction-status]');
        search.value = auctionFilters.query;
        status.value = auctionFilters.status;
        function drawAuctions() {
            var query = auctionFilters.query.trim().toLowerCase();
            var records = data.auctions.filter(function (item) {
                return (auctionFilters.status === 'all' || item.status.toLowerCase() === auctionFilters.status.toLowerCase()) &&
                    (!query || (item.title + ' ' + item.seller + ' ' + item.id).toLowerCase().indexOf(query) >= 0);
            }).sort(newestFirst);
            contentHost.querySelector('[data-auction-count]').textContent = records.length + ' of ' + data.auctions.length;
            contentHost.querySelector('[data-auction-empty]').hidden = records.length > 0;
            contentHost.querySelector('[data-auction-grid]').innerHTML = records.map(function (item) {
                var i = data.auctions.indexOf(item);
                var canToggle = item.status === 'Live' || item.status === 'Paused';
                return '<article class="admin-auction-card"><div class="admin-auction-top"><div><h3>' + esc(item.title) + '</h3><p>Seller: ' + esc(item.seller) + '</p></div>' + pill(item.status) + '</div><div class="admin-auction-stats"><span>Current bid<strong>' + money(item.bid) + '</strong></span><span>Bids<strong>' + item.bids + '</strong></span><span>Watching<strong>' + item.watchers + '</strong></span></div><div class="admin-auction-actions"><span class="live-pill">' + (item.status === 'Live' ? 'Ends in' : 'Status') + ' <strong data-auction-time="' + i + '">' + (item.status === 'Live' ? formatRemaining(item.remaining) : esc(item.status)) + '</strong></span>' + (canToggle ? '<button class="admin-action" data-admin-action="auction-toggle" data-index="' + i + '">' + (item.status === 'Paused' ? 'Resume' : 'Pause') + '</button><button class="admin-action" data-admin-action="auction-end" data-index="' + i + '">End now</button><button class="admin-action admin-action--danger" data-admin-action="auction-cancel" data-index="' + i + '">Cancel auction</button>' : '') + '</div></article>';
            }).join('');
        }
        search.addEventListener('input', function () { auctionFilters.query = search.value; drawAuctions(); });
        status.addEventListener('change', function () { auctionFilters.status = status.value; drawAuctions(); });
        drawAuctions();
        if (!section.dataset.auctionTimer) {
            section.dataset.auctionTimer = 'running';
            window.setInterval(function () {
                data.auctions.forEach(function (item, i) {
                    if (item.status === 'Live' && item.remaining > 0) item.remaining -= 1;
                    var timer = section.querySelector('[data-auction-time="' + i + '"]');
                    if (timer && item.status === 'Live') timer.textContent = formatRemaining(item.remaining);
                });
            }, 1000);
        }
    }
    function formatRemaining(seconds) {
        seconds = Math.max(0, Number(seconds) || 0);
        var d = Math.floor(seconds / 86400), h = Math.floor(seconds % 86400 / 3600), m = Math.floor(seconds % 3600 / 60), s = seconds % 60;
        return (d ? d + 'd ' : '') + String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
    }
    var reportRange = '30d';
    function renderReports() {
        var snapshot = window.adminReportData || {};
        var reportPeriod = snapshot.periods && snapshot.periods[reportRange];
        var reportMembers = (reportPeriod && reportPeriod.newMembers || []).reduce(function (total, n) { return total + n; }, 0);
        renderKpis([{ label: 'Gross sales', value: money(snapshot.grossSales || 0), note: 'selected period', icon: 'coin' }, { label: 'Completed orders', value: String(snapshot.completedOrders || 0), note: 'selected period', icon: 'order' }, { label: 'New members', value: String(reportMembers), note: 'selected period', icon: 'users' }, { label: 'Conversion', value: (Number(snapshot.conversionRate) || 0) + '%', note: 'orders completed', icon: 'trend' }]);
        contentHost.innerHTML = '<article class="panel span-8 admin-data-panel"><div class="panel-head"><div><h3>Marketplace performance</h3><p>Sales and order activity over time</p></div><div class="seg" role="group" aria-label="Report period"><button type="button" data-report-range="7d" aria-pressed="true">7D</button><button type="button" data-report-range="30d" aria-pressed="false">30D</button><button type="button" data-report-range="90d" aria-pressed="false">90D</button><button type="button" data-report-range="12m" aria-pressed="false">12M</button></div></div><div class="admin-report-chart" id="admin-report-chart"></div></article><article class="panel span-4 admin-data-panel"><div class="panel-head"><div><h3>Category mix</h3><p>Sales by category</p></div></div><div id="admin-category-chart" class="admin-report-chart"></div></article><article class="panel span-12 admin-data-panel"><div class="panel-head"><div><h3>Export report</h3><p>Download the selected report period as CSV</p></div><button class="d-btn d-btn--ghost" type="button" data-admin-action="report-export">Export CSV</button></div></article>';
        drawReport(reportRange);
        contentHost.querySelectorAll('[data-report-range]').forEach(function (button) { button.setAttribute('aria-pressed', String(button.dataset.reportRange === reportRange)); button.addEventListener('click', function () {
            reportRange = button.dataset.reportRange;
            loadPageData();
        }); });
    }
    function drawReport(range) {
        if (!window.NC) return;
        var snapshot = window.adminReportData || {};
        var series = snapshot.periods && snapshot.periods[range];
        if (!series || !Array.isArray(series.labels) || !Array.isArray(series.sales) || !Array.isArray(series.orders)) {
            document.getElementById('admin-report-chart').textContent = 'No report data for this period.';
            document.getElementById('admin-category-chart').textContent = 'No category data available.';
            return;
        }
        var labels = series.labels, sales = series.sales, orders = series.orders;
        // Orders share the money axis, so the line is scaled and the tooltip shows the real count.
        var orderScale = (Math.max.apply(null, sales.concat(0)) || 100) / (Math.max.apply(null, orders.concat(0)) || 1);
        window.NC.line(document.getElementById('admin-report-chart'), { labels: labels, height: 280, format: window.NC.fmt.moneyCompact, tipFormat: window.NC.fmt.money, label: 'Sales over time', series: [{ name: 'Sales', color: '#8E3B46', values: sales }, { name: 'Orders', color: '#D1A94E', values: orders.map(function (v) { return v * orderScale; }), tipFormat: function (v) { return String(Math.round(v / orderScale)); }, dashed: true }] });
        var colors = ['#8E3B46', '#D1A94E', '#3B7DB5', '#6A9A4A'];
        var categoryTotal = (snapshot.categoryMix || []).reduce(function (total, item) { return total + (Number(item.value) || 0); }, 0);
        var categoryItems = (snapshot.categoryMix || []).map(function (item, index) { return { name: item.name || item.category, value: categoryTotal ? Math.round(1000 * Number(item.value) / categoryTotal) / 10 : 0, color: colors[index % colors.length] }; });
        if (!categoryItems.length) document.getElementById('admin-category-chart').textContent = 'No category data available.';
        else window.NC.donut(document.getElementById('admin-category-chart'), { items: categoryItems, format: function (n) { return n + '%'; }, centerValue: '', centerLabel: 'Category mix', tipName: 'Share', label: 'Category mix' });
    }
    function syncContactMessages() {
        // Contact messages and reviews are supplied by the admin API resource.
    }
    async function saveContactMessageStatus(item) { if (item.id) await window.NostalgiaAPI.admin.update(item.contactId ? 'contact-messages' : 'feedback', item.id, { status: item.status }); }
    var feedbackTab = 'feedback';
    function renderFeedback() {
        syncContactMessages();
        var contacts = data.feedback.filter(function (item) { return item.contactId; });
        var newContacts = contacts.filter(function (item) { return item.status === 'New'; }).length;
        var awaiting = data.feedback.filter(function (item) { return item.status === 'New' || item.status === 'Follow-up'; }).length;
        var rated = data.feedback.filter(function (item) { return Number(item.rating) > 0; });
        var average = rated.length ? rated.reduce(function (sum, item) { return sum + Number(item.rating); }, 0) / rated.length : 0;
        renderKpis([{ label: 'Average rating', value: average.toFixed(1) + ' / 5', note: rated.length + ' rated responses', icon: 'star' }, { label: 'Contact messages', value: String(contacts.length), note: newContacts + ' new', icon: 'users' }, { label: 'Needs attention', value: String(awaiting), note: 'new or follow-up', icon: 'flag' }, { label: 'Reviewed', value: String(data.feedback.filter(function (item) { return item.status === 'Reviewed'; }).length), note: 'records reviewed', icon: 'check' }]);
        contentHost.innerHTML = '<article class="panel span-12 admin-data-panel"><div class="panel-head"><div><h3>Feedback &amp; contact messages</h3><p>Manage marketplace reviews and contact inquiries</p></div></div>' +
            '<div class="admin-feedback-tabs" role="tablist" aria-label="Message type"><button type="button" role="tab" data-feedback-tab="feedback">Feedback</button><button type="button" role="tab" data-feedback-tab="contact">Contact messages</button></div>' +
            '<div class="admin-table-tools"><label class="search">' + icon('star') + '<input type="search" data-feedback-search placeholder="Search name, email, subject or message" aria-label="Search messages"></label><select class="select" data-feedback-filter aria-label="Filter status"><option value="all">All statuses</option><option>New</option><option>Follow-up</option><option>Reviewed</option></select></div>' +
            '<div class="admin-feedback-list" data-feedback-list role="tabpanel"></div><p class="empty" data-feedback-empty hidden>No messages match your filters.</p></article>';
        contentHost.querySelectorAll('[data-feedback-tab]').forEach(function (button) {
            button.setAttribute('aria-selected', String(button.dataset.feedbackTab === feedbackTab));
            button.addEventListener('click', function () {
                feedbackTab = button.dataset.feedbackTab;
                contentHost.querySelectorAll('[data-feedback-tab]').forEach(function (tab) { tab.setAttribute('aria-selected', String(tab === button)); });
                renderFeedbackList();
            });
        });
        renderFeedbackList();
        contentHost.querySelector('[data-feedback-search]').addEventListener('input', renderFeedbackList);
        contentHost.querySelector('[data-feedback-filter]').addEventListener('change', renderFeedbackList);
    }
    function renderFeedbackList() {
        var q = (contentHost.querySelector('[data-feedback-search]').value || '').trim().toLowerCase();
        var status = contentHost.querySelector('[data-feedback-filter]').value;
        var matches = data.feedback.filter(function (item) { return (feedbackTab === 'contact' ? Boolean(item.contactId) : !item.contactId) && (status === 'all' || item.status === status) && (!q || (item.name + ' ' + item.email + ' ' + item.type + ' ' + item.subject + ' ' + item.message).toLowerCase().indexOf(q) > -1); });
        contentHost.querySelector('[data-feedback-list]').innerHTML = matches.map(function (item) {
            var i = data.feedback.indexOf(item);
            var marker = item.contactId ? '<span class="admin-contact-tag">Contact Us</span>' : '<span class="admin-rating" aria-label="' + item.rating + ' out of 5">' + String(item.rating) + '/5</span>';
            var sender = item.contactId && item.email ? '<a class="admin-contact-email" href="mailto:' + esc(item.email) + '">' + esc(item.email) + '</a>' : '';
            var subjectLine = item.contactId ? 'Subject: ' + item.subject : item.subject;
            var action = item.contactId && item.email ? '<a class="admin-action admin-action--primary" href="mailto:' + esc(item.email) + '?subject=' + encodeURIComponent('Re: ' + item.subject) + '">Reply by email</a>' : '';
            var reviewAction = item.contactId ? '<button class="admin-action" data-admin-action="feedback-review" data-index="' + i + '"' + (item.status === 'Reviewed' ? ' disabled' : '') + '>' + (item.status === 'Reviewed' ? 'Reviewed' : 'Mark reviewed') + '</button>' : '';
            return '<article class="admin-feedback-card' + (item.contactId ? ' admin-feedback-card--contact' : '') + '"><div class="admin-feedback-card-head"><div class="admin-feedback-person"><span class="admin-initials">' + esc(initials(item.name)) + '</span><div><strong>' + esc(item.name) + ' <span class="admin-muted">- ' + esc(item.type) + '</span></strong><small>' + esc(subjectLine) + ' - ' + esc(item.date) + '</small>' + sender + '</div></div>' + marker + '</div><p>' + esc(item.message) + '</p><div class="admin-feedback-meta">' + pill(item.status) + '<div class="admin-actions-cell">' + action + reviewAction + '</div></div></article>';
        }).join('');
        contentHost.querySelector('[data-feedback-empty]').hidden = matches.length > 0;
    }
    function renderSettings() {
        renderKpis([]);
        contentHost.innerHTML = '<form class="grid admin-settings-grid span-12" data-settings-form><article class="panel admin-data-panel admin-setting-panel"><div class="panel-head"><div><h3>Marketplace defaults</h3><p>Basic marketplace information</p></div></div><div class="admin-setting-group"><div class="admin-setting-field"><label for="setting-market-name">Marketplace name</label><input id="setting-market-name" name="marketplaceName"></div><div class="admin-setting-field"><label for="setting-currency">Display currency</label><select id="setting-currency" name="displayCurrency"><option value="JOD">JOD</option></select></div><div class="admin-setting-field"><label for="setting-support-email">Support email</label><input id="setting-support-email" name="supportEmail" type="email"></div><div class="admin-setting-field"><label for="setting-announcement">Admin announcement</label><textarea id="setting-announcement" name="announcement"></textarea></div></div></article><article class="panel admin-data-panel admin-setting-panel"><div class="panel-head"><div><h3>Workspace preferences</h3><p>Choose which alerts you want</p></div></div><div class="admin-setting-toggle"><span><strong>New listing alerts</strong><small>Notify when a listing needs review</small></span><input class="admin-switch" type="checkbox" name="listingAlerts"></div><div class="admin-setting-toggle"><span><strong>Order issue alerts</strong><small>Notify when an order dispute is opened</small></span><input class="admin-switch" type="checkbox" name="orderAlerts"></div><div class="admin-setting-toggle"><span><strong>Auction ending alerts</strong><small>Notify before a live auction closes</small></span><input class="admin-switch" type="checkbox" name="auctionAlerts"></div><div class="admin-setting-toggle"><span><strong>Weekly summary</strong><small>Send the configured summary to administrators</small></span><input class="admin-switch" type="checkbox" name="weeklySummary"></div></article><div class="admin-save-row"><button class="d-btn d-btn--ghost" type="reset">Reset</button><button class="d-btn" type="submit">Save settings</button></div></form>';
        contentHost.querySelector('[data-settings-form]').addEventListener('submit', function (event) { event.preventDefault(); saveSettings(event.currentTarget); });
        contentHost.querySelector('[data-settings-form]').addEventListener('reset', function () { window.setTimeout(loadSettings, 0); });
    }
    async function loadSettings() {
        var form = contentHost.querySelector('[data-settings-form]');
        if (!form) return;
        try {
            var saved = await window.NostalgiaAPI.admin.resource('settings');
            Object.keys(saved).forEach(function (key) { if (form.elements[key]) { if (form.elements[key].type === 'checkbox') form.elements[key].checked = Boolean(saved[key]); else form.elements[key].value = saved[key]; } });
        } catch (error) { showToast(error.message || 'Could not load admin settings.'); }
    }
    async function saveSettings(form) {
        var settings = {};
        Array.from(form.elements).forEach(function (field) { if (field.name) settings[field.name] = field.type === 'checkbox' ? field.checked : field.value; });
        try { await window.NostalgiaAPI.request('/admin/settings', { method: 'PUT', body: settings }); showToast('Settings saved.'); }
        catch (error) { showToast(error.message || 'Could not save settings.'); }
    }
    function bindFilteredTable(records, renderRows) {
        function update() {
            var query = (contentHost.querySelector('[data-admin-search]').value || '').trim().toLowerCase();
            var statusFilter = contentHost.querySelector('[data-admin-filter]').value;
            var results = records.filter(function (item) { return (statusFilter === 'all' || String(item.status).toLowerCase() === statusFilter.toLowerCase()) && (!query || JSON.stringify(item).toLowerCase().indexOf(query) > -1); });
            contentHost.querySelector('[data-admin-rows]').innerHTML = renderRows(results);
            contentHost.querySelector('[data-admin-empty]').hidden = results.length > 0;
        }
        contentHost.querySelector('[data-admin-search]').addEventListener('input', update);
        contentHost.querySelector('[data-admin-filter]').addEventListener('change', update);
    }
    async function handleAction(event) {
        var button = event.target.closest('[data-admin-action]');
        if (!button) return;
        var index = Number(button.dataset.index), action = button.dataset.adminAction;
        if (action === 'user-toggle') {
            var member = data.users[index], newStatus = member.status === 'Suspended' ? 'Active' : 'Suspended';
            try { await window.NostalgiaAPI.admin.update('users', member.id, { status: newStatus }); await loadPageData(); renderUsers(); showToast(member.name + ' account updated.'); } catch (error) { showToast(error.message || 'Could not update this member.'); }
        } else if (action === 'listing-approve') {
            var target = data.listings[index];
            try { await window.NostalgiaAPI.listings.review(target.id, { decision: 'Approve' }); target.status = 'published'; }
            catch (error) { showToast(error.message || 'Could not approve listing.'); return; }
            var approveDialog = contentHost.querySelector('[data-listing-dialog]'); if (approveDialog && approveDialog.open) approveDialog.close();
            renderListings(); showToast('Listing approved and published.');
        } else if (action === 'listing-block') {
            var blocked = data.listings[index];
            var dialog = contentHost.querySelector('[data-listing-dialog]');
            var reasonField = dialog && dialog.querySelector('[data-listing-reason]');
            var reason = reasonField ? reasonField.value.trim() : '';
            if (!reason) { var error = dialog && dialog.querySelector('[data-listing-error]'); if (error) error.hidden = false; if (reasonField) reasonField.focus(); return; }
            try { await window.NostalgiaAPI.listings.review(blocked.id, { decision: 'Return', reason: reason }); blocked.status = 'blocked'; blocked.reviewReason = reason; }
            catch (error) { showToast(error.message || 'Could not block listing.'); return; }
            if (dialog && dialog.open) dialog.close();
            renderListings(); showToast('Listing returned to the seller with your reason.');
        } else if (action === 'listing-details') {
            var item = data.listings[index];
            if (!item) return;
            var ownerEmail = String(item.sellerEmail || '').toLowerCase();
            var sellerName = item.sellerName || item.seller || 'Seller';
            var detailDialog = contentHost.querySelector('[data-listing-dialog]');
            var detailsHost = detailDialog.querySelector('[data-listing-details]');
            var isReviewable = item.status === 'pending' || item.status === 'blocked';
            detailsHost.innerHTML = '<p class="dash-eyebrow">Listing review</p><h2 id="listing-dialog-title">' + esc(item.title || 'Untitled listing') + '</h2>' +
                (item.image ? '<div class="admin-listing-photo"><img src="' + esc(item.image) + '" alt="Photo of ' + esc(item.title) + '"></div>' : '') +
                '<div class="admin-listing-facts"><p><span>Seller</span><strong>' + esc(sellerName) + '</strong></p><p><span>Seller email</span><strong>' + esc(ownerEmail || 'Not provided') + '</strong></p><p><span>Category</span><strong>' + esc(item.category || 'Not provided') + '</strong></p><p><span>Condition</span><strong>' + esc(item.condition || 'Not provided') + '</strong></p><p><span>' + (String(item.type).toLowerCase() === 'auction' ? 'Starting bid' : 'Price') + '</span><strong>' + money(item.price) + '</strong></p>' + (String(item.type).toLowerCase() === 'auction' ? '<p><span>Auction starts</span><strong>' + esc(item.startsAt ? window.NostalgiaTime.dateTime(item.startsAt) + ' · Jordan' : 'Not set') + '</strong></p><p><span>Auction ends</span><strong>' + esc(item.endAt ? window.NostalgiaTime.dateTime(item.endAt) + ' · Jordan' : 'Not set') + '</strong></p>' : '') + '<p><span>Material</span><strong>' + esc(item.material || 'Not provided') + '</strong></p><p><span>Listing type</span><strong>' + esc(item.type || 'Not provided') + '</strong></p><p><span>Location</span><strong>' + esc(item.location || 'Not provided') + '</strong></p><p><span>Status</span><strong>' + esc(item.status) + '</strong></p><p><span>Submitted</span><strong>' + esc(window.NostalgiaTime.dateTime(item.submittedAt || item.date) || 'Not provided') + '</strong></p></div><section class="admin-listing-description"><h3>Description</h3><p>' + esc(item.description || 'No description provided.') + '</p></section>' + ((item.reviewReason || item.previousReviewReason) ? '<p class="admin-listing-current-reason"><strong>Previous return reason:</strong> ' + esc(item.reviewReason || item.previousReviewReason) + '</p>' : '');
            var reasonControl = detailDialog.querySelector('.admin-listing-reason');
            var errorNode = detailDialog.querySelector('[data-listing-error]');
            reasonControl.hidden = !isReviewable; errorNode.hidden = true; detailDialog.querySelector('[data-listing-reason]').value = '';
            detailDialog.querySelector('[data-admin-action="listing-approve"]').hidden = !isReviewable;
            detailDialog.querySelector('[data-admin-action="listing-block"]').hidden = !isReviewable;
            detailDialog.querySelectorAll('[data-admin-action="listing-approve"], [data-admin-action="listing-block"]').forEach(function (button) { button.dataset.index = String(index); });
            detailDialog.showModal();
        } else if (action === 'listing-review') {
            showToast('Listing details are ready for review.');
        } else if (action === 'order-advance') {
            var order = data.orders[index];
            var nextStatus = order.status === 'Preparing' ? 'Picked Up' : order.status === 'Picked Up' ? 'Out for Delivery' : order.status === 'Out for Delivery' ? 'Delivered' : null;
            if (!nextStatus) { showToast('This order is not ready for the next delivery stage.'); return; }
            try { await window.NostalgiaAPI.admin.update('orders', order.id, { status: nextStatus }); order.status = nextStatus; renderOrders(); showToast(order.id + ' updated to ' + nextStatus + '.'); }
            catch (error) { showToast(error.message || 'Could not update order.'); }
        } else if (action === 'auction-toggle') {
            var auction = data.auctions[index], auctionStatus = auction.status === 'Paused' ? 'Active' : 'Paused';
            try { await window.NostalgiaAPI.admin.update('auctions', auction.id, { status: auctionStatus }); auction.status = auctionStatus === 'Active' ? 'Live' : auctionStatus; renderAuctions(); showToast(auction.title + ' status updated.'); }
            catch (error) { showToast(error.message || 'Could not update auction.'); }
        } else if (action === 'auction-end' || action === 'auction-cancel') {
            var closing = data.auctions[index], ending = action === 'auction-end';
            var agreed = await window.NostalgiaDialogs.confirm(ending ? 'The highest bidder wins and can continue to checkout. This cannot be undone.' : 'The auction closes without a winner and the listing is hidden. This cannot be undone.', { title: ending ? 'End this auction now?' : 'Cancel this auction?', confirmText: ending ? 'End now' : 'Cancel auction', cancelText: 'Go back', tone: 'danger' });
            if (!agreed) return;
            try { await window.NostalgiaAPI.admin.update('auctions', closing.id, { status: ending ? 'ended' : 'cancelled' }); closing.status = ending ? 'Ended' : 'Cancelled'; renderAuctions(); showToast(closing.title + ' status updated.'); }
            catch (error) { showToast(error.message || 'Could not update auction.'); }
        } else if (action === 'feedback-review') {
            var feedback = data.feedback[index];
            try { feedback.status = 'Reviewed'; await saveContactMessageStatus(feedback); renderFeedback(); showToast('Feedback marked as reviewed.'); }
            catch (error) { showToast(error.message || 'Could not update feedback.'); }
        } else if (action === 'report-export') {
            exportReport();
        }
    }
    function exportReport() {
        var rows = [['Period', 'Sales', 'Orders']];
        var rangeButton = contentHost.querySelector('[data-report-range][aria-pressed="true"]');
        var range = rangeButton ? rangeButton.dataset.reportRange : '7d';
        var series = window.adminReportData && window.adminReportData.periods && window.adminReportData.periods[range];
        if (!series) { showToast('No report data is available for export.'); return; }
        series.labels.forEach(function (label, index) { rows.push([label, series.sales[index], series.orders[index]]); });
        var csv = rows.map(function (row) { return row.join(','); }).join('\n');
        var link = document.createElement('a');
        link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
        link.download = 'nostalgia-admin-report-' + range + '.csv';
        document.body.appendChild(link); link.click(); link.remove();
        window.setTimeout(function () { URL.revokeObjectURL(link.href); }, 1000);
        showToast('Report exported.');
    }

    contentHost.addEventListener('click', handleAction);
    loadPageData();
})();

