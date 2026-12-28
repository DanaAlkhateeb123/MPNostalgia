/* Finished orders only: completed or cancelled, bought and sold together. */
(function () {
    'use strict';
    var auth = window.NostalgiaAuth;
    if (!auth) return;
    function $(id) { return document.getElementById(id); }
    function escapeHtml(value) { return String(value == null ? '' : value).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
    function money(value) { return Number(value || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' JD'; }
    function language() { return document.documentElement.lang === 'ar' ? 'ar' : 'en'; }

    var FILTERS = [
        ['All', function () { return true; }], ['Purchases', function (o) { return o.bought; }], ['Sales', function (o) { return !o.bought; }],
        ['Completed', function (o) { return o.completed; }], ['Cancelled', function (o) { return !o.completed; }]
    ];
    var orders = [], filter = 0, search = '';

    function month(order) { return new Intl.DateTimeFormat(language() === 'ar' ? 'ar-JO' : 'en-GB', { month: 'long', year: 'numeric', timeZone: 'Asia/Amman' }).format(order.closed); }

    function row(o) {
        var amount = o.completed ? '<strong>' + money(o.amount) + '</strong><small>' + (o.bought ? 'You paid' : 'Your net amount') + '</small>'
            : o.refund > 0 ? '<strong>' + money(o.refund) + '</strong><small>' + (o.refundStatus === 'Pending' ? 'Refund pending' : 'Refunded') + '</small>' : '';
        var id = encodeURIComponent(o.id);
        return '<li class="history-row"><span class="order-img" style="--ph:#e8d6c6">' + (o.image ? '<img src="' + escapeHtml(o.image) + '" alt="" loading="lazy">' : '') + '</span>' +
            '<div><h4 class="order-title" data-no-translate>' + escapeHtml(o.title) + '</h4><div class="order-meta"><span data-no-translate>#' + escapeHtml(o.number) + '</span><span>' + (o.bought ? 'Seller: ' + escapeHtml(o.seller) : 'Buyer: Nostalgia buyer') + '</span><span>' + escapeHtml(window.NostalgiaTime.date(o.closedAt)) + '</span></div>' +
            '<div class="history-pills"><span class="pill pill--' + (o.bought ? 'info' : 'gold') + '">' + (o.bought ? 'Purchase' : 'Sale') + '</span><span class="pill pill--' + (o.completed ? 'success' : 'muted') + '">' + (o.completed ? 'Completed' : 'Cancelled') + '</span></div></div>' +
            (amount ? '<div class="history-amount">' + amount + '</div>' : '<span class="history-none"></span>') +
            '<div class="history-actions">' + (o.completed ? '<a class="d-btn d-btn--sm" href="../invoice/invoice.html?order=' + id + '">' + (o.bought ? 'View invoice' : 'View sale contract') + '</a><a class="d-btn d-btn--ghost d-btn--sm" href="/api/orders/' + id + '/invoice?lang=' + language() + '" download data-invoice>Download PDF</a>' : '') +
            '<a class="d-btn d-btn--ghost d-btn--sm" href="../order-tracking/order-tracking.html?order=' + id + '">Details</a></div></li>';
    }

    function render() {
        $('history-filters').innerHTML = FILTERS.map(function (f, i) { return '<button class="chip" type="button" data-filter="' + i + '" aria-pressed="' + (i === filter) + '">' + f[0] + '<b>' + orders.filter(f[1]).length + '</b></button>'; }).join('');
        var shown = orders.filter(FILTERS[filter][1]).filter(function (o) { return (o.title + ' ' + o.number + ' ' + (o.bought ? o.seller : '')).toLowerCase().indexOf(search) > -1; });
        if (!shown.length) {
            $('history-list').innerHTML = '<p class="empty">' + (orders.length ? 'No past orders match.' : 'Nothing here yet. Orders move here once they are completed or cancelled.') + '</p>';
            return;
        }
        var html = '', current = null;
        shown.forEach(function (o) {
            var name = month(o);
            if (name !== current) { html += (current ? '</ul>' : '') + '<h3 class="history-month" data-no-translate>' + name + '</h3><ul class="history-list">'; current = name; }
            html += row(o);
        });
        $('history-list').innerHTML = html + '</ul>';
    }

    auth.ready.then(async function (user) {
        if (!user) { $('page-gate').hidden = false; return; }
        $('page-app').hidden = false;
        $('history-filters').addEventListener('click', function (event) { var chip = event.target.closest('[data-filter]'); if (chip) { filter = Number(chip.dataset.filter); render(); } });
        $('history-search').addEventListener('input', function (event) { search = event.target.value.trim().toLowerCase(); render(); });
        try {
            var sides = await Promise.all(['buying', 'selling'].map(function (direction) { return window.NostalgiaAPI.orders.list({ direction: direction }); }));
            orders = sides.flatMap(function (rows, side) {
                return (Array.isArray(rows) ? rows : rows && rows.items || []).filter(function (o) { return o.status === 'Completed' || o.status === 'Cancelled'; }).map(function (o) {
                    var bought = side === 0;
                    return { id: o.id, number: o.orderNumber, title: o.listingTitle, image: o.imageUrl, bought: bought, seller: o.sellerName, completed: o.status === 'Completed', amount: bought ? o.totalAmount : o.sellerNetAmount, refund: Number(o.refundAmount) || 0, refundStatus: o.refundStatus, closedAt: o.closedAt, closed: new Date(window.NostalgiaTime.parse(o.closedAt)) };
                });
            }).sort(function (a, b) { return b.closed - a.closed; });
            render();
            // Month names are written in the page's language, so they are written again when it changes.
            var shownIn = language();
            new MutationObserver(function () { if (language() !== shownIn) { shownIn = language(); render(); } }).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
        } catch (error) { $('history-list').innerHTML = '<p class="empty">' + escapeHtml(error.message || 'Order history could not be loaded.') + '</p>'; }
    });
})();
