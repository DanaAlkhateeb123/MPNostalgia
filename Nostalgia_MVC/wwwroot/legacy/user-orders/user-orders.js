/* My Orders (buying + selling), loaded from the authenticated API session. */
(function () {
    'use strict';
    var auth = window.NostalgiaAuth;
    if (!auth) return;
    auth.ready.then(function (user) {
    if (!user) { document.getElementById('page-gate').hidden = false; return; }
    document.getElementById('page-app').hidden = false;

    var NC = window.NC, fmt = NC.fmt;
    function $(id) { return document.getElementById(id); }
    function sum(a) { return a.reduce(function (x, y) { return x + y; }, 0); }
    function escapeHtml(value) { return String(value == null ? '' : value).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
    function orderMoney(value) { return Number(value).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' JD'; }
    function toast(m) { var t = document.createElement('div'); t.className = 'd-toast'; t.textContent = m; $('toasts').appendChild(t); setTimeout(function () { t.classList.add('is-out'); setTimeout(function () { t.remove(); }, 320); }, 2800); }
    var ICON = {
        bag: '<path d="M5 8h14l-1 12H6zM9 8V6a3 3 0 0 1 6 0v2"/>', box: '<path d="M4 7.5 12 3l8 4.5v9L12 21l-8-4.5z"/><path d="m4.5 7.7 7.5 4.2 7.5-4.2M12 12v9"/>',
        truck: '<path d="M3 7h11v11H3zM14 11h4l3 3v4h-7z"/><circle cx="7.5" cy="18.5" r="1.5"/><circle cx="17.5" cy="18.5" r="1.5"/>',
        money: '<circle cx="12" cy="12" r="9"/><path d="M12 6.5v11M9.3 9.6c0-1 1.1-1.6 2.7-1.6s2.7.6 2.7 1.7c0 2.2-5.4 1.1-5.4 3.5 0 1.1 1.1 1.8 2.7 1.8s2.7-.7 2.7-1.7"/>',
        check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>', clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'
    };
    function svg(n) { return '<svg viewBox="0 0 24 24" aria-hidden="true">' + ICON[n] + '</svg>'; }

    var FILTERS = ['Pending', 'Order Confirmed', 'Preparing', 'Offer Pending', 'Unassigned', 'Courier Assigned', 'Pickup In Progress', 'Picked Up', 'Out for Delivery', 'Delivered', 'Completed', 'Cancelled'];
    var STEPS = ['Order Confirmed', 'Preparing', 'Courier Assigned', 'Picked Up', 'Out for Delivery', 'Delivered'];
    var STATUS = { 'Order Confirmed': [0, 'info'], 'Paid': [0, 'info'], 'Preparing': [1, 'warning'], 'Offer Pending': [1, 'warning'], 'Unassigned': [1, 'warning'], 'Courier Assigned': [2, 'gold'], 'Pickup In Progress': [2, 'gold'], 'Picked Up': [3, 'gold'], 'Out for Delivery': [4, 'gold'], 'On the way': [4, 'gold'], 'Delivered Awaiting Buyer': [5, 'success'], 'Delivered': [5, 'success'], 'Completed': [5, 'success'], 'Cancelled': [0, 'muted'], 'Pending': [0, 'muted'] };
    var BUY = [], SELL = [];

    var state = { mode: new URLSearchParams(window.location.search).get('view') === 'selling' ? 'selling' : 'buying', status: 'all', q: '' };
    function data() { return state.mode === 'buying' ? BUY : SELL; }
    function normalizeOrders(rows, side) {
        return (Array.isArray(rows) ? rows : rows && rows.items || []).map(function (o) {
            var rawStatus = String(o.status || o.st || 'Paid');
            var status = rawStatus.toLowerCase().replace(/[_-]/g, ' ');
            status = status.replace(/\b\w/g, function (c) { return c.toUpperCase(); });
            if (status === 'Shipped') status = 'Picked Up';
            if (status === 'In Transit') status = 'Out for Delivery';
            if (status === 'Out For Delivery') status = 'Out for Delivery';
            if (status === 'Pickup Scheduled') status = 'Preparing';
            if (status === 'Delivery Confirmed') status = 'Delivered';
            if (status === 'Delivered Awaiting Buyer') status = 'Delivered';
            var deliveryStatus = o.deliveryStatus || '';
            if (side === 'selling' && status === 'Preparing' && (deliveryStatus === 'Offer Pending' || deliveryStatus === 'Unassigned')) status = deliveryStatus;
            
            if (status === 'Awaiting Payment') status = 'Pending';
            if (!STATUS[status]) status = 'Pending';
            var date = o.createdAt || o.date;
            return { pickupScheduled: o.pickupScheduled === true, pickupNotificationId: o.pickupNotificationId, itemPrice: o.itemPrice == null ? null : Number(o.itemPrice), commission: o.commissionAmount == null ? null : Number(o.commissionAmount), id: String(o.id || o.orderId), number: String(o.orderNumber || o.id || o.orderId), t: o.listingTitle || o.title || 'Marketplace item', who: side === 'buying' ? o.sellerName || 'Seller' : o.buyerName || 'Nostalgia buyer', city: o.city || o.deliveryCity || '', price: Number(side === 'buying' ? (o.totalAmount != null ? o.totalAmount : o.price) : (o.sellerNetAmount != null ? o.sellerNetAmount : o.sellerPayout != null ? o.sellerPayout : o.totalAmount != null ? o.totalAmount : o.price)) || 0, rating: o.sellerRating == null ? null : Number(o.sellerRating), payoutStatus: o.payoutStatus || null, deliveryStatus: deliveryStatus, assignedCourierName: o.assignedCourierName || '', st: status, payable: side === 'buying' && rawStatus === 'Awaiting Payment' && o.paymentMethod === 'JoPACC Demo', cancelable: side === 'buying' && o.buyerCanCancel === true, paymentStatus: o.paymentStatus || 'Pending', refundAmount: Number(o.refundAmount) || 0, refundStatus: o.refundStatus || 'None', buyerConfirmedDelivery: o.buyerConfirmedDelivery === true, hasReview: o.hasReview === true, date: date ? window.NostalgiaTime.date(date) : '', ph: '#e8d6c6', icon: 'bag', auction: Boolean(o.auctionId), image: o.imageUrl || '' };
        });
    }
    async function loadOrders(side) {
        var orders = await window.NostalgiaAPI.orders.list({ direction: side });
        if (side === 'buying') BUY = normalizeOrders(orders, side); else SELL = normalizeOrders(orders, side);
    }

    function renderKpis() {
        var d = data(), buying = state.mode === 'buying';
        var active = d.filter(function (o) { return o.st !== 'Completed' && o.st !== 'Cancelled'; }).length;
        var placed = d.filter(function (o) { return o.st !== 'Cancelled'; });
        var total = sum(placed.map(function (o) { return o.price; }));
        var done = d.filter(function (o) { return o.st === 'Delivered' || o.st === 'Completed'; }).length;
        var ratings = d.filter(function (o) { return Number.isFinite(o.rating); });
        var averageRating = ratings.length ? ratings.reduce(function (sum, o) { return sum + o.rating; }, 0) / ratings.length : null;
        var list = buying ? [
            ['Active orders', active, 'truck', '', 'On their way to you'], ['Total spent', total, 'money', 'JOD ', 'Across ' + placed.length + ' orders'],
            ['Delivered', done, 'check', '', 'Items in your hands'], ['Orders placed', d.length, 'bag', '', 'All your purchases']
        ] : [
            ['To ship', d.filter(function (o) { return o.st === 'Order Confirmed' || o.st === 'Preparing'; }).length, 'box', '', 'Waiting for you'], ['Sales amount', total, 'money', 'JOD ', 'From all your sales'],
            ['Items sold', placed.length, 'bag', '', 'Orders for your listings'], ['Avg. rating', averageRating, 'check', '', ratings.length ? 'From completed orders' : 'No ratings yet', 1]
        ];
        $('kpi-grid').innerHTML = list.map(function (k, i) {
            return '<article class="kpi span-3" style="animation: dash-rise .7s var(--ease-out) both; animation-delay:' + i * 70 + 'ms"><div class="kpi-top"><span class="kpi-label">' + k[0] + '</span><span class="kpi-icon">' + svg(k[2]) + '</span></div><p class="kpi-value" data-k="' + i + '">0</p><div class="kpi-note">' + k[4] + '</div></article>';
        }).join('');
        list.forEach(function (k, i) { var value = document.querySelector('[data-k="' + i + '"]'); if (k[1] == null) value.textContent = '—'; else NC.countUp(value, k[1], { prefix: k[3], decimals: k[5] || 0, duration: 1100 }); });
    }

    function renderChips() {
        var d = data(), counts = { all: d.length };
        FILTERS.forEach(function (s) { counts[s] = d.filter(function (o) { return o.st === s; }).length; });
        $('status-chips').innerHTML = ['all'].concat(FILTERS).map(function (s) {
            return '<button class="chip" type="button" data-s="' + s + '" aria-pressed="' + (state.status === s) + '">' + (s === 'all' ? 'All' : s) + '<b>' + counts[s] + '</b></button>';
        }).join('');
    }

    function renderList() {
        var buying = state.mode === 'buying', q = state.q.toLowerCase();
        var rows = data().filter(function (o) { return (state.status === 'all' || o.st === state.status) && (!q || (o.t + o.id + o.who).toLowerCase().indexOf(q) > -1); });
        $('order-list').innerHTML = rows.map(function (o, i) {
            var idx = (STATUS[o.st] || STATUS.Pending)[0];
            var steps = STEPS.map(function (s, n) { return '<div class="step ' + (o.st !== 'Cancelled' && (n < idx || o.st === 'Completed') ? 'is-done' : o.st !== 'Cancelled' && n === idx ? 'is-current' : '') + '" style="--n:' + n + '"><i></i><span>' + s + '</span></div>'; }).join('');
            var actions = buying
                ? (o.st === 'Completed' ? '<span class="order-cancel-note">Order completed</span>' + (o.hasReview ? '<span class="order-cancel-note">Feedback submitted</span>' : '<a class="d-btn d-btn--ghost d-btn--sm" href="../feedback/feedback.html?order=' + encodeURIComponent(o.id) + '">Leave feedback</a>') : o.st === 'Delivered' ? '<a class="d-btn d-btn--ghost d-btn--sm" href="../order-tracking/order-tracking.html?order=' + encodeURIComponent(o.id) + '">Track order</a><button class="d-btn d-btn--sm" type="button" data-confirm-received="' + escapeHtml(o.id) + '">Confirm received</button>' : o.st === 'Cancelled' ? '<span class="order-cancel-note">This order was cancelled.</span>' + (o.refundStatus === 'Pending' && o.refundAmount > 0 ? '<span class="order-cancel-note">Refund of ' + fmt.money(o.refundAmount) + ' is pending; the 5% item commission is retained.</span>' : '') : '<a class="d-btn d-btn--sm" href="../order-tracking/order-tracking.html?order=' + encodeURIComponent(o.id) + '">Track order</a>' + (o.payable ? '<button class="d-btn d-btn--sm" type="button" data-pay="' + escapeHtml(o.id) + '">Complete demo payment</button>' : '') + (o.cancelable ? '<button class="d-btn d-btn--ghost d-btn--sm" type="button" data-cancel="' + escapeHtml(o.id) + '">Cancel order</button>' : ''))
                : (o.st === 'Order Confirmed' ? (o.pickupScheduled
                    ? '<button class="d-btn d-btn--sm" type="button" data-prepare="' + escapeHtml(o.id) + '">Start preparing</button>'
                    : '<a class="d-btn d-btn--sm" href="../notifications/notifications.html' + (o.pickupNotificationId ? '?pickup=' + encodeURIComponent(o.pickupNotificationId) : '') + '">Arrange pickup</a><button class="d-btn d-btn--ghost d-btn--sm" type="button" disabled title="Save pickup details first">Start preparing</button>') : (o.st === 'Preparing' || o.st === 'Offer Pending' || o.st === 'Unassigned' || o.st === 'Courier Assigned' || o.st === 'Pickup In Progress') ? (o.st === 'Preparing' ? '<span class="order-cancel-note">Preparing for Courier pickup</span>' : '<span class="order-cancel-note">' + escapeHtml(o.st === 'Offer Pending' ? 'Finding an available Courier' : o.st === 'Unassigned' ? 'Waiting for admin to assign a Courier' : o.st === 'Pickup In Progress' ? 'Courier arrived for pickup' : 'Courier assigned') + '</span>') + (o.assignedCourierName && (o.st === 'Courier Assigned' || o.st === 'Pickup In Progress') ? '<span class="order-cancel-note">' + escapeHtml(o.assignedCourierName) + '</span>' : '') + (o.st === 'Courier Assigned' || o.st === 'Pickup In Progress' ? '<button class="d-btn d-btn--ghost d-btn--sm" type="button" data-pickup-code="' + escapeHtml(o.id) + '">Show pickup code</button>' : '') + '<a class="d-btn d-btn--ghost d-btn--sm" href="../order-tracking/order-tracking.html?order=' + encodeURIComponent(o.id) + '">Track order</a>' : '<a class="d-btn d-btn--ghost d-btn--sm" href="../order-tracking/order-tracking.html?order=' + encodeURIComponent(o.id) + '">View tracking</a>');
            return '<li class="order" style="--d:' + i * 60 + 'ms"><div class="order-main"><span class="order-img" style="--ph:' + o.ph + '">' + svg(o.icon) + '</span>' +
                '<div><h4 class="order-title">' + escapeHtml(o.t) + '</h4><div class="order-meta"><span>#' + escapeHtml(o.number) + '</span><span>' + (buying ? 'Seller: ' : 'Buyer: ') + escapeHtml(o.who) + ' · ' + escapeHtml(o.city) + '</span><span>' + escapeHtml(o.date) + '</span>' + (o.auction ? '<span class="pill pill--gold" style="padding:1px 8px">Auction</span>' : '') + '</div></div>' +
                '<div class="order-price"><strong>' + orderMoney(o.price) + '</strong><small class="order-payout-status">' + (buying ? 'Total paid / due' : 'Your net amount') + '</small>' + (!buying && o.itemPrice != null && o.commission != null ? '<small class="order-payout-status">Item: ' + orderMoney(o.itemPrice) + ' · Commission: ' + orderMoney(o.commission) + '</small>' : '') + '<span class="pill pill--' + (STATUS[o.st] || STATUS.Pending)[1] + '">' + escapeHtml(o.st) + '</span>' + (buying ? '' : (o.deliveryStatus ? '<small class="order-payout-status">Delivery: ' + escapeHtml(o.deliveryStatus) + '</small>' : '') + '<small class="order-payout-status">Payout: ' + escapeHtml(o.payoutStatus || 'Pending') + '</small>') + '</div></div>' +
                '<div class="steps">' + steps + '</div><div class="order-foot">' + actions + '</div></li>';
        }).join('');
        $('order-empty').hidden = rows.length > 0;
        // let the progress bars animate in
        requestAnimationFrame(function () { requestAnimationFrame(function () { $('order-list').querySelectorAll('.step').forEach(function (s) { s.classList.add('go'); }); }); });
    }

    async function renderChart() {
        var buying = state.mode === 'buying';
        $('chart-title').textContent = buying ? 'Spending' : 'Earnings';
        $('chart-total-label').textContent = buying ? 'Spent in 6 months' : 'Earned in 6 months';
        $('month-chart').textContent = 'Loading order history…';
        try {
            var summary = await window.NostalgiaAPI.orders.analytics({ direction: state.mode });
            var labels = summary.labels || [], values = summary.values || [];
            $('chart-total').textContent = summary.totalAmount == null ? '—' : fmt.money(summary.totalAmount);
            if (!labels.length || !values.length) { $('month-chart').textContent = 'No order history is available for this period.'; return; }
            NC.bars($('month-chart'), { labels: labels, values: values, height: 210, color: buying ? NC.colors[0] : '#B88932', name: buying ? 'Spent' : 'Sales', format: fmt.moneyCompact, tipFormat: fmt.money, label: 'Monthly totals' });
        } catch (error) { $('chart-total').textContent = '—'; $('month-chart').textContent = error.message || 'Order history could not be loaded.'; }
    }

    function renderAll() {
        $('list-title').textContent = state.mode === 'buying' ? 'Purchases' : 'Sales';
        $('list-sub').textContent = state.mode === 'buying' ? "Everything you've ordered" : 'Orders from people who bought your items';
        renderKpis(); renderChips(); renderList(); renderChart();
    }

    $('mode-seg').addEventListener('click', async function (e) {
        var b = e.target.closest('[data-mode]'); if (!b || b.dataset.mode === state.mode) return;
        state.mode = b.dataset.mode; state.status = 'all';
        $('mode-seg').querySelectorAll('button').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
        try { await loadOrders(state.mode); renderAll(); } catch (error) { toast(error.message || 'Could not load orders.'); }
    });
    $('status-chips').addEventListener('click', function (e) { var b = e.target.closest('[data-s]'); if (!b) return; state.status = b.dataset.s; renderChips(); renderList(); });
    $('order-search').addEventListener('input', function (e) { state.q = e.target.value.trim(); renderList(); });
    $('order-list').addEventListener('click', async function (e) {
        var receivedButton = e.target.closest('[data-confirm-received]');
        if (receivedButton) {
            var receivedId = receivedButton.dataset.confirmReceived;
            receivedButton.disabled = true;
            try {
                await window.NostalgiaAPI.orders.confirmDelivery(receivedId);
                var receivedOrder = BUY.find(function (item) { return item.id === receivedId; });
                if (receivedOrder) { receivedOrder.buyerConfirmedDelivery = true; receivedOrder.st = 'Completed'; }
                toast('Receipt confirmed. Thank you!'); renderKpis(); renderChips(); renderList();
            } catch (error) { receivedButton.disabled = false; toast(error.message || 'Could not confirm receipt.'); }
            return;
        }
        var payButton = e.target.closest('[data-pay]');
        if (payButton) {
            payButton.disabled = true;
            try {
                await window.NostalgiaAPI.request('/payments/orders/' + encodeURIComponent(payButton.dataset.pay) + '/simulate', { method: 'POST', body: {} });
                toast('Demo payment complete. Your order is confirmed.');
                await loadOrders('buying'); renderAll();
            } catch (error) { payButton.disabled = false; toast(error.message || 'The demo payment could not be completed.'); }
            return;
        }
        var cancelButton = e.target.closest('[data-cancel]');
        if (cancelButton) {
            var orderId = cancelButton.dataset.cancel;
            var selectedOrder = BUY.find(function (item) { return item.id === orderId; });
            var paid = selectedOrder && selectedOrder.paymentStatus === 'Paid';
            var prompt = paid ? 'You can cancel only before the seller starts preparing. Nostalgia will retain 5% of the item price and mark the remaining paid amount, including delivery, for refund.' : 'You can cancel only before the seller starts preparing this order. Would you like to cancel it?';
            if (await window.NostalgiaDialogs.confirm(prompt, { title: 'Cancel this order?', confirmText: 'Cancel order', cancelText: 'Keep order', tone: 'warning' })) {
                try { var result = await window.NostalgiaAPI.orders.cancel(orderId); var order = BUY.find(function (item) { return item.id === orderId; }); if (order) { order.st = 'Cancelled'; order.cancelable = false; order.refundAmount = Number(result && result.refundAmount) || 0; order.refundStatus = result && result.refundPending ? 'Pending' : 'None'; } toast(result && result.refundPending ? 'Order cancelled. Refund of ' + fmt.money(result.refundAmount) + ' is pending; the 5% item commission is retained.' : 'Order #' + orderId + ' cancelled'); renderKpis(); renderChips(); renderList(); }
                catch (error) { toast(error.message || 'This order can no longer be cancelled.'); }
            }
            return;
        }
        var prepareButton = e.target.closest('[data-prepare]');
        if (prepareButton) {
            try { await window.NostalgiaAPI.orders.startPreparing(prepareButton.dataset.prepare); var preparingOrder = SELL.find(function (x) { return x.id === prepareButton.dataset.prepare; }); if (preparingOrder) preparingOrder.st = 'Preparing'; toast('Order #' + prepareButton.dataset.prepare + ' is being prepared'); renderKpis(); renderChips(); renderList(); }
            catch (error) { toast(error.message || 'Could not update the order.'); }
            return;
        }
        var pickupCodeButton = e.target.closest('[data-pickup-code]');
        if (pickupCodeButton) {
            try {
                var pickup;
                try { pickup = await window.NostalgiaAPI.orders.pickupCode(pickupCodeButton.dataset.pickupCode); }
                catch (error) {
                    if (!error.payload || !error.payload.canRenew) throw error;
                    pickup = await window.NostalgiaAPI.orders.renewPickupCode(pickupCodeButton.dataset.pickupCode);
                }
                await window.NostalgiaDialogs.alert('Give this 6-digit code to the assigned Courier when they collect the item. The code expires on ' + window.NostalgiaTime.dateTime(pickup.expiresAt) + '.', { title: 'Your pickup verification code: ' + pickup.code, tone: 'info' });
            } catch (error) { await window.NostalgiaDialogs.alert(error.message || 'The pickup code is not available yet.', { title: 'Pickup code unavailable', tone: 'warning' }); }
            return;
        }
    });
    loadOrders(state.mode).then(renderAll).catch(function (error) { toast(error.message || 'Could not load orders.'); renderAll(); });
    });
})();
