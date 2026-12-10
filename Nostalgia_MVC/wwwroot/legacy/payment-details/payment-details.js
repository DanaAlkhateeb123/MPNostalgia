document.addEventListener('DOMContentLoaded', async function () {
    var params = new URLSearchParams(window.location.search);
    var orderId = params.get('orderId');
    if (!orderId) { window.location.replace('../user-orders/user-orders.html'); return; }
    var order;
    try { order = await window.NostalgiaAPI.orders.get(orderId); }
    catch (error) { await window.NostalgiaDialogs.alert(error.message || 'We couldn’t load this order’s payment details.', { title: 'Payment details unavailable', tone: 'error' }); window.location.replace('../user-orders/user-orders.html'); return; }
    if (!order) { window.location.replace('../user-orders/user-orders.html'); return; }
    if (String(order.paymentStatus || '').toLowerCase() === 'paid') { window.location.replace('../user-orders/user-orders.html'); return; }
    var auctionOrder = order.auction || (order.auctionId ? { id: order.auctionId, title: order.listingTitle, price: order.itemPrice, currencyCode: order.currencyCode, image: order.imageUrl } : null);
    var checkoutItem = order.listing || (order.listingId ? { id: order.listingId, title: order.listingTitle, price: order.itemPrice, currencyCode: order.currencyCode, image: order.imageUrl, seller: order.sellerName, condition: order.itemCondition, location: order.location } : null);
    var delivery = order.delivery || order.deliveryAddress || null;
    if (!delivery) { await window.NostalgiaDialogs.alert('This order has no saved delivery address. Please review the order details.', { title: 'Delivery details missing', tone: 'warning' }); window.location.replace('../user-orders/user-orders.html'); return; }
    var tabs = document.querySelectorAll('.payment-tab');
    var cardFields = document.getElementById('card-fields');
    var appleNote = document.getElementById('apple-note');
    var form = document.getElementById('payment-form');
    var number = document.getElementById('card-number');
    var expiry = document.getElementById('expiry-date');
    var confirmationDialog = document.getElementById('order-confirmation-dialog');
    var confirmationMethod = document.getElementById('order-confirmation-method');
    var checkoutItemTotalLabel = '';

    cardFields.hidden = true;
    appleNote.hidden = false;
    appleNote.textContent = 'No online payment provider is connected. This order cannot be paid by card here yet.';
    cardFields.querySelectorAll('input').forEach(function (input) { input.disabled = true; });
    tabs.forEach(function (tab) { tab.disabled = true; });
    form.querySelector('.pay-button').disabled = true;
    form.querySelector('.pay-button').textContent = 'Online payments coming soon';

    if (auctionOrder) {
        var amount = Number(order.itemAmount != null ? order.itemAmount : order.itemPrice != null ? order.itemPrice : auctionOrder.price);
        var total = order.totalAmount == null || order.totalAmount === '' ? NaN : Number(order.totalAmount);
        var amountLabel = (Number.isFinite(amount) ? amount : '—') + ' JD';
        var totalLabel = (Number.isFinite(total) ? total : '—') + ' JD';
        var title = auctionOrder.title || 'Auction item';
        var image = /^(data:image\/|https?:\/\/)/i.test(String(auctionOrder.image || '')) ? auctionOrder.image : '../assets/images/' + String(auctionOrder.image || '').replace(/\.png$/i, '.jpg');
        document.title = 'Pay for ' + title + ' | Nostalgia';
        document.getElementById('payment-product-image').src = image;
        document.getElementById('payment-product-image').hidden = !auctionOrder.image;
        document.getElementById('payment-product-image').alt = title;
        document.getElementById('payment-product-title').textContent = title;
        document.getElementById('payment-product-seller').textContent = 'Seller: Nostalgia member';
        document.getElementById('payment-product-condition').textContent = (auctionOrder.condition || 'Good') + ' condition';
        document.getElementById('payment-product-location').textContent = 'Auction purchase';
        document.getElementById('payment-item-price').textContent = amountLabel;
        document.getElementById('payment-delivery-fee').textContent = 'Arranged after checkout';
        document.getElementById('payment-delivery-fee').textContent = order.deliveryFee == null ? '—' : Number(order.deliveryFee) + ' JD';
        document.getElementById('payment-total').textContent = totalLabel;
        document.querySelector('.pay-button').textContent = 'PAY ' + totalLabel;
        checkoutItemTotalLabel = totalLabel;
        document.getElementById('payment-confirmation-image').src = image;
        document.getElementById('payment-confirmation-image').hidden = !auctionOrder.image;
        document.getElementById('payment-confirmation-image').alt = title;
        document.getElementById('payment-confirmation-title').textContent = title;
        document.getElementById('payment-confirmation-seller').textContent = 'Seller: Nostalgia member · Auction winner';
        confirmationDialog.querySelector('#order-confirmation-copy').textContent = 'Your payment for the auction item is confirmed. The seller will prepare it for delivery.';
    }
    if (checkoutItem) {
        var itemPriceValue = Number(order.itemAmount != null ? order.itemAmount : order.itemPrice != null ? order.itemPrice : checkoutItem.price || 0);
        var serverTotal = order.totalAmount == null || order.totalAmount === '' ? NaN : Number(order.totalAmount);
        checkoutItemTotalLabel = (Number.isFinite(serverTotal) ? serverTotal : '—') + ' JD';
        var itemPriceLabel = (Number.isFinite(itemPriceValue) ? itemPriceValue : '—') + ' JD';
        var image = /^(data:image\/|https?:\/\/)/i.test(String(checkoutItem.image || '')) ? checkoutItem.image : '../assets/images/' + String(checkoutItem.image || '').replace(/\.png$/i, '.jpg');
        document.title = 'Pay for ' + checkoutItem.title + ' | Nostalgia';
        document.getElementById('payment-product-image').src = image;
        document.getElementById('payment-product-image').hidden = !checkoutItem.image;
        document.getElementById('payment-product-image').alt = checkoutItem.title;
        document.getElementById('payment-product-title').textContent = checkoutItem.title;
        document.getElementById('payment-product-seller').textContent = 'Seller: ' + (checkoutItem.seller || 'Nostalgia member');
        document.getElementById('payment-product-condition').textContent = checkoutItem.condition || 'Condition not provided';
        document.getElementById('payment-product-location').textContent = checkoutItem.location || 'Location not provided';
        document.getElementById('payment-item-price').textContent = itemPriceLabel;
        document.getElementById('payment-delivery-fee').textContent = order.deliveryFee == null ? '—' : Number(order.deliveryFee) + ' JD';
        document.getElementById('payment-total').textContent = checkoutItemTotalLabel;
        if (!Number.isFinite(serverTotal)) {
            form.querySelector('.pay-button').disabled = true;
            appleNote.textContent = 'The server did not return a valid order total. Contact support before attempting payment.';
        }
        document.querySelector('.pay-button').textContent = 'PAY ' + checkoutItemTotalLabel;
        document.getElementById('payment-confirmation-image').src = image;
        document.getElementById('payment-confirmation-image').hidden = !checkoutItem.image;
        document.getElementById('payment-confirmation-image').alt = checkoutItem.title;
        document.getElementById('payment-confirmation-title').textContent = checkoutItem.title;
        document.getElementById('payment-confirmation-seller').textContent = 'Seller: ' + (checkoutItem.seller || 'Nostalgia member') + ' · Order #' + checkoutItem.id;
        confirmationDialog.querySelector('#order-confirmation-copy').textContent = 'Your payment for ' + checkoutItem.title + ' is confirmed. The seller will prepare it for delivery.';
    }

    if ((!auctionOrder && !checkoutItem) || order.totalAmount == null || order.totalAmount === '' || !Number.isFinite(Number(order.totalAmount))) {
        form.querySelector('.pay-button').disabled = true;
        appleNote.textContent = 'This order is missing its server calculated total or item details. Payment is unavailable.';
    }

    document.getElementById('close-order-confirmation').addEventListener('click', function () { confirmationDialog.close(); });
    confirmationDialog.addEventListener('click', function (event) {
        if (event.target === confirmationDialog) confirmationDialog.close();
    });

    // Card / Apple Pay tabs
    tabs.forEach(function (tab) {
        tab.addEventListener('click', function () {
            var apple = tab.dataset.method === 'apple';
            tabs.forEach(function (t) { t.classList.toggle('is-active', t === tab); });
            cardFields.hidden = true;
            appleNote.hidden = false;
            appleNote.textContent = apple ? 'Apple Pay will open securely with the payment provider.' : 'Secure card entry will open with the payment provider.';
        });
    });
    if (new URLSearchParams(window.location.search).get('method') === 'apple') {
        var appleTab = document.querySelector('.payment-tab[data-method="apple"]');
        if (appleTab) appleTab.click();
    }

    // Card number: digits only, grouped as 1234 5678 9012 3456
    number.addEventListener('input', function () {
        var digits = number.value.replace(/\D/g, '').slice(0, 16);
        number.value = digits.replace(/(.{4})/g, '$1 ').trim();
    });

    // Expiry: MM/YY
    expiry.addEventListener('input', function () {
        var digits = expiry.value.replace(/\D/g, '').slice(0, 4);
        expiry.value = digits.length > 2 ? digits.slice(0, 2) + '/' + digits.slice(2) : digits;
    });

    form.addEventListener('submit', async function (e) {
        e.preventDefault();
        var activeMethod = document.querySelector('.payment-tab.is-active')?.dataset.method;
        var button = form.querySelector('.pay-button');
        button.disabled = true;
        button.textContent = 'Connecting securely…';
        try {
            var intent = await window.NostalgiaAPI.orders.createPaymentIntent(orderId, {
                paymentMethod: activeMethod === 'apple' ? 'ApplePay' : 'Card',
                returnUrl: new URL('../payment-details/payment-details.html?orderId=' + encodeURIComponent(orderId), window.location.href).href,
                cancelUrl: new URL('../user-orders/user-orders.html', window.location.href).href
            });
            if (intent.redirectUrl) {
                window.location.assign(intent.redirectUrl);
                return;
            }
            if (intent.status === 'Paid' || intent.status === 'Succeeded') {
                confirmationMethod.textContent = (activeMethod === 'apple' ? 'Apple Pay' : 'Card payment') + ' · Payment confirmed';
                confirmationDialog.querySelector('#order-confirmation-copy').textContent = 'Your payment was confirmed by the payment provider.';
                confirmationDialog.querySelector('a[href*="order-tracking"]').href = '../order-tracking/order-tracking.html?order=' + encodeURIComponent(orderId);
                confirmationDialog.showModal();
                return;
            }
            throw new Error('The payment provider did not return a checkout link. No payment was recorded.');
        } catch (error) {
            await window.NostalgiaDialogs.alert(error.message || 'We couldn’t start checkout. Please try again.', { title: 'Checkout could not start', tone: 'error' });
        } finally {
            button.disabled = false;
            button.textContent = 'PAY ' + document.getElementById('payment-total').textContent;
        }
    });
});
