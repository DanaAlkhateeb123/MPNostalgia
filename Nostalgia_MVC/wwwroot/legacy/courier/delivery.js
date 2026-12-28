/* One delivery: what to do now, the two stops, the money, and what has happened so far. */
(function () {
    'use strict';
    var steps = [['Courier Assigned', 'Accepted'], ['Pickup In Progress', 'At pickup'], ['Picked Up', 'Picked up'], ['Out for Delivery', 'On the way'], ['Delivered Awaiting Buyer', 'Delivered']];
    var headings = {
        'Courier Assigned': 'Go to the seller', 'Pickup In Progress': 'Collect the item', 'Picked Up': 'Head to the buyer',
        'Out for Delivery': 'Hand over the item', 'Delivered Awaiting Buyer': 'Your part is done', 'Completed': 'Delivery completed', 'Cancelled': 'Delivery cancelled'
    };
    // The history is written for the buyer and seller, so the courier's own steps are reworded.
    var events = {
        'Awaiting payment confirmation.': 'Waiting for the buyer to pay.',
        'The order was placed.': 'The buyer placed the order.',
        'Payment confirmed by CliQ. The order is ready for seller preparation.': 'The buyer paid online.',
        'Pickup details were saved and pickup coordination is underway.': 'The seller saved the pickup details.',
        'The seller saved pickup details. Pickup coordination is underway.': 'The seller saved the pickup details.',
        'A Courier accepted the delivery assignment.': 'You accepted this delivery.',
        'The Courier arrived at the seller pickup location.': 'You arrived at the seller.',
        'The item was handed to the Courier after pickup code verification.': 'You collected the item.',
        'Your item is on its way to you!': 'You set off to the buyer.',
        'Your item has been delivered! Please confirm that you received it.': 'You delivered the item. The buyer still needs to confirm it.',
        'The Courier marked the item delivered. Buyer confirmation is still required.': 'You delivered the item. The buyer still needs to confirm it.',
        'Buyer confirmed receipt of the order.': 'The buyer confirmed receipt.'
    };
    // The steps the courier did, with their picture. Everything else happened before they joined.
    var mine = { 'Courier Assigned': 'accept', 'Pickup In Progress': 'map', 'Picked Up': 'box', 'Out for Delivery': 'truck', 'Delivered Awaiting Buyer': 'home', 'Delivery Confirmed': 'check' };
    var icons = {
        accept: '<path d="M12 5v14M5 12h14"/>', box: '<path d="M4 7.5 12 3l8 4.5v9L12 21l-8-4.5z"/><path d="m4.5 7.7 7.5 4.2 7.5-4.2M12 12v9"/>', truck: '<path d="M3 7h11v10H3zM14 10h4l3 3v4h-7z"/><circle cx="7.5" cy="18" r="1.6"/><circle cx="17.5" cy="18" r="1.6"/>', home: '<path d="M4 11 12 4l8 7v9H4zM10 20v-6h4v6"/>', check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
        phone: '<path d="M5 4h4l1.6 4.4-2.3 1.6a12 12 0 0 0 5.7 5.7l1.6-2.3L20 15v4a1.5 1.5 0 0 1-1.6 1.5A15.5 15.5 0 0 1 3.5 5.6 1.5 1.5 0 0 1 5 4z"/>',
        map: '<path d="M12 21s-7-6.2-7-11.2a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.8" r="2.5"/>',
        note: '<path d="M5 4h14v11l-5 5H5z"/><path d="M14 20v-5h5M8.5 9h7M8.5 12.5h4"/>'
    };
    function icon(name) { return '<svg viewBox="0 0 24 24" aria-hidden="true">' + icons[name] + '</svg>'; }
    function money(value) { return Number(value || 0).toFixed(2) + ' JD'; }

    function stop(h, options) {
        // Once the delivery is over only the area is kept: the phone and the exact address are no longer needed.
        var person = options.closed ? { name: options.person.name, address: String(options.person.address || '').split(', ').slice(-2).join(', ') } : options.person;
        // A phone opens its own maps app from this link, with the route ready.
        var map = person.latitude != null && person.longitude != null ? 'https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(person.latitude + ',' + person.longitude) : '';
        return '<li class="dd-stop ' + (options.done ? 'is-done' : options.now ? 'is-now' : '') + '"><span class="dd-dot" aria-hidden="true">' + (options.done ? '✓' : options.number) + '</span><div class="dd-stop-body">' +
            '<p class="dd-stop-head"><span class="cd-kicker">' + options.label + '</span>' + (options.now ? '<span class="dd-now">You are here now</span>' : options.done ? '<span class="dd-ok">Done</span>' : '') + '</p>' +
            '<h3 data-no-translate><bdi>' + h.esc(person.name || '—') + '</bdi></h3><p class="dd-address">' + (person.address ? h.area(person.address) : 'Address unavailable') + '</p>' +
            (options.closed ? '</div></li>' : (person.notes ? '<p class="dd-note">' + icon('note') + '<span data-no-translate><bdi>' + h.esc(person.notes) + '</bdi></span></p>' : '') +
            '<div class="dd-links">' + (person.phone ? '<a class="btn secondary" href="tel:' + h.esc(person.phone) + '">' + icon('phone') + '<span>Call</span> <bdi dir="ltr">' + h.esc(person.phone) + '</bdi></a>' : '<span class="muted">No phone provided</span>') +
            (map ? '<a class="btn secondary" target="_blank" rel="noopener" href="' + map + '">' + icon('map') + '<span>Directions</span></a>' : '') + '</div></div></li>');
    }

    function action(d, id, cash) {
        switch (d.status) {
            case 'Courier Assigned': return '<button class="btn" data-action="arrived" data-id="' + id + '">I’ve arrived at pickup</button>';
            case 'Pickup In Progress': return '<form id="pickup-form" class="dd-code"><label for="pickup-code">Seller’s 6-digit pickup code</label><input id="pickup-code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" placeholder="000000" dir="ltr" required><button class="btn">Confirm pickup</button></form>';
            case 'Picked Up': return '<button class="btn" data-action="start" data-id="' + id + '">Start delivery</button>';
            case 'Out for Delivery': return (cash ? '<label class="cash-confirm"><input id="cash-collected" type="checkbox"><span>I collected ' + money(d.totalAmount) + ' from the buyer.</span></label>' : '') + '<button class="btn" data-action="delivered" data-id="' + id + '">Mark delivered</button>';
            default: return '';
        }
    }

    function history(list, h, confirmed) {
        function line(e) {
            var written = String(e.description || '').replace(/\s*\u2764\uFE0F?/g, '').replace(/^(?:Demo payment completed|Test payment confirmed by the JoPACC sandbox)\./, 'Payment confirmed by CliQ.'), text = events[written] || written;
            // Once the buyer has confirmed, "still needs to confirm" is no longer true.
            if (confirmed && text === events['Your item has been delivered! Please confirm that you received it.']) text = 'You delivered the item.';
            return '<li class="' + (mine[e.status] ? 'is-mine' : '') + '"><time>' + h.time(e.eventAt) + '</time><i aria-hidden="true">' + (mine[e.status] ? icon(mine[e.status]) : '') + '</i><span class="dd-what">' + h.esc(text) + '</span><span class="dd-where">' + h.area(e.location) + '</span></li>';
        }
        function days(rows) {
            var html = '', current = null;
            rows.forEach(function (e) {
                var day = h.jordanDate(e.eventAt);
                if (day !== current) { html += (current ? '</ol>' : '') + '<h3 class="dd-day">' + day + '</h3><ol class="dd-log">'; current = day; }
                html += line(e);
            });
            return html ? html + '</ol>' : '';
        }
        var start = list.findIndex(function (e) { return e.status === 'Courier Assigned'; });
        var yours = start < 0 ? list : list.slice(start), before = start < 0 ? [] : list.slice(0, start);
        var delivered = list.find(function (e) { return e.status === 'Delivered Awaiting Buyer'; });
        var minutes = start >= 0 && delivered ? Math.round((h.utcDate(delivered.eventAt) - h.utcDate(list[start].eventAt)) / 60000) : null;
        return '<div class="dd-log-head"><h2>Tracking history</h2>' + (minutes == null ? '' : '<p><span>From accepting to delivering</span> <b>' + window.CourierDashboard.duration(minutes) + '</b></p>') + '</div>' +
            (list.length ? days(yours) : '<p class="muted">No tracking events yet.</p>') +
            (before.length ? '<details class="dd-before"><summary>Before you joined</summary>' + days(before) + '</details>' : '');
    }

    window.CourierDelivery = function (d, id, h) {
        var completed = d.orderStatus === 'Completed' || d.status === 'Completed', cancelled = d.orderStatus === 'Cancelled' || d.status === 'Cancelled';
        var status = cancelled ? 'Cancelled' : completed ? 'Completed' : d.status;
        var at = completed ? steps.length : steps.findIndex(function (step) { return step[0] === status; });
        var cash = d.paymentMethod === 'Cash on Delivery', collected = Boolean(d.cashCollectedAt);
        var help = completed ? 'The buyer confirmed receipt. Thank you for delivering it.' : cancelled ? 'There is nothing left to do for this order.' : h.stepHelp(d.status, d.paymentMethod);
        var button = completed || cancelled ? '' : action(d, id, cash);

        return '<a class="dd-back" href="/legacy/courier/deliveries">← Back to deliveries</a>' +
            '<section class="card cd-next dd-next ' + (button ? '' : 'is-quiet') + '" aria-labelledby="dd-title"><img src="' + h.image(d.image) + '" alt="" onerror="this.src=\'/legacy/assets/journey-pickup.svg\'">' +
            '<div class="cd-next-copy"><p class="cd-kicker" data-no-translate><bdi>#' + h.esc(d.orderNumber) + '</bdi></p><h2 id="dd-title">' + (headings[status] || 'Delivery details') + '</h2><p class="cd-next-help">' + h.esc(help) + '</p>' +
            (cancelled ? '' : '<ol class="cd-steps">' + steps.map(function (step, i) { return '<li class="' + (i < at ? 'is-done' : i === at ? 'is-now' : '') + '"' + (i === at ? ' aria-current="step"' : '') + '><span>' + step[1] + '</span></li>'; }).join('') + '</ol>') + '</div>' +
            (button ? '<div class="cd-next-side dd-action">' + button + '</div>' : '') + '</section>' +
            '<div class="dd-grid"><section class="card"><h2>Your route</h2><ol class="dd-route">' +
            stop(h, { number: 1, label: 'Pick up from the seller', person: d.seller, done: completed || at >= 2, now: at === 1, closed: completed || cancelled }) +
            stop(h, { number: 2, label: 'Deliver to the buyer', person: d.buyer, done: completed || at >= 4, closed: completed || cancelled }) + '</ol></section>' +
            '<div class="dd-side"><section class="card dd-money ' + (cash && !collected && !completed && !cancelled ? 'is-due' : '') + '"><h2>' + (cash && !cancelled ? collected || completed ? 'Cash collected' : 'Collect from the buyer' : 'Payment') + '</h2><strong>' +
            (cancelled ? 'Nothing to collect' : cash ? money(collected ? d.cashCollectedAmount : d.totalAmount) : 'Already paid') + '</strong><p>' +
            (cancelled ? 'This order was cancelled.' : cash ? collected || completed ? 'You recorded this amount at hand-over.' : 'In cash, when you hand over the item.' : 'Do not take any money from the buyer.') + '</p></section>' +
            '<section class="card dd-item"><h2>The item</h2><h3 data-no-translate><bdi>' + h.esc(d.itemTitle) + '</bdi></h3>' + (d.itemDescription ? '<p data-no-translate><bdi>' + h.esc(d.itemDescription) + '</bdi></p>' : '') + '<dl><dt>Ordered on</dt><dd>' + h.jordanDate(d.orderDate) + '</dd></dl></section></div></div>' +
            '<section class="card dd-history">' + history(d.events || [], h, completed) + '</section>';
    };
})();
