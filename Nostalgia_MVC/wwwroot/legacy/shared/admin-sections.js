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
        if (/^(published|active)|approved|delivered|completed|live|reviewed|resolved/.test(key)) return 'success';
        if (/unverified/.test(key)) return 'warning';
        if (/pending|awaiting|preparing|new|follow-up|paused|paid/.test(key)) return 'warning';
        if (/reject|suspend|disput|block|cancel/.test(key)) return 'error';
        if (/shipped|auction/.test(key)) return 'gold';
        if (/scheduled|review|confirmed/.test(key)) return 'info';
        return 'muted';
    }
    // "Listings 3 · Sales 2" with each word translated on its own.
    function activity(text) { return String(text).split(' · ').map(function (part) { var m = part.match(/^(\D+) (\d+)$/); return m ? '<span class="admin-fact"><span>' + esc(m[1]) + '</span> <b>' + m[2] + '</b></span>' : '<span class="admin-muted">' + esc(part) + '</span>'; }).join(''); }
    function photoUrl(source) { return !source ? '' : /^(https?:|data:image\/|\/)/i.test(source) ? source : '/legacy/assets/images/' + source; }
    function photo(url) { return '<span class="ph">' + (url ? '<img src="' + esc(url) + '" alt="" loading="lazy" data-photo>' : '') + '</span>'; }
    // A photo that no longer exists leaves the plain tile behind it.
    section.addEventListener('error', function (event) { if (event.target.matches && event.target.matches('[data-photo]')) event.target.remove(); }, true);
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
            if (page === 'settings') { renderKpis([]); await window.NostalgiaAdminSettings(contentHost, showToast); return; }
            var rows = listify(await window.NostalgiaAPI.admin.resource(resource)).slice().sort(newestFirst);
            if (page === 'users') data.users = rows.map(function (x) { var joinedAt = x.createdAt || x.joinedAt || ''; return { id: x.id || x.userId, name: x.name || [x.firstName, x.lastName].filter(Boolean).join(' '), email: x.email, location: x.city || x.location || '', joinedAt: joinedAt, joined: window.NostalgiaTime.date(joinedAt), activity: x.activity || x.activitySummary || '', isAdmin: Boolean(x.isAdministrator), isCourier: Boolean(x.isCourier), isVerified: Boolean(x.isVerified), canVerify: Boolean(x.canVerify), status: x.status || 'Active' }; });
            if (page === 'listings') data.listings = rows.map(function (x) { var date = x.submittedAt || x.createdAt; return Object.assign({}, x, { id: x.id || x.listingId, createdAt: date, title: x.title, seller: x.sellerName || x.seller && x.seller.name || '', category: x.categoryName || x.category || '', price: Number(x.price) || 0, status: String(x.status || 'pending').toLowerCase(), image: photoUrl(x.imageUrl || x.image), type: x.listingType || x.type, condition: x.itemCondition || x.condition, location: x.itemLocation || x.location, date: window.NostalgiaTime.dateTime(date) }); });
            if (page === 'orders') data.orders = rows.map(function (x) { return { createdAt: x.createdAt, id: x.id || x.orderId, number: x.orderNumber || x.id || x.orderId, item: x.listingTitle || x.title || '', image: photoUrl(x.image), buyer: x.buyerName || '', seller: x.sellerName || '', amount: Number(x.totalAmount) || 0, status: x.status || 'Pending', date: window.NostalgiaTime.dateTime(x.createdAt) }; });
            if (page === 'auctions') data.auctions = rows.map(function (x) { var end = window.NostalgiaTime.parse(x.endsAt || x.endTime || Date.now()), status = String(x.status || 'active').toLowerCase(); return { createdAt: x.createdAt || x.startsAt, id: x.id || x.auctionId, image: photoUrl(x.image), title: x.title || x.listing && x.listing.title, seller: x.sellerName || '', bid: Number(x.currentBid || x.price) || 0, bids: Number(x.bidCount || x.bids) || 0, watchers: Number(x.watcherCount || x.participants) || 0, remaining: Math.max(0, Math.floor((end - Date.now()) / 1000)), endsAt: x.endsAt || x.endTime, status: status === 'active' || status === 'live' ? 'Live' : status === 'paused' ? 'Paused' : (status.charAt(0).toUpperCase() + status.slice(1)).replace(/_/g, ' ') }; });
            if (page === 'feedback') data.feedback = rows.map(function (x) { return { createdAt: x.submittedAt || x.createdAt || x.date, id: x.id || x.feedbackId, name: x.name || x.reviewerName || 'Member', email: x.email || '', type: x.type || 'Buyer', rating: x.satisfactionRating || x.rating, subject: x.subject || x.topic || 'Review', message: x.message || x.messageText || x.reviewText || '', date: window.NostalgiaTime.dateTime(x.date || x.submittedAt || x.createdAt), status: x.status === 'In progress' ? 'Follow-up' : x.status === 'Resolved' || x.status === 'Closed' ? 'Reviewed' : x.status || 'New', contactId: x.contactId || null, reply: x.reply || '' }; });
            ({ users: renderUsers, listings: renderListings, orders: renderOrders, auctions: renderAuctions, feedback: renderFeedback })[page]();
            if (page === 'feedback') readContactMessages();
            if (page === 'listings') checkPendingListings();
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
        return panel(title, subtitle, '<div class="admin-table-tools">' + tools + '</div><div class="table-wrap"><table class="dtable"><thead><tr>' + headers.map(function (h) { return '<th>' + h + '</th>'; }).join('') + '</tr></thead><tbody data-admin-rows data-paged="admin-' + page + '">' + rows + '</tbody></table></div><p class="empty" data-admin-empty hidden>' + esc(emptyText || 'No results match your filters.') + '</p>');
    }
    function verifyControl(u, i) {
        if (u.isAdmin || u.isCourier) return '';
        if (u.isVerified) return '<button class="admin-action" data-admin-action="user-verify" data-index="' + i + '">Remove verification</button>';
        if (u.canVerify) return '<button class="admin-action" data-admin-action="user-verify" data-index="' + i + '">Verify</button>';
        return '<button class="admin-action" disabled>Verify</button><small class="admin-verify-note">Needs a confirmed email and a phone number</small>';
    }
    function userRows(records) {
        return records.map(function (u) {
            var i = data.users.indexOf(u);
            return '<tr><td><div class="cell-user"><span class="admin-initials">' + esc(initials(u.name)) + '</span><div class="admin-person-copy"><strong>' + esc(u.name) + '</strong><small>' + esc(u.email) + '</small>' + (u.isVerified ? '<span class="admin-verified">Verified</span>' : '') + '</div></div></td><td>' + esc(u.location) + '</td><td class="muted">' + esc(u.joined) + '</td><td>' + activity(u.activity) + '</td><td>' + pill(u.status) + '</td><td>' + (u.isAdmin ? '<span class="muted">Admin</span>' : '<div class="admin-actions-cell">' + verifyControl(u, i) + '<button class="admin-action" data-admin-action="user-toggle" data-index="' + i + '">' + (u.status === 'Suspended' ? 'Restore' : 'Suspend') + '</button><button class="admin-action" data-admin-action="user-delete" data-index="' + i + '">Delete</button></div>') + '</td></tr>';
        }).join('');
    }
    function listingRows(records) {
        return records.map(function (item) {
            var i = data.listings.indexOf(item);
            var decision = '<button class="admin-action admin-action--primary" data-admin-action="listing-details" data-index="' + i + '">Review details</button>';
            var details = item.image ? '<a href="' + esc(item.image) + '" target="_blank" rel="noopener">Photo</a> · ' : '';
            return '<tr><td><div class="cell-item">' + photo(item.image) + '<div class="strong">' + esc(item.title) + '<small>' + esc(item.category) + ' · ' + details + esc(item.description || '') + '</small></div></div></td><td>' + esc(item.seller || item.owner || 'Seller') + '</td><td class="num strong">' + money(item.price) + '</td><td class="muted">' + esc(item.date || '') + '</td><td>' + pill(item.status) + (item.reviewReason ? '<small class="admin-muted admin-row-reason">' + esc(item.reviewReason) + '</small>' : '') + '<span data-check-badge="' + esc(item.id) + '">' + checkBadge(item) + '</span></td><td>' + decision + '</td></tr>';
        }).join('');
    }
    // What the assistant noticed about each listing, by listing id. It only points things out; the administrator decides.
    var checks = {}, checking = {};
    function checkBadge(item) {
        if (item.status !== 'pending') return '';
        if (checking[item.id]) return '<small class="admin-check-badge is-reading">Checking…</small>';
        var found = checks[item.id];
        if (!found || found.assistantOff && !found.notes.length) return '';
        return found.notes.length ? '<small class="admin-check-badge admin-check-badge--notes">' + (found.notes.length === 1 ? '1 thing to check' : found.notes.length + ' things to check') + '</small>'
            : found.photoRead ? '<small class="admin-check-badge">Nothing unusual</small>' : '';
    }
    function showCheck(id) {
        var item = data.listings.find(function (row) { return String(row.id) === String(id); });
        var badge = contentHost.querySelector('[data-check-badge="' + id + '"]'), box = contentHost.querySelector('[data-check-box="' + id + '"]');
        if (item && badge) badge.innerHTML = checkBadge(item);
        if (item && box) box.innerHTML = checkBox(item);
    }
    async function checkListing(id) {
        if (checking[id]) return;
        checking[id] = true; showCheck(id);
        try { checks[id] = await window.NostalgiaAPI.request('/admin/listings/' + id + '/check', { method: 'POST', body: {} }); }
        catch (_) { checks[id] = { notes: [], reason: '', photoRead: false, assistantOff: true }; }
        delete checking[id]; showCheck(id);
    }
    async function checkPendingListings() {
        var waiting = data.listings.filter(function (item) { return item.status === 'pending'; });
        if (!waiting.length) return;
        try { (await window.NostalgiaAPI.request('/admin/listings/checks')).forEach(function (row) { checks[row.id] = row; showCheck(row.id); }); } catch (_) { return; }
        for (var i = 0; i < waiting.length; i++) {
            if (checks[waiting[i].id] || waiting[i].status !== 'pending') continue;
            await checkListing(waiting[i].id);
            // The model is off: the others wait for the next visit.
            if (checks[waiting[i].id] && checks[waiting[i].id].assistantOff) break;
        }
    }
    function checkBox(item) {
        var found = checks[item.id], arabic = document.documentElement.lang === 'ar', head = '<h3>Assistant’s check</h3>';
        if (checking[item.id]) return head + '<p class="admin-triage-note is-reading">The assistant is looking at this listing…</p>';
        var again = '<button class="admin-action" type="button" data-admin-action="listing-check" data-id="' + esc(item.id) + '">' + (found ? 'Try again' : 'Check this listing') + '</button>';
        if (!found) return head + '<p>Compares the photo with the title, the price with similar items, and reads the text.</p>' + again;
        var notes = found.notes.length ? '<ul data-no-translate dir="auto">' + found.notes.map(function (note) { return '<li>' + esc(arabic ? note.arabic : note.text) + '</li>'; }).join('') + '</ul>' : '';
        if (found.assistantOff) return head + notes + '<p>The assistant is not available now, so the photo and the price were not checked.</p>' + again;
        if (!notes) notes = found.photoRead ? '<p>The photo matches the title, and nothing unusual was found.</p>' : '<p>Nothing unusual was found.</p>';
        var canReturn = found.reason && (item.status === 'pending' || item.status === 'blocked');
        return head + notes + (found.photoRead ? '' : found.notes.some(function (note) { return note.key === 'photo'; }) ? '' : '<p class="admin-check-small">The photo could not be read, so look at it yourself.</p>')
            + (canReturn ? '<button class="admin-action" type="button" data-admin-action="listing-check-reason" data-id="' + esc(item.id) + '">Use these notes as the return reason</button>' : '') + (found.notes.length ? '<p class="admin-check-small">The assistant can be wrong. The decision is yours.</p>' : '');
    }
    function orderRows(records) {
        return records.map(function (order) {
            var i = data.orders.indexOf(order);
            var nextStatus = order.status === 'Preparing' ? 'Picked Up' : order.status === 'Picked Up' ? 'Out for Delivery' : order.status === 'Out for Delivery' ? 'Delivered' : null;
            var action = nextStatus ? '<button class="admin-action" data-admin-action="order-advance" data-index="' + i + '">' + (nextStatus === 'Picked Up' ? 'Confirm pickup' : nextStatus === 'Delivered' ? 'Mark delivered' : 'Out for delivery') + '</button>' : '<a class="admin-action" href="../order-tracking/order-tracking.html?order=' + encodeURIComponent(order.id) + '">Details</a>';
            return '<tr><td class="strong">' + esc(order.number || order.id) + '</td><td><div class="cell-item">' + photo(order.image) + '<div>' + esc(order.item) + '</div></div></td><td>' + esc(order.buyer) + '</td><td class="muted">' + esc(order.seller) + '</td><td class="num strong">' + money(order.amount) + '</td><td>' + pill(order.status) + '</td><td class="muted">' + esc(order.date) + '</td><td>' + action + '</td></tr>';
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
        contentHost.innerHTML = '<article class="panel span-12 admin-data-panel"><div class="panel-head"><div><h3>Auction room</h3><p>Search auctions and monitor their current status.</p></div><span class="pill pill--gold" data-auction-count></span></div><div class="admin-table-tools admin-auction-tools"><label class="search">' + icon('gavel') + '<input type="search" data-auction-search placeholder="Search auction or seller" aria-label="Search auctions"></label><select class="select" data-auction-status aria-label="Filter auction status"><option value="all">All statuses</option><option>Live</option><option>Paused</option><option>Ended</option><option>Pending approval</option><option>Cancelled</option></select><span class="admin-muted">Newest first</span></div><div class="admin-auction-grid" data-auction-grid data-paged="admin-auctions" data-paged-cards></div><p class="empty" data-auction-empty hidden>No auctions match your filters.</p></article>';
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
                return '<article class="admin-auction-card"><div class="admin-auction-top">' + photo(item.image) + '<div><h3 data-no-translate dir="auto">' + esc(item.title) + '</h3><p>Seller: ' + esc(item.seller) + '</p></div>' + pill(item.status) + '</div><div class="admin-auction-stats"><span>' + (item.status === 'Ended' ? (item.bids ? 'Final price' : 'Starting price') : 'Current bid') + '<strong>' + money(item.bid) + '</strong></span><span>Bids<strong>' + item.bids + '</strong></span><span>Watching<strong>' + item.watchers + '</strong></span></div><div class="admin-auction-actions"><span class="live-pill">' + (item.status === 'Live' ? 'Ends in' : item.status === 'Ended' ? 'Ended on' : 'Was due to end') + ' <strong data-auction-time="' + i + '">' + (item.status === 'Live' ? formatRemaining(item.remaining) : esc(window.NostalgiaTime.dateTime(item.endsAt))) + '</strong></span>' + (canToggle ? '<button class="admin-action" data-admin-action="auction-toggle" data-index="' + i + '">' + (item.status === 'Paused' ? 'Resume' : 'Pause') + '</button><button class="admin-action" data-admin-action="auction-end" data-index="' + i + '">End now</button><button class="admin-action admin-action--danger" data-admin-action="auction-cancel" data-index="' + i + '">Cancel auction</button>' : '') + '</div></article>';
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
        contentHost.innerHTML = '<article class="panel span-8 admin-data-panel"><div class="panel-head"><div><h3>Marketplace performance</h3><p>Sales over time</p></div><div class="seg" role="group" aria-label="Report period"><button type="button" data-report-range="7d" aria-pressed="true">7D</button><button type="button" data-report-range="30d" aria-pressed="false">30D</button><button type="button" data-report-range="90d" aria-pressed="false">90D</button><button type="button" data-report-range="12m" aria-pressed="false">12M</button></div></div><div class="admin-report-chart" id="admin-report-chart"></div></article><article class="panel span-4 admin-data-panel"><div class="panel-head"><div><h3>Category mix</h3><p>Sales by category</p></div></div><div id="admin-category-chart" class="admin-report-chart"></div></article><article class="panel span-12 admin-data-panel report-maker" data-report-maker></article>';
        drawReport(reportRange);
        window.NostalgiaReportMaker(contentHost.querySelector('[data-report-maker]'));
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
        var labels = series.labels;
        window.NC.line(document.getElementById('admin-report-chart'), { labels: labels, height: 280, format: window.NC.fmt.moneyCompact, tipFormat: window.NC.fmt.money, label: 'Sales over time', series: [{ name: 'Sales', color: '#8E3B46', values: series.sales }] });
        var colors = ['#8E3B46', '#C9952B', '#3B6FB6', '#D9774A', '#00857A'];
        var categoryTotal = (snapshot.categoryMix || []).reduce(function (total, item) { return total + (Number(item.value) || 0); }, 0);
        var categoryItems = (snapshot.categoryMix || []).map(function (item, index) { return { name: item.name || item.category, value: Number(item.value) || 0, color: colors[index] }; });
        if (categoryItems.length > 5) categoryItems = categoryItems.slice(0, 4).concat({ name: 'Other categories', value: categoryItems.slice(4).reduce(function (sum, item) { return sum + item.value; }, 0), color: '#a99a93' });
        if (!categoryItems.length) document.getElementById('admin-category-chart').textContent = 'No category data available.';
        else window.NC.donut(document.getElementById('admin-category-chart'), { items: categoryItems, format: money, centerValue: money(categoryTotal), centerLabel: 'Total sales', tipName: 'Sales', label: 'Category mix' });
    }
    function syncContactMessages() {
        // Contact messages and reviews are supplied by the admin API resource.
    }
    async function saveContactMessageStatus(item) { if (item.id) await window.NostalgiaAPI.admin.update(item.contactId ? 'contact-messages' : 'feedback', item.id, { status: item.status }); }
    // Opens on the messages when one of them is new; the choice is the administrator's after that.
    var feedbackTab = '';
    // What the assistant found in each contact message: { id: { kind, priority, reply } }.
    var triage = {}, triageKinds = [], triageState = '';
    var priorities = [['Urgent', 'error'], ['Needs a reply', 'gold'], ['Can wait', 'muted']];
    async function readContactMessages() {
        if (!data.feedback.some(function (item) { return item.contactId; })) return;
        triageState = 'reading'; showTriageNote();
        try {
            var before = Infinity, result;
            do {
                result = await window.NostalgiaAPI.request('/admin/contact-messages/triage', { method: 'POST', body: {} });
                result.rows.forEach(function (row) { triage[row.id] = row; });
                triageKinds = result.kinds;
                if (result.assistantOff || result.remaining >= before) break;
                before = result.remaining;
            } while (before > 0);
            triageState = result.assistantOff ? 'off' : 'done';
        } catch (_) { triageState = 'off'; }
        // A reply someone is already writing stays as it is.
        if (!contentHost.querySelector('[data-reply]:focus')) renderFeedbackList();
        showTriageNote();
    }
    function showTriageNote() {
        var note = contentHost.querySelector('[data-triage-note]');
        if (!note) return;
        note.hidden = feedbackTab !== 'contact' || !triageState;
        note.classList.toggle('is-reading', triageState === 'reading');
        note.textContent = triageState === 'reading' ? 'The assistant is reading the new messages…'
            : triageState === 'off' ? 'The assistant is not available now, so new messages are shown by date.'
            : 'Sorted by importance. In each group, the message that has waited longest comes first.';
    }
    /** Open messages by importance, the longest wait first; finished ones follow, newest first. */
    function byImportance(a, b) {
        function group(item) { return item.status === 'Reviewed' ? 9 : triage[item.contactId] ? triage[item.contactId].priority : 1; }
        return group(a) - group(b) || (a.status === 'Reviewed' ? newestFirst(a, b) : newestFirst(b, a));
    }
    function replyBox(item) {
        var found = triage[item.contactId];
        if (item.status === 'Reviewed') return item.reply ? '<details class="admin-reply"><summary>Reply sent</summary><p class="admin-reply-sent" dir="auto" data-no-translate>' + esc(item.reply) + '</p></details>' : '';
        if (!found) return '';
        var options = triageKinds.map(function (kind) { return '<option value="' + esc(kind.key) + '"' + (kind.key === found.kind ? ' selected' : '') + '>' + esc(kind.label) + '</option>'; }).join('');
        return '<details class="admin-reply" data-reply-for="' + item.contactId + '"><summary>Suggested reply</summary><div class="admin-reply-body"><label class="admin-reply-kind"><span>This message is about</span><select class="select" data-triage-kind>' + options + '</select></label><textarea data-reply dir="auto" data-no-translate aria-label="Reply">' + esc(found.reply) + '</textarea><div class="admin-actions-cell"><button type="button" class="admin-action admin-action--primary" data-reply-send>Send reply</button><button type="button" class="admin-action" data-reply-copy>Copy reply</button></div></div></details>';
    }
    function fitReply(box) { box.style.height = 'auto'; box.style.height = box.scrollHeight + 2 + 'px'; }
    window.addEventListener('resize', function () { contentHost.querySelectorAll('.admin-reply[open] [data-reply]').forEach(fitReply); });
    async function copyReply(text) {
        try { await navigator.clipboard.writeText(text); return true; } catch (_) { return false; }
    }
    contentHost.addEventListener('toggle', function (event) {
        if (event.target.matches && event.target.matches('.admin-reply[open]') && event.target.querySelector('[data-reply]')) fitReply(event.target.querySelector('[data-reply]'));
    }, true);
    contentHost.addEventListener('input', function (event) { if (event.target.matches('[data-reply]')) fitReply(event.target); });
    contentHost.addEventListener('change', async function (event) {
        if (!event.target.matches('[data-triage-kind]')) return;
        var id = event.target.closest('[data-reply-for]').dataset.replyFor;
        try {
            triage[id] = await window.NostalgiaAPI.request('/admin/contact-messages/' + id + '/triage', { method: 'PUT', body: { kind: event.target.value } });
            renderFeedbackList();
            var box = contentHost.querySelector('[data-reply-for="' + id + '"]');
            if (box) { box.open = true; fitReply(box.querySelector('[data-reply]')); box.scrollIntoView({ block: 'nearest' }); }
        } catch (error) { event.target.value = triage[id].kind; showToast(error.message || 'Could not update this message.'); }
    });
    contentHost.addEventListener('click', async function (event) {
        var send = event.target.closest('[data-reply-send]'), copy = event.target.closest('[data-reply-copy]');
        if (!send && !copy) return;
        var box = event.target.closest('[data-reply-for]'), text = box.querySelector('[data-reply]').value.trim();
        if (copy) { showToast(await copyReply(text) ? 'Reply copied.' : 'The reply could not be copied. Select the text and copy it.'); return; }
        var item = data.feedback.find(function (row) { return String(row.contactId) === box.dataset.replyFor; });
        var agreed = await window.NostalgiaDialogs.confirm('The reply goes to ' + item.email + ' from the Nostalgia email.', { title: 'Send this reply?', confirmText: 'Send reply', cancelText: 'Go back' });
        if (!agreed) return;
        send.disabled = true; send.textContent = 'Sending…';
        try {
            await window.NostalgiaAPI.request('/admin/contact-messages/' + item.contactId + '/reply', { method: 'POST', body: { text: text } });
            item.status = 'Reviewed'; item.reply = text;
            renderFeedback(); showToast('Reply sent.');
        } catch (error) {
            send.disabled = false; send.textContent = 'Send reply';
            window.NostalgiaDialogs.alert(error.message || 'The email could not be sent. Try again, or copy the reply and send it from your own email.', { title: 'Reply not sent', tone: 'error' });
        }
    });
    function renderFeedback() {
        syncContactMessages();
        var contacts = data.feedback.filter(function (item) { return item.contactId; });
        var newContacts = contacts.filter(function (item) { return item.status === 'New'; }).length;
        if (!feedbackTab) feedbackTab = newContacts ? 'contact' : 'feedback';
        var awaiting = data.feedback.filter(function (item) { return item.status === 'New' || item.status === 'Follow-up'; }).length;
        var rated = data.feedback.filter(function (item) { return Number(item.rating) > 0; });
        var average = rated.length ? rated.reduce(function (sum, item) { return sum + Number(item.rating); }, 0) / rated.length : 0;
        renderKpis([{ label: 'Average rating', value: average.toFixed(1) + ' / 5', note: rated.length + ' rated responses', icon: 'star' }, { label: 'Contact messages', value: String(contacts.length), note: newContacts + ' new', icon: 'users' }, { label: 'Needs attention', value: String(awaiting), note: 'new or follow-up', icon: 'flag' }, { label: 'Reviewed', value: String(data.feedback.filter(function (item) { return item.status === 'Reviewed'; }).length), note: 'records reviewed', icon: 'check' }]);
        contentHost.innerHTML = '<article class="panel span-12 admin-data-panel"><div class="panel-head"><div><h3>Feedback &amp; contact messages</h3><p>Manage marketplace reviews and contact inquiries</p></div></div>' +
            '<div class="admin-feedback-tabs" role="tablist" aria-label="Message type"><button type="button" role="tab" data-feedback-tab="feedback">Feedback</button><button type="button" role="tab" data-feedback-tab="contact">Contact messages</button></div>' +
            '<div class="admin-table-tools"><label class="search">' + icon('star') + '<input type="search" data-feedback-search placeholder="Search name, email, subject or message" aria-label="Search messages"></label><select class="select" data-feedback-filter aria-label="Filter status"><option value="all">All statuses</option><option>New</option><option>Follow-up</option><option>Reviewed</option></select></div>' +
            '<p class="admin-triage-note" data-triage-note role="status" hidden></p><div class="admin-feedback-list" data-feedback-list data-paged="admin-messages" role="tabpanel"></div><p class="empty" data-feedback-empty hidden>No messages match your filters.</p></article>';
        contentHost.querySelectorAll('[data-feedback-tab]').forEach(function (button) {
            button.setAttribute('aria-selected', String(button.dataset.feedbackTab === feedbackTab));
            button.addEventListener('click', function () {
                feedbackTab = button.dataset.feedbackTab;
                contentHost.querySelectorAll('[data-feedback-tab]').forEach(function (tab) { tab.setAttribute('aria-selected', String(tab === button)); });
                renderFeedbackList(); showTriageNote();
            });
        });
        renderFeedbackList(); showTriageNote();
        contentHost.querySelector('[data-feedback-search]').addEventListener('input', renderFeedbackList);
        contentHost.querySelector('[data-feedback-filter]').addEventListener('change', renderFeedbackList);
    }
    function renderFeedbackList() {
        var q = (contentHost.querySelector('[data-feedback-search]').value || '').trim().toLowerCase();
        var status = contentHost.querySelector('[data-feedback-filter]').value;
        var matches = data.feedback.filter(function (item) { return (feedbackTab === 'contact' ? Boolean(item.contactId) : !item.contactId) && (status === 'all' || item.status === status) && (!q || (item.name + ' ' + item.email + ' ' + item.type + ' ' + item.subject + ' ' + item.message).toLowerCase().indexOf(q) > -1); });
        if (feedbackTab === 'contact') matches.sort(byImportance);
        contentHost.querySelector('[data-feedback-list]').innerHTML = matches.map(function (item) {
            var i = data.feedback.indexOf(item);
            var found = item.contactId && item.status !== 'Reviewed' && triage[item.contactId], kind = found && triageKinds.find(function (row) { return row.key === found.kind; });
            var marker = found ? '<span class="admin-triage-tags"><span class="pill pill--' + priorities[found.priority][1] + '">' + priorities[found.priority][0] + '</span>' + (kind ? '<span class="admin-contact-tag">' + esc(kind.label) + '</span>' : '') + '</span>' : item.contactId ? '<span class="admin-contact-tag">Contact Us</span>' : '<span class="admin-rating" aria-label="' + item.rating + ' out of 5">' + String(item.rating) + '/5</span>';
            var sender = item.contactId && item.email ? '<a class="admin-contact-email" href="mailto:' + esc(item.email) + '">' + esc(item.email) + '</a>' : '';
            var action = item.contactId && item.email && !found && !item.reply ? '<a class="admin-action admin-action--primary" href="mailto:' + esc(item.email) + '?subject=' + encodeURIComponent('Re: ' + item.subject) + '">Reply by email</a>' : '';
            var reviewAction = item.contactId ? '<button class="admin-action" data-admin-action="feedback-review" data-index="' + i + '"' + (item.status === 'Reviewed' ? ' disabled' : '') + '>' + (item.status === 'Reviewed' ? 'Reviewed' : 'Mark reviewed') + '</button>' : '';
            return '<article class="admin-feedback-card' + (item.contactId ? ' admin-feedback-card--contact' : '') + (found && found.priority === 0 ? ' is-urgent' : '') + '"><div class="admin-feedback-card-head"><div class="admin-feedback-person"><span class="admin-initials">' + esc(initials(item.name)) + '</span><div><strong>' + esc(item.name) + ' <span class="admin-muted">- ' + esc(item.type) + '</span></strong><small><span>' + esc(item.subject) + '</span> · ' + esc(item.date) + '</small>' + sender + '</div></div>' + marker + '</div><p dir="auto">' + esc(item.message) + '</p><div class="admin-feedback-meta">' + pill(item.status) + '<div class="admin-actions-cell">' + action + reviewAction + '</div></div>' + replyBox(item) + '</article>';
        }).join('');
        contentHost.querySelector('[data-feedback-empty]').hidden = matches.length > 0;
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
        if (action === 'user-verify') {
            var person = data.users[index], verified = !person.isVerified;
            button.disabled = true;
            try { await window.NostalgiaAPI.request('/admin/users/' + encodeURIComponent(person.id) + '/verified', { method: 'PUT', body: { verified: verified } }); await loadPageData(); renderUsers(); showToast(verified ? 'Member verified.' : 'Verification removed.'); }
            catch (error) { button.disabled = false; showToast(error.message || 'Could not update this member.'); }
        } else if (action === 'user-delete') {
            var leaving = data.users[index], where = '/admin/users/' + encodeURIComponent(leaving.id);
            button.disabled = true;
            try {
                var found = await window.NostalgiaAPI.request(where + '/deletion');
                if (found.problem) await window.NostalgiaDialogs.alert(found.problem, { title: 'This account cannot be deleted' });
                else if (await window.NostalgiaDialogs.confirm('The account of ' + leaving.name + ' (' + leaving.email + ') is removed from the database with its listings (' + found.listings + ') and messages (' + found.messages + '). This cannot be undone.', { title: 'Delete this account for good?', confirmText: 'Delete account', cancelText: 'Go back', tone: 'danger' })) {
                    await window.NostalgiaAPI.request(where, { method: 'DELETE' });
                    await loadPageData(); renderUsers(); showToast('Account deleted.');
                }
            } catch (error) { showToast(error.message || 'Could not delete this account.'); }
            button.disabled = false;
        } else if (action === 'user-toggle') {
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
            if (item.status !== 'sold') {
                var checkHost = document.createElement('section'); checkHost.className = 'admin-check'; checkHost.dataset.checkBox = item.id; checkHost.innerHTML = checkBox(item);
                detailsHost.insertBefore(checkHost, detailsHost.querySelector('.admin-listing-facts'));
            }
            var storyHost = document.createElement('section'); storyHost.hidden = true; detailsHost.appendChild(storyHost);
            window.NostalgiaStory.load(storyHost, item.id);
            var reasonControl = detailDialog.querySelector('.admin-listing-reason');
            var errorNode = detailDialog.querySelector('[data-listing-error]');
            reasonControl.hidden = !isReviewable; errorNode.hidden = true; detailDialog.querySelector('[data-listing-reason]').value = ''; detailDialog.querySelector('[data-listing-reason]').style.height = '';
            detailDialog.querySelector('[data-admin-action="listing-approve"]').hidden = !isReviewable;
            detailDialog.querySelector('[data-admin-action="listing-block"]').hidden = !isReviewable;
            detailDialog.querySelectorAll('[data-admin-action="listing-approve"], [data-admin-action="listing-block"]').forEach(function (button) { button.dataset.index = String(index); });
            detailDialog.showModal();
        } else if (action === 'listing-check') {
            await checkListing(button.dataset.id);
        } else if (action === 'listing-check-reason') {
            var reasonBox = contentHost.querySelector('[data-listing-reason]');
            reasonBox.value = checks[button.dataset.id].reason;
            contentHost.querySelector('[data-listing-error]').hidden = true;
            reasonBox.style.height = 'auto'; reasonBox.style.height = reasonBox.scrollHeight + 2 + 'px';
            reasonBox.focus({ preventScroll: true }); reasonBox.scrollIntoView({ block: 'center', behavior: 'smooth' });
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
        }
    }
    contentHost.addEventListener('click', handleAction);
    var toMaker = document.querySelector('[data-to-report-maker]');
    if (toMaker) toMaker.addEventListener('click', function () { var maker = contentHost.querySelector('[data-report-maker]'); if (maker) maker.scrollIntoView({ block: 'start', behavior: 'smooth' }); });
    loadPageData();
})();

