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
        document.querySelector('.aside-product h4').textContent = 'No order selected';
        document.querySelector('.aside-product .aside-price').textContent = '—';
        document.querySelector('.aside-product img').hidden = true;
        document.querySelector('.aside-seller-info p').textContent = '—';
        var sellerAvatar = document.querySelector('.seller-track-avatar img');
        if (sellerAvatar) sellerAvatar.hidden = true;
        var paymentMethod = document.getElementById('payment-method');
        if (paymentMethod) paymentMethod.textContent = '';
        var shipping = document.querySelector('.aside-delivery > div:nth-of-type(2)');
        if (shipping) { shipping.querySelector('.strong').textContent = '—'; shipping.querySelector('.small').textContent = ''; }
        document.getElementById('estimated-delivery').textContent = '—';
        var chip = document.querySelector('.tracking-chip');
        if (chip) chip.textContent = '';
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
        : (order.paymentMethod || 'Payment pending') + (paid ? ' · payment confirmed' : ' · awaiting confirmation');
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
        asideFee.textContent += ' · Coupon ' + (order.couponCode || '') + ': −' + Number(order.discountAmount).toFixed(2) + currency;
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
    var paymentSummary = document.querySelector('.aside-delivery .payment-summary');
    var destination = paymentSummary && paymentSummary.nextElementSibling;
    if (destination) {
        destination.querySelector('.strong').textContent = address.name || address.recipientName || '';
        destination.querySelector('.small').textContent = [address.street, address.building, address.unit, address.city, address.governorate, 'Jordan'].filter(Boolean).join(', ');
    }
    document.getElementById('estimated-delivery').textContent = order.estimatedDelivery ? formatJordanTime(order.estimatedDelivery, 'date') : 'Not estimated';
    var tracking = order.trackingNumber || order.delivery && order.delivery.trackingNumber;
    document.querySelector('.tracking-chip').textContent = tracking || 'Order status updates appear here.';
    if (selling) wording.sale(order);
    if (order.status === 'Completed' && !order.adminView) {
        var invoice = document.createElement('a');
        invoice.className = 'help-button invoice-button'; invoice.download = ''; invoice.dataset.invoice = '';
        invoice.href = '/api/orders/' + encodeURIComponent(orderId) + '/invoice?lang=' + (document.documentElement.lang === 'ar' ? 'ar' : 'en');
        invoice.textContent = selling ? 'Download sale statement' : 'Download invoice';
        document.querySelector('.help-button').before(invoice);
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
    events.forEach(function (entry, index) {
        var row = document.createElement('li');
        var eventStatus = String(entry.status || '').toLowerCase();
        row.className = 'track-step ' + (index === events.length - 1 ? 'is-current' : 'is-done');
        if (index === events.length - 1) row.classList.add('is-last');
        if (eventStatus.indexOf('pickup') !== -1) row.classList.add('track-step--pickup');
        var marker = document.createElement('span'); marker.className = 'track-marker'; marker.textContent = index === events.length - 1 ? '•' : '✓';
        var body = document.createElement('div'); body.className = 'track-body';
        var title = document.createElement('h3'); title.textContent = (selling ? wording.saleStatus(entry.status) : entry.status) || 'Order update';
        var description = eventStatus === 'out for delivery' && entry.description === 'The item is on its way to the buyer.'
            ? 'Your item is on its way to you! ❤️' : entry.description;
        if (selling) description = wording.saleEvent(entry.description);
        if (order.isBuyer) {
            var buyerCopy = {
                'The order was placed.': 'Your order has been placed.',
                'The Courier marked the item delivered. Buyer confirmation is still required.': 'Your item has been delivered! Please confirm that you received it. ❤️',
                'The order was marked delivered. The buyer can confirm receipt.': 'Your item has been delivered! Please confirm that you received it. ❤️',
                'Buyer confirmed receipt of the order.': 'You confirmed that you received your item.',
                'Buyer cancelled before seller preparation.': 'You cancelled your order before the seller started preparing it.'
            };
            description = buyerCopy[description] || description;
        }
        var copy = document.createElement('p'); copy.textContent = description || '';
        // Each place name on its own, so it can be translated; "Irbid, Irbid" is one place.
        String(entry.location || '').split(', ').filter(function (place, i, all) { return place && all.findIndex(function (other) { return other.toLowerCase() === place.toLowerCase(); }) === i; }).forEach(function (place, i) {
            var name = document.createElement('span'); name.textContent = place;
            copy.append(i ? ', ' : description ? ' · ' : '', name);
        });
        var time = document.createElement('time');
        var eventStamp = parseJordanTime(entry.eventAt || entry.createdAt || '');
        if (Number.isFinite(eventStamp)) { time.dateTime = new Date(eventStamp).toISOString(); time.textContent = formatJordanTime(eventStamp, 'dateTime') + ' · Jordan'; }
        body.append(title, time, copy); row.append(marker, body); journey.appendChild(row);
    });
    if (!events.length) {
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
