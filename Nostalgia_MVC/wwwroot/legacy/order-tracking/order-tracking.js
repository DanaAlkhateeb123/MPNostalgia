document.addEventListener('DOMContentLoaded', async function () {
    var params = new URLSearchParams(window.location.search);
    var orderId = params.get('order') || params.get('orderId');
    var status = document.getElementById('payment-status');
    var journey = document.querySelector('.track-list');
    var openButton = document.getElementById('open-confirm-delivery');

    function parseJordanTime(value) {
        try {
            if (window.NostalgiaTime && typeof window.NostalgiaTime.parse === 'function') return window.NostalgiaTime.parse(value);
        } catch (_) { }
        if (value == null || value === '') return NaN;
        return Date.parse(value);
    }

    function formatJordanTime(value, mode) {
        try {
            if (window.NostalgiaTime && typeof window.NostalgiaTime[mode] === 'function') {
                var formatted = window.NostalgiaTime[mode](value);
                if (formatted) return formatted;
            }
        } catch (_) { }
        var stamp = typeof value === 'number' ? value : parseJordanTime(value);
        if (!Number.isFinite(stamp)) return '';
        var options = mode === 'date'
            ? { day: '2-digit', month: 'short', year: 'numeric' }
            : { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' };
        try { return new Intl.DateTimeFormat((window.NostalgiaLanguage && window.NostalgiaLanguage.get() === 'ar' ? 'ar-JO' : 'en-GB'), Object.assign({ timeZone: 'Asia/Amman' }, options)).format(new Date(stamp)); }
        catch (_) { return new Date(stamp).toLocaleDateString((window.NostalgiaLanguage && window.NostalgiaLanguage.get() === 'ar' ? 'ar-JO' : 'en-GB')); }
    }
    // The same digits as the prices beside them
    function plainDigits(text) { return String(text).replace(/[٠-٩]/g, function (digit) { return '٠١٢٣٤٥٦٧٨٩'.indexOf(digit); }); }
    // The words depend on who opened the order, so they wait until that is known.
    var page = document.querySelector('.track-main');
    page.classList.add('is-loading');
    document.querySelector('.track-ref strong').textContent = 'Loading order…';
    status.textContent = 'Loading…';
    journey.replaceChildren();
    var loadingStep = document.createElement('li');
    loadingStep.className = 'track-step is-current';
    loadingStep.textContent = 'Loading order updates…';
    journey.appendChild(loadingStep);

    function showUnavailable(title, description) {
        page.classList.remove('is-loading');
        document.querySelector('.track-ref strong').textContent = title;
        status.textContent = 'Unavailable';
        status.classList.remove('is-paid');
        status.classList.add('is-pending');
        journey.replaceChildren();
        var emptyStep = document.createElement('li');
        emptyStep.className = 'track-step is-current';
        emptyStep.textContent = description;
        journey.appendChild(emptyStep);
        page.classList.add('is-unavailable');
        openButton.hidden = true;
    }
    if (!orderId) {
        showUnavailable('Order reference required', 'Open a specific order from Buying or Selling to view its tracking details.');
        document.querySelector('.completion-thanks').textContent = 'Choose an order from Buying or Selling to see its delivery progress.';
        return;
    }
    var order;
    try { order = await window.NostalgiaAPI.orders.get(orderId); }
    catch (error) { showUnavailable('Order could not load', error.message || 'Order details could not be loaded. Open this order from Buying or Selling and try again.'); document.querySelector('.completion-thanks').textContent = error.message || 'Order details could not be loaded.'; return; }

    if (order.adminView) {
        var backLink = document.querySelector('.track-back');
        if (backLink) { backLink.href = '../admin-orders/admin-orders.html'; backLink.textContent = '← Back to orders'; }
        openButton.hidden = true;
        document.querySelectorAll('#confirm-delivery-dialog .delivery-dialog-actions, #order-completed-dialog .completion-actions').forEach(function (actions) { actions.hidden = true; });
    }

    var selling = !order.adminView && order.isBuyer === false;
    var wording = window.NostalgiaTrackingView;
    if (order.adminView) wording.admin();
    else if (!selling) wording.purchase(order.status);

    var item = order.listing || {};
    var address = order.delivery || order.deliveryAddress || {};
    var orderStatus = String(order.status || 'Pending');
    var paymentStatus = String(order.paymentStatus || 'Pending');
    var currency = ' JD';
    var amount = order.totalAmount == null || order.totalAmount === '' ? NaN : Number(order.totalAmount);
    var paid = paymentStatus.toLowerCase() === 'paid' || paymentStatus.toLowerCase() === 'succeeded';
    var delivered = /delivered|completed/i.test(orderStatus);
    var cashOnDelivery = String(order.paymentMethod || '').toLowerCase().replace(/\s/g, '') === 'cashondelivery';
    var cancelled = orderStatus === 'Cancelled';
    var collected = Boolean(order.cashCollected || paid);
    status.textContent = cashOnDelivery ? (collected ? 'Cash collected' : cancelled ? 'Cancelled' : 'Pay on delivery') : paymentStatus;
    status.classList.toggle('is-paid', paid || (cashOnDelivery && collected));
    status.classList.toggle('is-pending', !paid && !(cashOnDelivery && collected));
    document.getElementById('payment-method').textContent = cashOnDelivery
        ? (collected ? 'Cash on delivery · cash collected' : cancelled ? 'Cash on delivery · no cash collected' : 'Cash on delivery · pay the Courier when your item arrives')
        : '';
    if (!cashOnDelivery) {
        var methodName = document.createElement('span'), methodState = document.createElement('span');
        methodName.textContent = order.paymentMethod || 'Payment pending';
        methodState.textContent = paymentStatus === 'Refunded' ? 'The refund was sent' : paymentStatus === 'Refund Pending' ? 'The refund is on its way' : cancelled && !paid ? 'Not paid' : paid ? 'Payment confirmed' : 'Awaiting confirmation';
        document.getElementById('payment-method').append(methodName, ' · ', methodState);
    }
    document.querySelector('.track-ref strong').textContent = 'Order #' + (order.orderNumber || order.id || orderId);
    document.querySelectorAll('.delivery-dialog-order').forEach(function (element) { element.textContent = 'Order #' + (order.orderNumber || order.id || orderId); });
    document.querySelector('.aside-product h4').textContent = item.title || order.listingTitle || 'Marketplace item';
    document.querySelector('.aside-product .aside-price').textContent = Number.isFinite(amount) ? currency === '$' ? '$' + amount.toFixed(2) + ' total' : amount.toFixed(2) + currency + ' total' : 'Order total unavailable';
    var itemImage = document.querySelector('.aside-product img');
    var itemImageUrl = item.imageUrl || item.image || order.imageUrl || '';
    if (itemImageUrl) { itemImage.src = itemImageUrl; itemImage.hidden = false; } else itemImage.hidden = true;
    var completionProduct = document.querySelector('.completion-product');
    completionProduct.querySelector('h3').textContent = item.title || order.listingTitle || 'Marketplace item';
    completionProduct.querySelector('span').textContent = 'Sold by ' + (order.sellerName || item.sellerName || 'Nostalgia seller');
    var deliveredEvent = Array.isArray(order.trackingEvents) && order.trackingEvents.slice().reverse().find(function (entry) { return /delivered|completed/i.test(entry.status || ''); });
    completionProduct.querySelectorAll('span')[1].textContent = deliveredEvent && (deliveredEvent.eventAt || deliveredEvent.createdAt) ? 'Delivered on ' + formatJordanTime(deliveredEvent.eventAt || deliveredEvent.createdAt, 'date') : '';
    completionProduct.querySelector('strong').textContent = Number.isFinite(amount) ? currency === '$' ? '$' + amount.toFixed(2) : amount + currency : '—';
    var completionImage = completionProduct.querySelector('img');
    if (itemImageUrl) { completionImage.src = itemImageUrl; completionImage.alt = item.title || order.listingTitle || 'Marketplace item'; completionImage.hidden = false; }
    var deliveryFee = Number(order.deliveryFee);
    document.querySelector('.completion-delivery-note').textContent = Number.isFinite(deliveryFee) ? 'Including delivery: ' + (currency === '$' ? '$' + deliveryFee.toFixed(2) : deliveryFee + currency) : '';
    var asideFee = document.querySelector('.aside-price-note');
    if (asideFee) asideFee.textContent = Number.isFinite(deliveryFee) ? 'Includes delivery: ' + (currency === '$' ? '$' + deliveryFee.toFixed(2) : deliveryFee + currency) : '';
    if (Number(order.discountAmount) > 0 && asideFee) {
        // Separate parts, so each one is translated
        var feePart = document.createElement('span'), couponPart = document.createElement('span'), couponValue = document.createElement('bdi');
        feePart.textContent = asideFee.textContent;
        couponPart.textContent = 'Coupon';
        couponValue.textContent = (order.couponCode || '') + ' (−' + Number(order.discountAmount).toFixed(2) + ')';
        asideFee.replaceChildren(feePart, ' · ', couponPart, ' ', couponValue);
    }
    var seller = document.querySelector('.aside-seller-info p');
    if (seller) seller.textContent = order.sellerName || item.sellerName || 'Nostalgia seller';
    var sellerVerification = document.querySelector('.aside-seller-info div > span');
    if (sellerVerification) sellerVerification.textContent = order.sellerVerified ? 'Verified Seller' : '';
    var sellerPhoto = document.querySelector('.seller-track-avatar img');
    var sellerPhotoUrl = order.sellerAvatarUrl || item.sellerAvatarUrl || '';
    if (sellerPhoto && sellerPhotoUrl) { sellerPhoto.src = sellerPhotoUrl; sellerPhoto.alt = order.sellerName || item.sellerName || 'Seller'; } else if (sellerPhoto) {
        sellerPhoto.hidden = true;
        sellerPhoto.parentElement.append((order.sellerName || 'N').trim().charAt(0).toUpperCase());
    }
    var destination = document.getElementById('ship-to');
    destination.querySelector('.strong').textContent = address.name || address.recipientName || '';
    destination.querySelector('.small').textContent = [address.street, address.building, address.unit, address.city, address.governorate, 'Jordan'].filter(function (part, i, all) { return part && all.indexOf(part) === i; }).join(', ');
    if (selling) wording.sale(order);
    else {
        showDeliveryDate();
        window.addEventListener('nostalgia-language-changed', showDeliveryDate);
        document.getElementById('pay-now').hidden = Boolean(order.adminView) || orderStatus !== 'Awaiting Payment';
    }
    if (order.status === 'Completed' && !order.adminView) {
        var paper = document.createElement('a');
        paper.className = 'help-button invoice-button'; paper.href = '../invoice/invoice.html?order=' + encodeURIComponent(orderId);
        paper.textContent = selling ? 'View sale contract' : 'View invoice';
        document.querySelector('.help-button').before(paper);
        var invoice = document.createElement('a');
        invoice.className = 'help-button'; invoice.download = ''; invoice.dataset.invoice = '';
        invoice.href = '/api/orders/' + encodeURIComponent(orderId) + '/invoice?lang=' + (document.documentElement.lang === 'ar' ? 'ar' : 'en');
        invoice.textContent = 'Download PDF';
        paper.after(invoice);
    }
    // The day it arrived, or the days it should arrive.
    function showDeliveryDate() {
        var value = document.getElementById('estimated-delivery');
        var row = document.getElementById('delivery-when'), note = document.getElementById('estimated-note');
        var arrived = parseJordanTime(order.deliveredAt), from = parseJordanTime(order.estimatedFrom), to = parseJordanTime(order.estimatedTo);
        row.hidden = cancelled;
        note.textContent = '';
        if (cancelled) return;
        if (Number.isFinite(arrived)) {
            row.querySelector('.label').textContent = 'Delivered on';
            value.textContent = plainDigits(formatJordanTime(arrived, 'date'));
        } else if (Number.isFinite(from) && Number.isFinite(to)) {
            value.textContent = dayRange(from, to);
            var day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Amman' });
            if (day.format(Date.now()) > day.format(to)) note.textContent = 'It is taking longer than expected.';
        } else value.textContent = '2 to 4 days after payment';
    }

    function dayRange(from, to) {
        var arabic = window.NostalgiaLanguage && window.NostalgiaLanguage.get() === 'ar';
        return new Intl.DateTimeFormat(arabic ? 'ar-JO-u-nu-latn' : 'en-GB', { timeZone: 'Asia/Amman', day: 'numeric', month: 'short', year: 'numeric' }).formatRange(from, to);
    }

    page.classList.remove('is-loading');
    var events = Array.isArray(order.trackingEvents) ? order.trackingEvents : [];
    // Older saves may already have recorded the same pickup event several times.
    // Collapse only adjacent identical pickup events for display, keeping the newest timestamp.
    var compactEvents = [];
    events.forEach(function (entry) {
        var previous = compactEvents[compactEvents.length - 1];
        var samePickupEvent = previous
            && String(entry.status || '').toLowerCase() === 'pickup scheduled'
            && String(previous.status || '').toLowerCase() === 'pickup scheduled'
            && String(entry.description || '') === String(previous.description || '')
            && String(entry.location || '') === String(previous.location || '');
        if (samePickupEvent) compactEvents[compactEvents.length - 1] = entry;
        else compactEvents.push(entry);
    });
    events = compactEvents;
    journey.replaceChildren();

    // Dates are written again when the language changes.
    var stamps = [];
    function writeStamp(stamp) { stamp.node.textContent = plainDigits(formatJordanTime(stamp.at, stamp.mode)); }
    function showStamp(node, value, mode) {
        var at = parseJordanTime(value);
        if (!Number.isFinite(at)) return;
        node.dateTime = new Date(at).toISOString();
        var stamp = { node: node, at: at, mode: mode };
        stamps.push(stamp); writeStamp(stamp);
    }
    window.addEventListener('nostalgia-language-changed', function () { stamps.forEach(writeStamp); });

    document.getElementById('now-title').textContent = wording.nowTitle(orderStatus, order.adminView ? 2 : selling ? 1 : 0);
    showStamp(document.getElementById('now-updated'), events.length ? events[events.length - 1].eventAt : order.createdAt, 'dateTime');

    // The five stages. The detailed steps stay in the journey below.
    var stageStatuses = [['Awaiting Payment'], ['Order Confirmed'], ['Preparing', 'Courier Assigned', 'Pickup In Progress'], ['Picked Up', 'Shipped', 'Out for Delivery'], ['Delivered', 'Delivered Awaiting Buyer', 'Delivery Confirmed', 'Completed']];
    var reached = stageStatuses.findIndex(function (names) { return names.indexOf(orderStatus) !== -1; });
    var road = document.querySelector('.road'), stages = Array.from(document.querySelectorAll('.stage'));
    road.hidden = reached < 0;
    document.querySelectorAll('.stage').forEach(function (stage, index) {
        if (index === reached) stage.setAttribute('aria-current', 'step');
        var first = events.find(function (entry) { return stageStatuses[index].indexOf(entry.status) !== -1; });
        if (index <= reached) showStamp(stage.querySelector('time'), index === 0 ? order.createdAt : first && first.eventAt, 'date');
    });

    // Everything behind the truck is finished. The truck itself stands in for the icon of the stage where it is.
    function markStages(at, arrived) {
        stages.forEach(function (stage, index) {
            var finished = index < at || arrived && orderStatus === 'Completed';
            stage.classList.toggle('is-done', finished);
            stage.classList.toggle('is-current', !finished && index === at);
            stage.classList.toggle('is-pending', index > at);
            stage.classList.toggle('has-truck', index === at);
        });
    }
    // On every visit the truck comes in from the edge of the card and drives to where the order is now.
    function driveTruck() {
        var start = -.75;
        if (matchMedia('(prefers-reduced-motion: reduce)').matches) { road.style.setProperty('--at', reached); markStages(reached, true); return; }
        road.style.setProperty('--at', start);
        markStages(start, false);
        var seconds = 1.6 + reached * .75;
        setTimeout(function () {
            var truck = document.querySelector('.road-truck');
            road.style.setProperty('--drive', seconds + 's');
            road.classList.add('is-driving');
            road.style.setProperty('--at', reached);
            var end = performance.now() + seconds * 1000;
            (function follow(now) {
                if (now >= end) { road.classList.remove('is-driving'); markStages(reached, true); return; }
                var box = truck.getBoundingClientRect(), centre = box.left + box.width / 2, rtl = document.documentElement.dir === 'rtl', at = start;
                stages.forEach(function (stage, index) {
                    var stop = stage.getBoundingClientRect(), middle = stop.left + stop.width / 2, reach = box.width * .55;
                    // A stage counts from the moment the front of the truck touches it, until the back has left it.
                    if (index <= reached && (rtl ? centre <= middle + reach : centre >= middle - reach)) at = (rtl ? centre < middle - reach : centre > middle + reach) ? index + .5 : index;
                });
                markStages(at, false);
                requestAnimationFrame(follow);
            })(performance.now());
        }, 700);
    }
    if (reached >= 0) driveTruck();

    // While the page stays open, a change of status is picked up and the truck drives on.
    if (['Completed', 'Cancelled'].indexOf(orderStatus) === -1) setInterval(async function () {
        if (document.hidden || document.querySelector('dialog[open]')) return;
        try {
            var latest = await window.NostalgiaAPI.orders.get(orderId);
            if (latest.status !== order.status || (latest.trackingEvents || []).length !== (order.trackingEvents || []).length || latest.paymentStatus !== order.paymentStatus) window.location.reload();
        } catch (_) { }
    }, 20000);

    events.forEach(function (entry, index) {
        var row = document.createElement('li');
        var eventStatus = String(entry.status || '').toLowerCase();
        var latest = index === events.length - 1, finished = !latest || orderStatus === 'Completed';
        row.className = 'track-step ' + (finished ? 'is-done' : 'is-current') + (latest ? ' is-last' : '');
        var marker = document.createElement('span'); marker.className = 'track-marker'; marker.textContent = finished ? '✓' : ''; marker.setAttribute('aria-hidden', 'true');
        var body = document.createElement('div'); body.className = 'track-body';
        var stepNames = { 'Awaiting Payment': 'Order placed', 'Delivered Awaiting Buyer': 'Delivered' };
        var title = document.createElement('h3'); title.textContent = (selling ? wording.saleStatus(entry.status) : stepNames[entry.status] || entry.status) || 'Order update';
        // Orders from before still carry a heart at the end of the sentence.
        var written = String(entry.description || '').replace(/\s*\u2764\uFE0F?/g, '').replace(/^(?:Demo payment completed|Test payment confirmed by the JoPACC sandbox)\./, 'Payment confirmed by CliQ.');
        var description = eventStatus === 'out for delivery' && written === 'The item is on its way to the buyer.'
            ? 'Your item is on its way to you!' : written;
        if (selling) description = wording.saleEvent(written);
        if (order.isBuyer) {
            var buyerCopy = {
                'The order was placed.': 'Your order has been placed.',
                'The Courier marked the item delivered. Buyer confirmation is still required.': 'Your item has been delivered! Please confirm that you received it.',
                'The order was marked delivered. The buyer can confirm receipt.': 'Your item has been delivered! Please confirm that you received it.',
                'Buyer confirmed receipt of the order.': 'You confirmed that you received your item.',
                'Buyer cancelled before seller preparation.': 'You cancelled your order before the seller started preparing it.'
            };
            description = buyerCopy[description] || description;
        }
        var copy = document.createElement('p'); copy.textContent = description || '';
        // Each place name on its own, so it can be translated; "Irbid, Irbid" is one place.
        var places = document.createElement('span'); places.className = 'step-place';
        String(entry.location || '').split(', ').filter(function (place, i, all) { return place && all.findIndex(function (other) { return other.toLowerCase() === place.toLowerCase(); }) === i; }).forEach(function (place, i) {
            var name = document.createElement('span'); name.textContent = place;
            places.append(i ? ', ' : description ? '· ' : '', name);
        });
        if (places.childNodes.length) copy.append(' ', places);
        var time = document.createElement('time');
        showStamp(time, entry.eventAt || entry.createdAt, 'dateTime');
        body.append(title, time, copy); row.append(marker, body); journey.appendChild(row);
    });
    // What is still to come, so a new order shows where it is heading
    var upcoming = [null, ['Confirmed', 'The order is confirmed once the payment goes through.'], ['Preparing', 'The seller packs the item and a courier collects it.'], ['On the way', 'The courier brings the item to the delivery address.'], ['Delivered', 'The order is complete once receipt is confirmed.']];
    if (reached >= 0) upcoming.slice(reached + 1).forEach(function (step) {
        journey.lastElementChild && journey.lastElementChild.classList.remove('is-last');
        var row = document.createElement('li'); row.className = 'track-step is-next is-last';
        var marker = document.createElement('span'); marker.className = 'track-marker'; marker.setAttribute('aria-hidden', 'true');
        var body = document.createElement('div'); body.className = 'track-body';
        var title = document.createElement('h3'); title.textContent = step[0];
        var copy = document.createElement('p'); copy.textContent = step[1];
        body.append(title, copy); row.append(marker, body); journey.append(row);
    });
    // A long journey shows its latest steps, so the two cards end together
    var grid = document.querySelector('.track-grid'), rows = Array.from(journey.children), early = rows.length > 6 ? rows.slice(0, -5) : [];
    grid.classList.toggle('is-cancelled', cancelled);
    document.querySelector('.order-now').classList.toggle('has-no-side', cancelled && !selling);
    if (early.length) {
        var allSteps = document.createElement('button');
        allSteps.type = 'button'; allSteps.className = 'all-steps';
        var showSteps = function (all) {
            early.forEach(function (row) { row.hidden = !all; });
            allSteps.textContent = all ? 'Show less' : 'Show all steps';
            allSteps.setAttribute('aria-expanded', String(all));
            grid.classList.toggle('is-expanded', all);
        };
        allSteps.addEventListener('click', function () { showSteps(allSteps.getAttribute('aria-expanded') !== 'true'); });
        document.querySelector('.journey-heading > span').replaceWith(allSteps);
        showSteps(false);
    }
    if (!journey.children.length) {
        var empty = document.createElement('li'); empty.className = 'track-step is-current';
        var copy = document.createElement('p'); copy.textContent = 'Tracking updates will appear here when the order changes.'; empty.appendChild(copy); journey.appendChild(empty);
    }

    var deliveryDialog = document.getElementById('confirm-delivery-dialog');
    document.getElementById('delivery-dialog-title').textContent = 'Have you received your item?';
    var completionDialog = document.getElementById('order-completed-dialog');
    var reviewLink = completionDialog.querySelector('a[href*="feedback"]');
    if (reviewLink) {
        reviewLink.href = '../feedback/feedback.html?order=' + encodeURIComponent(order.id || orderId);
        reviewLink.hidden = order.hasReview === true;
    }
    var confirmButton = document.getElementById('confirm-received-item');
    // Older running API builds omit the explicit flag. The delivery address is
    // returned only to the buyer, and both statuses must agree.
    var canConfirm = typeof order.buyerCanConfirmDelivery === 'boolean'
        ? order.buyerCanConfirmDelivery
        : Boolean(order.delivery && order.status === 'Delivered Awaiting Buyer'
            && order.delivery.status === 'Delivered Awaiting Buyer' && !order.buyerConfirmedDelivery);
    openButton.hidden = Boolean(order.adminView) || !canConfirm;
    openButton.addEventListener('click', function () {
        if (canConfirm && !order.adminView) deliveryDialog.showModal();
    });
    confirmButton.addEventListener('click', async function () {
        confirmButton.disabled = true;
        try {
            await window.NostalgiaAPI.orders.confirmDelivery(order.id || order.orderId || orderId);
            order.buyerCanConfirmDelivery = false;
            canConfirm = false;
            openButton.hidden = true;
            deliveryDialog.close();
            completionDialog.showModal();
        } catch (error) { await window.NostalgiaDialogs.alert(error.message || 'We couldn’t confirm receipt of this order. Please try again.', { title: 'Receipt not confirmed', tone: 'error' }); }
        finally { confirmButton.disabled = false; }
    });
    deliveryDialog.querySelectorAll('[data-close-delivery-dialog]').forEach(function (button) { button.addEventListener('click', function () { deliveryDialog.close(); }); });
    completionDialog.querySelectorAll('[data-close-completion-dialog]').forEach(function (button) { button.addEventListener('click', function () { completionDialog.close(); }); });
    [deliveryDialog, completionDialog].forEach(function (dialog) { dialog.addEventListener('click', function (event) { if (event.target === dialog) dialog.close(); }); });
});

// The PDF follows the language chosen at the moment of the click.
document.addEventListener('click', function (event) {
    var link = event.target.closest('[data-invoice]');
    if (link) link.href = link.getAttribute('href').replace(/lang=\w+/, 'lang=' + (document.documentElement.lang === 'ar' ? 'ar' : 'en'));
}, true);
