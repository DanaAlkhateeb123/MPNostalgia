/* The courier dashboard: next step, numbers, the last two weeks, and the lists of deliveries. */
(function () {
    'use strict';
    var steps = [['Courier Assigned', 'Accepted'], ['Pickup In Progress', 'At pickup'], ['Picked Up', 'Picked up'], ['Out for Delivery', 'On the way'], ['Delivered Awaiting Buyer', 'Delivered']];

    function arabic() { return Boolean(window.NostalgiaLanguage && window.NostalgiaLanguage.get() === 'ar'); }
    function money(value) { return Number(value || 0).toFixed(2) + ' JD'; }
    function duration(minutes) {
        if (minutes == null) return '—';
        if (minutes < 1) return '1 min';
        if (minutes < 60) return minutes + ' min';
        if (minutes < 1440) return Math.floor(minutes / 60) + ' h ' + minutes % 60 + ' min';
        return Math.floor(minutes / 1440) + ' d ' + Math.floor(minutes % 1440 / 60) + ' h';
    }
    // Days arrive as Jordan calendar dates, so they are formatted without moving the clock.
    function day(value, options) { return new Intl.DateTimeFormat(arabic() ? 'ar-JO-u-nu-latn' : 'en-GB', Object.assign({ timeZone: 'UTC' }, options)).format(new Date(value + 'T00:00:00Z')); }
    function parcels(count) { return count === 1 ? '1 delivery' : count + ' deliveries'; }
    function tile(label, value, note, icon) {
        return '<div class="card cd-tile"><i aria-hidden="true"><svg viewBox="0 0 24 24">' + icon + '</svg></i><span>' + label + '</span><strong>' + value + '</strong><small>' + note + '</small></div>';
    }

    var order = steps.map(function (step) { return step[0]; });
    // The delivery closest to being finished comes first, then the one waiting longest.
    function mostUrgent(d, h) { return d.activeDeliveries.slice().sort(function (a, b) { return order.indexOf(b.status) - order.indexOf(a.status) || h.utcDate(a.assignedAt) - h.utcDate(b.assignedAt); })[0]; }

    function nextStep(d, h, next) {
        if (!next) {
            var offers = d.offers.length;
            return '<section class="card cd-free"><span class="cd-free-mark" aria-hidden="true">✦</span><div><h2>' + (offers ? 'A new delivery is waiting for you' : 'You are all caught up') + '</h2><p>' + (offers ? 'Accept it before the offer expires.' : 'New delivery offers will appear here as soon as they arrive.') + '</p></div></section>';
        }
        var at = order.indexOf(next.status);
        var cash = next.paymentMethod === 'Cash on Delivery';
        return '<section class="card cd-next" aria-labelledby="cd-next-title"><img src="' + h.image(next.image) + '" alt="" onerror="this.src=\'/legacy/assets/journey-pickup.svg\'">' +
            '<div class="cd-next-copy"><p class="cd-kicker">Your next step</p><h2 id="cd-next-title" data-no-translate><bdi>' + h.esc(next.title) + '</bdi></h2><p class="cd-next-help">' + h.esc(h.stepHelp(next.status, next.paymentMethod)) + '</p>' +
            '<ol class="cd-steps">' + steps.map(function (step, i) { return '<li class="' + (i < at ? 'is-done' : i === at ? 'is-now' : '') + '"' + (i === at ? ' aria-current="step"' : '') + '><span>' + step[1] + '</span></li>'; }).join('') + '</ol></div>' +
            '<div class="cd-next-side"><dl><div><dt>Pickup</dt><dd>' + h.area(next.pickupArea) + '</dd></div><div><dt>Drop-off</dt><dd>' + h.area(next.deliveryArea) + '</dd></div><div><dt>' + (cash ? 'Cash to collect' : 'Payment') + '</dt><dd>' + (cash ? money(next.totalAmount) : 'Already paid') + '</dd></div></dl>' +
            '<a class="btn" href="/legacy/courier/delivery-details?delivery=' + encodeURIComponent(next.id) + '">Continue delivery →</a></div></section>';
    }

    function tiles(s) {
        var change = s.deliveredThisWeek - s.deliveredLastWeek;
        var trend = change === 0 ? 'Same as the week before' : Math.abs(change) + (change > 0 ? ' more than the week before' : ' fewer than the week before');
        return '<section class="cd-tiles" aria-label="Your numbers">' +
            tile('Delivered in 7 days', s.deliveredThisWeek, trend, '<path d="M3 7.5 12 3l9 4.5v9L12 21l-9-4.5zM3 7.5l9 4.7 9-4.7M12 12.2V21"/>') +
            tile('Cash to collect', money(s.cashToCollect), 'From your active deliveries', '<rect x="3" y="6" width="18" height="12" rx="2"/><circle cx="12" cy="12" r="2.6"/><path d="M6.5 9.5v5m11-5v5"/>') +
            tile('Average delivery time', duration(s.averageMinutes), s.fastestMinutes == null ? 'Shown after your first delivery' : 'Fastest: ' + duration(s.fastestMinutes), '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2M9.5 2.5h5"/>') +
            tile('Offers accepted', s.acceptanceRate == null ? '—' : s.acceptanceRate + '%', s.acceptanceRate == null ? 'Shown after your first offer' : s.offersAccepted + ' accepted, ' + (s.offersDeclined + s.offersExpired) + ' missed', '<path d="m5 12.5 4.5 4.5L19 7.5"/>') + '</section>';
    }

    function chart(s) {
        var top = Math.max.apply(null, s.days.map(function (x) { return x.count; }));
        var total = s.days.reduce(function (sum, x) { return sum + x.count; }, 0);
        var peak = s.days.findIndex(function (x) { return x.count === top; });
        var bars = s.days.map(function (x, i) {
            var name = day(x.date, { weekday: 'short', day: 'numeric', month: 'short' });
            return '<li tabindex="0" aria-label="' + name + ': ' + x.count + '"><div class="cd-plot"><i class="' + (x.count ? '' : 'is-zero') + '" style="height:' + (top ? x.count / top * 100 : 0) + '%">' + (top && i === peak ? '<b>' + x.count + '</b>' : '') + '</i></div><small>' + (i === 13 ? 'Today' : day(x.date, { day: 'numeric' })) + '</small>' +
                '<span class="cd-tip" aria-hidden="true"><b>' + name + '</b><span>' + parcels(x.count) + '</span>' + (x.cash ? '<span>' + money(x.cash) + '</span>' : '') + '</span></li>';
        }).join('');
        return '<section class="card cd-panel cd-chart"><header><h2>Your last 14 days</h2><span class="cd-total">' + parcels(total) + '</span></header>' +
            (total ? '<ol class="cd-bars">' + bars + '</ol>' : '<p class="cd-none">Your deliveries will be drawn here, day by day.</p>') +
            (total ? '<details class="cd-table"><summary>Show as a table</summary><table><thead><tr><th>Day</th><th>Delivered</th><th>Cash collected</th></tr></thead><tbody>' + s.days.slice().reverse().filter(function (x) { return x.count || x.cash; }).map(function (x) { return '<tr><td>' + day(x.date, { weekday: 'short', day: 'numeric', month: 'short' }) + '</td><td>' + x.count + '</td><td>' + money(x.cash) + '</td></tr>'; }).join('') + '</tbody></table></details>' : '') + '</section>';
    }

    function load(d) {
        var used = Math.min(d.capacityUsed, d.capacityLimit), slots = '';
        for (var i = 0; i < d.capacityLimit; i++) slots += '<i class="' + (i < used ? 'is-used' : '') + '"></i>';
        function row(label, value, filter) { return '<li><a href="' + filter + '"><span>' + label + '</span><b>' + value + '</b></a></li>'; }
        return '<section class="card cd-panel"><header><h2>Your workload</h2></header><div class="cd-slots" aria-hidden="true">' + slots + '</div><p class="cd-slots-note">' + (used >= d.capacityLimit ? 'You are full. Finish one delivery to get new offers.' : 'You have room for ' + (d.capacityLimit - used) + ' more.') + '</p><ul class="cd-list">' +
            row('New offers', d.pendingOfferCount, 'deliveries') + row('Active deliveries', d.activeCount, 'deliveries') + row('Awaiting buyer', d.awaitingBuyerCount, 'deliveries') + row('Completed', d.completedCount, 'history') + row('Total assigned', d.totalAssigned, 'deliveries') + '</ul></section>';
    }

    function areas(s, h) {
        var top = s.areas.length ? s.areas[0].count : 0;
        return '<section class="card cd-panel"><header><h2>Where you deliver most</h2></header>' + (top ? '<ul class="cd-areas">' + s.areas.map(function (x) { return '<li><span>' + h.esc(x.name) + '</span><b>' + x.count + '</b><i><em style="width:' + x.count / top * 100 + '%"></em></i></li>'; }).join('') + '</ul>' : '<p class="cd-none">Your areas appear after your first delivery.</p>') + '</section>';
    }

    function cash(s) {
        return '<section class="card cd-panel"><header><h2>Cash collected</h2></header><p class="cd-cash"><strong>' + money(s.cashToday) + '</strong><span>Today</span></p><ul class="cd-list cd-plain"><li><span>This month</span><b>' + money(s.cashThisMonth) + '</b></li><li><span>All time</span><b>' + money(s.cashTotal) + '</b></li></ul><p class="cd-foot">Cash you recorded from buyers on delivery.</p></section>';
    }

    function activity(d, h) {
        return '<section class="card cd-panel"><header><h2>Recent activity</h2></header>' + (d.recentActivity.length ? d.recentActivity.slice(0, 5).map(function (x) {
            return '<div class="event"><strong><span>' + h.esc(h.eventLabel(x.status)) + '</span> · #' + h.esc(x.orderNumber) + '</strong><small class="muted">' + h.jordanDateTime(x.eventAt) + (x.location ? ' · ' + h.area(x.location) : '') + '</small></div>';
        }).join('') : '<p class="cd-none">Your delivery activity will appear here.</p>') + '</section>';
    }

    function list(title, rows, kind, h) {
        return rows.length ? '<section class="section"><h2>' + title + '</h2><div class="stack" data-paged="courier-' + kind + '">' + rows.map(function (x) { return h.card(x, kind); }).join('') + '</div></section>' : '';
    }

    window.CourierDashboard = function (d, h) {
        var s = d.stats, next = mostUrgent(d, h);
        return nextStep(d, h, next) + list('Delivery offers', d.offers, 'offer', h) + tiles(s) +
            '<div class="cd-row cd-row-wide">' + chart(s) + load(d) + '</div>' +
            list('Other active deliveries', d.activeDeliveries.filter(function (x) { return x !== next; }), 'delivery', h) + list('Awaiting buyer confirmation', d.awaitingBuyerConfirmations, 'awaiting', h) +
            '<div class="cd-row cd-row-three">' + areas(s, h) + cash(s) + activity(d, h) + '</div>';
    };
    window.CourierDashboard.duration = duration;
})();
