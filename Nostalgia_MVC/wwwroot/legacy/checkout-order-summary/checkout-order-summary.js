document.addEventListener('DOMContentLoaded', async function () {
    var auctionOrder = null;
    var checkoutItem = null;
    var currentOrder = null;
    var checkoutQuote = null;
    var couponId = null, appliedCoupon = "";
    var savedDeliveryLoadFailed = false;
    var savedDeliveryRequest = window.NostalgiaAPI.delivery.get().catch(function () {
        savedDeliveryLoadFailed = true;
        return null;
    });
    try {
        var checkoutParams = new URLSearchParams(window.location.search);
        if (checkoutParams.has('auction')) {
            auctionOrder = await window.NostalgiaAPI.auctions.get(checkoutParams.get('auction'));
            if (!auctionOrder || (!auctionOrder.currentUserWon && !auctionOrder.isCurrentUserWinner)) throw new Error('This auction is not available for checkout.');
        } else if (checkoutParams.has('item')) {
            var checkoutItemId = checkoutParams.get('item');
            checkoutItem = await window.NostalgiaAPI.listings.get(checkoutItemId);
            if (!checkoutItem || /auction|offer/i.test(checkoutItem.listingType || '')) throw new Error('This listing is not available for direct checkout.');
        }
        if (!checkoutItem && !auctionOrder) throw new Error('Choose a listing or auction before checkout.');
    } catch (error) { auctionOrder = null; checkoutItem = null; document.getElementById('delivery-location-required').textContent = error.message || 'The selected item could not be loaded.'; document.getElementById('delivery-location-required').hidden = false; }
    if (checkoutItem) { couponId = String(checkoutItem.id || checkoutItem.listingId); appliedCoupon = window.NostalgiaCoupons.read(couponId); }
    if (auctionOrder || checkoutItem) {
        try { checkoutQuote = await window.NostalgiaAPI.checkout.quote({ listingId: checkoutItem && (checkoutItem.id || checkoutItem.listingId) || null, auctionId: auctionOrder && (auctionOrder.id || auctionOrder.auctionId) || null, couponCode: appliedCoupon || null }); }
        catch (error) {
            if (error.payload && error.payload.existingOrderId) {
                window.location.replace('../order-tracking/order-tracking.html?order=' + encodeURIComponent(error.payload.existingOrderId));
                return;
            }
            if (appliedCoupon) { window.NostalgiaCoupons.save(couponId, ""); appliedCoupon = ""; window.location.reload(); return; }
            checkoutQuote = null;
            document.getElementById('delivery-location-required').textContent = error.message || 'The server could not calculate this order.';
            document.getElementById('delivery-location-required').hidden = false;
        }
    }
    var continueButton = document.getElementById('checkout-continue');
    if ((!checkoutItem && !auctionOrder) || !checkoutQuote) continueButton.disabled = true;
    var orderConfirmationDialog = document.getElementById('order-confirmation-dialog');
    if (auctionOrder && auctionOrder.paymentStatus === 'paid') {
        window.location.replace('../user-buying/user-buying.html?auction=' + encodeURIComponent(auctionOrder.id));
        return;
    }
    if (auctionOrder) {
        var auctionPrice = Number(checkoutQuote && checkoutQuote.itemAmount != null ? checkoutQuote.itemAmount : auctionOrder.price);
        var auctionTotal = checkoutQuote && checkoutQuote.totalAmount != null ? Number(checkoutQuote.totalAmount) : null;
        document.getElementById('summary-product-title').textContent = auctionOrder.title;
        document.getElementById('summary-product-seller').textContent = 'Seller: Nostalgia member';
        document.getElementById('summary-product-condition').textContent = auctionOrder.condition + ' condition';
        document.getElementById('summary-product-location').textContent = 'Auction winner';
        document.getElementById('summary-item-price').textContent = auctionPrice + ' JD';
        document.getElementById('summary-delivery-fee').textContent = checkoutQuote && checkoutQuote.deliveryFee != null ? Number(checkoutQuote.deliveryFee) + ' JD' : 'Choose a delivery location';
        document.getElementById('summary-total').textContent = auctionTotal == null ? 'Choose a delivery location' : auctionTotal + ' JD';
        var auctionImage = document.getElementById('summary-product-image');
        auctionImage.hidden = false;
        auctionImage.src = /^(data:image\/|https?:\/\/|\/)/i.test(String(auctionOrder.image || '')) ? auctionOrder.image : '../assets/images/' + String(auctionOrder.image || '').replace(/\.png$/i, '.jpg');
        auctionImage.alt = auctionOrder.title;
        auctionImage.addEventListener('error', function () { auctionImage.hidden = true; }, { once: true });
        document.querySelector('#cash-confirm-dialog p strong').textContent = auctionOrder.title;
        var confirmStrong = document.querySelectorAll('#cash-confirm-dialog p strong');
        if (confirmStrong[1]) confirmStrong[1].textContent = 'Nostalgia member';
        if (confirmStrong[2]) confirmStrong[2].textContent = auctionPrice + ' JD';
        document.querySelector('.confirmation-copy').textContent = 'Your auction order is confirmed. The seller will coordinate delivery through Nostalgia.';
        var confirmationItem = document.querySelector('.confirmation-item');
        confirmationItem.querySelector('img').src = auctionImage.src;
        confirmationItem.querySelector('img').hidden = !auctionOrder.image;
        confirmationItem.querySelector('img').alt = auctionOrder.title;
        confirmationItem.querySelector('h3').textContent = auctionOrder.title;
        confirmationItem.querySelector('p').textContent = 'Seller: Nostalgia member · Auction winner';
        confirmationItem.querySelector('span').textContent = 'Auction checkout · ' + auctionPrice + ' JD';
    }
    if (checkoutItem) {
        var itemPriceValue = Number(checkoutQuote && checkoutQuote.itemAmount != null ? checkoutQuote.itemAmount : checkoutItem.price || 0);
        var itemPriceLabel = itemPriceValue + ' JD';
        var quotedDelivery = checkoutQuote && checkoutQuote.deliveryFee != null ? Number(checkoutQuote.deliveryFee) : null;
        var quotedTotal = checkoutQuote && checkoutQuote.totalAmount != null ? Number(checkoutQuote.totalAmount) : null;
        var itemDeliveryLabel = quotedDelivery == null ? 'Choose a delivery location' : quotedDelivery + ' JD';
        var itemTotalLabel = quotedTotal == null ? 'Choose a delivery location' : quotedTotal + ' JD';
        document.getElementById('summary-product-title').textContent = checkoutItem.title || 'Selected item';
        document.getElementById('summary-product-seller').textContent = 'Seller: ' + (checkoutItem.sellerName || checkoutItem.seller || 'Nostalgia member');
        document.getElementById('summary-product-condition').textContent = checkoutItem.condition || 'Condition not provided';
        document.getElementById('summary-product-location').textContent = checkoutItem.location || 'Location not provided';
        document.getElementById('summary-item-price').textContent = itemPriceLabel;
        document.getElementById('summary-delivery-fee').textContent = itemDeliveryLabel;
        document.getElementById('summary-total').textContent = itemTotalLabel;
        var itemImage = document.getElementById('summary-product-image');
        itemImage.hidden = false;
        var checkoutImage = checkoutItem.imageUrl || checkoutItem.image || '';
        itemImage.src = /^(data:image\/|https?:\/\/|\/)/i.test(String(checkoutImage)) ? checkoutImage : '../assets/images/' + String(checkoutImage).replace(/\.png$/i, '.jpg');
        itemImage.alt = checkoutItem.title || 'Selected item';
        itemImage.addEventListener('error', function () { itemImage.hidden = true; }, { once: true });
        var cashCopy = document.querySelector('#cash-confirm-dialog p');
        cashCopy.innerHTML = 'You\u2019re placing an order for <strong></strong> from <strong></strong>. Pay <strong></strong> in cash when it\u2019s delivered.';
        var cashStrong = cashCopy.querySelectorAll('strong');
        cashStrong[0].textContent = checkoutItem.title || 'Selected item';
        cashStrong[1].textContent = checkoutItem.sellerName || checkoutItem.seller || 'Nostalgia member';
        cashStrong[2].textContent = itemTotalLabel;
        var cashConfirmationProduct = orderConfirmationDialog.querySelector('.confirmation-item');
        cashConfirmationProduct.querySelector('img').src = itemImage.src;
        cashConfirmationProduct.querySelector('img').hidden = !checkoutImage;
        cashConfirmationProduct.querySelector('img').alt = checkoutItem.title || 'Selected item';
        cashConfirmationProduct.querySelector('h3').textContent = checkoutItem.title || 'Selected item';
        cashConfirmationProduct.querySelector('p').textContent = 'Seller: ' + (checkoutItem.sellerName || checkoutItem.seller || 'Nostalgia member');
        cashConfirmationProduct.querySelector('span').textContent = 'Cash on delivery · ' + itemTotalLabel;
        orderConfirmationDialog.querySelector('.confirmation-copy').textContent = 'Your order is confirmed. Pay ' + itemTotalLabel + ' in cash when the item is delivered.';
    }
    var dialog = document.getElementById('address-dialog');
    var form = document.getElementById('address-form');
    var mapElement = document.getElementById('delivery-map');
    var map = null;
    var marker = null;
    var savedDelivery = null;
    savedDelivery = await savedDeliveryRequest;
    if (savedDelivery && (!Number.isFinite(Number(savedDelivery.latitude)) || !Number.isFinite(Number(savedDelivery.longitude)))) savedDelivery = null;
    var deliveryForOrder = savedDelivery;
    var couponPanel = document.querySelector('.coupon-panel');
    function renderCouponQuote(quote) {
        var row = document.querySelector('.coupon-discount-row');
        row.hidden = !(Number(quote && quote.discountAmount) > 0);
        document.getElementById('summary-discount').textContent = row.hidden ? '—' : '−' + Number(quote.discountAmount).toFixed(2) + ' JD';
    }
    if (couponId) {
        var binding = window.NostalgiaCoupons.bind(couponPanel, couponId, async function (code) {
            var quote = await window.NostalgiaAPI.checkout.quote({ listingId: Number(couponId), couponCode: code || null });
            appliedCoupon = quote.couponCode || '';
            checkoutQuote = quote;
            renderCouponQuote(quote);
            if (deliveryForOrder && deliveryForOrder.latitude != null && deliveryForOrder.longitude != null) {
                await refreshDeliveryQuote(deliveryForOrder);
            }
            return quote;
        });
        if (appliedCoupon && checkoutQuote) binding.show(appliedCoupon, checkoutQuote.discountAmount);
        renderCouponQuote(checkoutQuote);
    }
    var selectedPoint = savedDelivery ? { lat: Number(savedDelivery.latitude), lng: Number(savedDelivery.longitude) } : null;
    var cashConfirmDialog = document.getElementById('cash-confirm-dialog');
    var paymentMethods = Array.from(document.querySelectorAll('input[name="payment_method"]'));
    var cashTitle = document.getElementById('cash-confirm-title');
    var cashCopy = cashConfirmDialog.querySelector('p');
    var cashTitleHtml = cashTitle.innerHTML;
    var cashCopyHtml = cashCopy.innerHTML;
    var payPal = null, payPalDrawn = false;
    window.NostalgiaAPI.request('/payments/methods').then(function (methods) {
        if (methods && methods.joPaccCliQ) document.getElementById('jopacc-option').hidden = false;
        payPal = methods && methods.payPal;
        // Without its keys PayPal cannot be used, so the option says so instead of failing later.
        var payPalChoice = document.querySelector('input[name="payment_method"][value="paypal"]');
        payPalChoice.disabled = !payPal;
        if (!payPal) document.getElementById('paypal-note').textContent = 'Not available yet';
        else if (payPal.test) document.getElementById('paypal-note').textContent = 'Pay online with PayPal';
        document.getElementById('paypal-option').hidden = false;
        updateContinueButton();
    }).catch(function (error) {
        // The other ways to pay stay hidden without this list, so the page says why.
        var note = document.getElementById('payment-methods-note');
        var notBuyer = error && error.status === 403;
        note.textContent = notBuyer ? 'You are signed in as an administrator. Sign in with a buyer account to place an order.' : 'The other payment methods could not be loaded. Refresh the page to try again.';
        note.hidden = false;
        if (notBuyer) { document.querySelector('.pay-options').hidden = true; continueButton.hidden = true; }
    });

    function updateContinueButton() {
        var selected = chosenMethod(), total = checkoutQuote && checkoutQuote.totalAmount;
        continueButton.textContent = selected === 'cod' ? 'Place Cash Order' : total != null ? 'Pay ' + Number(total).toFixed(2) + ' JD' : 'Pay';
        document.getElementById('card-form').hidden = selected !== 'jopacc';
        document.getElementById('paypal-area').hidden = selected !== 'paypal';
        continueButton.hidden = selected === 'paypal';
        if (selected !== 'paypal') return;
        document.getElementById('paypal-amount').textContent = total != null ? 'PayPal charges in US dollars: ' + window.NostalgiaPayPal.dollars(payPal, total) : '';
        if (!payPalDrawn) drawPayPal();
    }
    function payPalProblem(message) {
        var box = document.getElementById('paypal-error');
        box.textContent = message || ''; box.hidden = !message;
    }
    function drawPayPal() {
        payPalDrawn = true;
        payPalProblem('');
        window.NostalgiaPayPal.render('#paypal-button', payPal, {
            ready: function () {
                payPalProblem('');
                if (!deliveryReady()) return false;
                if (checkoutQuote && checkoutQuote.deliveryFee != null) return true;
                payPalProblem('The delivery fee is not ready yet. Try again in a moment.');
                return false;
            },
            orderId: async function () { return createOrder('PayPal'); },
            done: function (payment, orderId) { showPaymentResult(payment, orderId); orderConfirmationDialog.showModal(); },
            failed: function (error) {
                payPalProblem(error && error.payload && error.message || 'The order could not be placed. Please try again.');
                if (deliveryForOrder) refreshDeliveryQuote(deliveryForOrder).catch(function () {});
            }
        }).catch(function (error) { payPalDrawn = false; payPalProblem(error.message); });
    }
    function chosenMethod() {
        var selected = document.querySelector('input[name="payment_method"]:checked');
        return selected ? selected.value : null;
    }

    paymentMethods.forEach(function (method) {
        method.addEventListener('change', updateContinueButton);
    });
    function deliveryReady() {
        if (!window.NostalgiaJordanPhone || !window.NostalgiaJordanPhone.isValid(deliveryForOrder && deliveryForOrder.phone || '')) {
            openEditor();
            if (deliveryForOrder) validateDeliveryPhone();
            fields.phone.focus();
            return false;
        }
        if (!deliveryForOrder || !Number.isFinite(Number(deliveryForOrder.latitude)) || !Number.isFinite(Number(deliveryForOrder.longitude))) {
            document.getElementById('delivery-location-required').hidden = false;
            openEditor();
            return false;
        }
        return true;
    }
    async function createOrder(paymentMethod) {
        // The order is made once; another try pays the same one.
        if (currentOrder && (currentOrder.id || currentOrder.orderId)) return currentOrder.id || currentOrder.orderId;
        currentOrder = await window.NostalgiaAPI.orders.create({
            listingId: checkoutItem && (checkoutItem.id || checkoutItem.listingId) || null,
            auctionId: auctionOrder && (auctionOrder.id || auctionOrder.auctionId) || null,
            delivery: deliveryForOrder,
            paymentMethod: paymentMethod, couponCode: appliedCoupon || null, expectedTotal: checkoutQuote && checkoutQuote.totalAmount
        });
        var orderId = currentOrder && (currentOrder.id || currentOrder.orderId);
        if (!orderId) throw new Error('The server did not return the order ID. Check Buying before trying again.');
        return orderId;
    }
    continueButton.addEventListener('click', async function () {
        if (!deliveryReady()) return;
        if (!checkoutQuote || checkoutQuote.deliveryFee == null) {
            try { await refreshDeliveryQuote(deliveryForOrder); }
            catch (error) { await window.NostalgiaDialogs.alert(error.message || 'Choose a delivery location to calculate the fee.', { title: 'Delivery fee unavailable', tone: 'warning' }); return; }
        }
        document.getElementById('delivery-location-required').hidden = true;
        var method = chosenMethod();
        if (!method) return;
        if (method === 'jopacc' && !window.NostalgiaTestCard.validate()) return;
        cashTitle.innerHTML = cashTitleHtml;
        cashCopy.innerHTML = cashCopyHtml;
        var amountText = cashCopy.querySelectorAll('strong')[2];
        if (amountText) amountText.textContent = moneyJd(checkoutQuote.totalAmount);
        if (method !== 'cod') {
            cashTitle.textContent = 'Confirm payment?';
            cashCopy.textContent = 'A payment of ' + Number(checkoutQuote.totalAmount).toFixed(2) + ' JD will be sent through JoPACC CliQ.';
        }
        confirmOrder.textContent = method === 'cod' ? 'Confirm order' : 'Pay now';
        cashConfirmDialog.showModal();
    });

    var placingOrder = false;
    var confirmOrder = document.getElementById('confirm-cash-order');
    function closeCashConfirmation() {
        if (!placingOrder) cashConfirmDialog.close();
    }
    document.getElementById('cancel-cash-order').addEventListener('click', closeCashConfirmation);
    document.getElementById('cash-confirm-close').addEventListener('click', closeCashConfirmation);
    cashConfirmDialog.addEventListener('cancel', function (event) {
        event.preventDefault();
        closeCashConfirmation();
    });
    cashConfirmDialog.addEventListener('click', function (event) {
        if (event.target === cashConfirmDialog) closeCashConfirmation();
    });
    function showPaymentResult(payment, orderId) {
        var done = payment.status === 'Succeeded', dialog = orderConfirmationDialog;
        dialog.dataset.payment = done ? 'done' : payment.status === 'Failed' ? 'failed' : 'pending';
        dialog.querySelector('.confirmation-icon path').setAttribute('d', done ? 'm5 12 4.5 4.5L19 7' : payment.status === 'Failed' ? 'M7 7l10 10M17 7 7 17' : 'M12 6v6l4 2');
        document.getElementById('order-confirmation-title').textContent = done ? 'Payment complete' : payment.status === 'Failed' ? 'Payment failed' : 'Payment pending';
        dialog.querySelector('.confirmation-copy').textContent = !done ? payment.message : payment.provider === 'PayPal' ? 'PayPal confirmed your payment and your order is confirmed.' : 'JoPACC confirmed your payment and your order is confirmed.';
        dialog.querySelector('.confirmation-item span').textContent = (chosenMethod() === 'paypal' ? 'PayPal' : 'JoPACC CliQ') + ' · ' + Number(currentOrder.totalAmount).toFixed(2) + ' JD';
        var receipt = document.getElementById('payment-receipt');
        receipt.replaceChildren();
        [['Transaction reference', payment.reference], [payment.provider === 'PayPal' ? 'PayPal order' : 'Message ID', payment.messageId], ['Confirmation ID', payment.confirmationId], ['Charged amount', payment.provider === 'PayPal' && done ? Number(payment.chargedAmount).toFixed(2) + ' ' + payment.chargedCurrency : null]].forEach(function (row) {
            if (!row[1]) return;
            var title = document.createElement('dt'), value = document.createElement('dd');
            title.textContent = row[0]; value.textContent = row[1]; value.dir = 'ltr'; value.setAttribute('data-no-translate', '');
            receipt.append(title, value);
        });
        receipt.hidden = !receipt.childElementCount;
        var link = dialog.querySelector('.confirmation-actions a');
        link.href = done ? '../order-tracking/order-tracking.html?order=' + encodeURIComponent(orderId) : '../user-buying/user-buying.html';
        link.textContent = done ? 'View Order' : 'Open Buying';
    }
    confirmOrder.addEventListener('click', async function () {
        if (placingOrder) return;
        placingOrder = true;
        confirmOrder.disabled = true;
        var online = chosenMethod() !== 'cod';
        confirmOrder.textContent = online ? 'Contacting JoPACC…' : 'Placing order…';
        try {
            var orderId = await createOrder(online ? 'JoPaccCliQ' : 'CashOnDelivery');
            if (online) {
                var payment;
                // The order is saved by now, so whatever happens to the payment is shown with it and never as "order failed".
                try { payment = await window.NostalgiaAPI.request('/payments/orders/' + encodeURIComponent(orderId) + '/pay', { method: 'POST', body: {} }); }
                catch (paymentError) { payment = { status: 'Pending', message: 'We could not check the payment. Your order is saved, and you can try the payment again from Buying.' }; }
                window.NostalgiaTestCard.clear();
                showPaymentResult(payment, orderId);
                cashConfirmDialog.close();
                orderConfirmationDialog.showModal();
                return;
            }
            var actions = orderConfirmationDialog.querySelectorAll('.confirmation-actions a');
            if (actions[0]) {
                actions[0].href = '../order-tracking/order-tracking.html?order=' + encodeURIComponent(orderId);
                actions[0].textContent = 'View Order';
            }
            var total = currentOrder.totalAmount;
            var totalLabel = total != null && Number.isFinite(Number(total)) ? Number(total).toFixed(2) + ' JD' : null;
            if (totalLabel) {
                orderConfirmationDialog.querySelector('.confirmation-copy').textContent =
                    'Your order is confirmed. Pay ' + totalLabel + ' in cash when the item is delivered.';
                orderConfirmationDialog.querySelector('.confirmation-item span').textContent = 'Cash on delivery · ' + totalLabel;
            }
            cashConfirmDialog.close();
            orderConfirmationDialog.showModal();
        } catch (error) {
            cashConfirmDialog.close();
            await window.NostalgiaDialogs.alert(error.message || 'Please check Buying before trying again.', { title: 'Could not confirm order', tone: 'error' });
            try { await refreshDeliveryQuote(deliveryForOrder); } catch (_) { /* the message above already says what to do */ }
            placingOrder = false;
            confirmOrder.disabled = false;
            confirmOrder.textContent = online ? 'Pay now' : 'Confirm order';
        }
    });
    function leaveConfirmedOrder() {
        var id = currentOrder && (currentOrder.id || currentOrder.orderId);
        if (id) window.location.replace('../order-tracking/order-tracking.html?order=' + encodeURIComponent(id));
        else orderConfirmationDialog.close();
    }
    document.getElementById('close-order-confirmation').addEventListener('click', leaveConfirmedOrder);
    orderConfirmationDialog.addEventListener('cancel', function (event) {
        event.preventDefault();
        leaveConfirmedOrder();
    });
    orderConfirmationDialog.addEventListener('click', function (event) {
        if (event.target === orderConfirmationDialog) leaveConfirmedOrder();
    });
    updateContinueButton();

    var fields = {
        name: document.getElementById('recipient-name'),
        phone: document.getElementById('recipient-phone'),
        governorate: document.getElementById('recipient-governorate'),
        city: document.getElementById('recipient-city'),
        street: document.getElementById('recipient-street'),
        building: document.getElementById('recipient-building'),
        unit: document.getElementById('recipient-unit'),
        notes: document.getElementById('recipient-notes'),
        latitude: document.getElementById('delivery-latitude'),
        longitude: document.getElementById('delivery-longitude')
    };
    var phoneError = document.getElementById('recipient-phone-error');
    function validateDeliveryPhone() {
        var valid = window.NostalgiaJordanPhone && window.NostalgiaJordanPhone.isValid(fields.phone.value);
        fields.phone.setAttribute('aria-invalid', valid ? 'false' : 'true');
        phoneError.textContent = valid ? '' : 'Enter a valid Jordanian mobile number, e.g. 079 123 4567 or +962 79 123 4567.';
        return valid;
    }
    fields.phone.addEventListener('blur', validateDeliveryPhone);
    fields.phone.addEventListener('input', function () {
        if (fields.phone.getAttribute('aria-invalid') === 'true') validateDeliveryPhone();
    });

    function renderDeliveryAddress(address, isSaved) {
        var state = document.getElementById('saved-address-state');
        if (!address) {
            document.getElementById('saved-name').textContent = 'No saved address';
            document.getElementById('saved-address').textContent = 'Add your delivery location to continue.';
            document.getElementById('saved-contact').textContent = '';
            document.getElementById('saved-pin').hidden = true;
            state.hidden = true;
            return;
        }
        var summary = Array.from(new Set([address.building, address.street, address.city, address.governorate, 'Jordan'].filter(Boolean))).join(', ');
        if (address.unit) summary += ' · ' + address.unit;
        document.getElementById('saved-name').textContent = address.name || '';
        document.getElementById('saved-address').textContent = summary;
        document.getElementById('saved-contact').textContent = address.phone || '';
        var pin = document.getElementById('saved-pin');
        pin.textContent = 'Map pin: ' + Number(address.latitude).toFixed(6) + ', ' + Number(address.longitude).toFixed(6);
        pin.hidden = false;
        state.textContent = isSaved ? 'Saved for future orders' : 'For this order only · Not saved';
        state.hidden = false;
    }

    function moneyJd(value) {
        return Number(value).toLocaleString('en-US', { maximumFractionDigits: 2 }) + ' JD';
    }

    async function refreshDeliveryQuote(address) {
        var quote = await window.NostalgiaAPI.checkout.quote({
            listingId: checkoutItem && (checkoutItem.id || checkoutItem.listingId) || null,
            auctionId: auctionOrder && (auctionOrder.id || auctionOrder.auctionId) || null,
            latitude: Number(address.latitude), longitude: Number(address.longitude), couponCode: appliedCoupon || null
        });
        if (!quote || quote.deliveryFee == null || quote.totalAmount == null) throw new Error('The delivery fee could not be calculated for this map location.');
        checkoutQuote = quote;
        renderCouponQuote(quote);
        var deliveryText = moneyJd(quote.deliveryFee);
        var totalText = moneyJd(quote.totalAmount);
        document.getElementById('summary-item-price').textContent = moneyJd(quote.itemAmount);
        document.getElementById('summary-delivery-fee').textContent = deliveryText;
        document.getElementById('summary-total').textContent = totalText;
        continueButton.disabled = false;
        updateContinueButton();
        var cashAmount = document.querySelectorAll('#cash-confirm-dialog p strong');
        if (cashAmount[2]) cashAmount[2].textContent = totalText;
        var orderTotal = orderConfirmationDialog.querySelector('.confirmation-item span');
        if (orderTotal) orderTotal.textContent = 'Cash on delivery · ' + totalText;
        orderConfirmationDialog.querySelector('.confirmation-copy').textContent = 'Your order is confirmed. Pay ' + totalText + ' in cash when the item is delivered.';
        return quote;
    }

    if (savedDelivery) {
        fields.name.value = savedDelivery.name || fields.name.value;
        fields.phone.value = savedDelivery.phone || '';
        fields.governorate.value = savedDelivery.governorate || fields.governorate.value;
        fields.city.value = savedDelivery.city || '';
        fields.street.value = savedDelivery.street || '';
        fields.building.value = savedDelivery.building || '';
        fields.unit.value = savedDelivery.unit || '';
        fields.notes.value = savedDelivery.notes || '';
        fields.latitude.value = selectedPoint.lat.toFixed(6);
        fields.longitude.value = selectedPoint.lng.toFixed(6);
        document.getElementById('save-address-future').checked = true;
        renderDeliveryAddress(savedDelivery, true);
        try { await refreshDeliveryQuote(savedDelivery); }
        catch (error) { document.getElementById('delivery-location-required').textContent = error.message || 'The delivery fee could not be calculated.'; document.getElementById('delivery-location-required').hidden = false; }
    } else {
        if (savedDeliveryLoadFailed) {
            document.getElementById('saved-name').textContent = 'Address unavailable';
            document.getElementById('saved-address').textContent = 'We could not check your saved address. You can still add one for this order.';
            document.getElementById('saved-contact').textContent = '';
            document.getElementById('saved-pin').hidden = true;
            document.getElementById('saved-address-state').hidden = true;
        } else {
            renderDeliveryAddress(null, false);
        }
    }

    function updatePoint(latlng) {
        selectedPoint = latlng;
        fields.latitude.value = latlng.lat.toFixed(6);
        fields.longitude.value = latlng.lng.toFixed(6);
        document.getElementById('map-selection').textContent = 'Pinned: ' + fields.latitude.value + ', ' + fields.longitude.value;
        if (marker) {
            marker.setLatLng(latlng);
        } else {
            marker = L.marker(latlng, { draggable: true }).addTo(map);
            marker.on('dragend', function (event) { updatePoint(event.target.getLatLng()); });
        }
    }

    function initializeMap() {
        if (map || !window.L) return;
        var startingPoint = [31.9539, 35.9106];
        map = L.map(mapElement).setView(startingPoint, 12);
        L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
            maxZoom: 19,
            attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>'
        }).addTo(map);
        map.on('click', function (event) { updatePoint(event.latlng); });
        map.invalidateSize();
    }

    function openEditor() {
        var currentAddress = deliveryForOrder || savedDelivery;
        if (currentAddress) {
            fields.name.value = currentAddress.name || '';
            fields.phone.value = currentAddress.phone || '';
            fields.governorate.value = currentAddress.governorate || '';
            fields.city.value = currentAddress.city || '';
            fields.street.value = currentAddress.street || '';
            fields.building.value = currentAddress.building || '';
            fields.unit.value = currentAddress.unit || '';
            fields.notes.value = currentAddress.notes || '';
            fields.latitude.value = currentAddress.latitude;
            fields.longitude.value = currentAddress.longitude;
            selectedPoint = { lat: Number(currentAddress.latitude), lng: Number(currentAddress.longitude) };
        }
        document.getElementById('save-address-future').checked = Boolean(savedDelivery);
        dialog.showModal();
        window.setTimeout(function () {
            initializeMap();
            if (map) {
                map.invalidateSize();
                if (selectedPoint) { map.setView(selectedPoint, 15); updatePoint(selectedPoint); }
            }
        }, 80);
    }

    document.getElementById('edit-address').addEventListener('click', openEditor);
    document.getElementById('close-address').addEventListener('click', function () { dialog.close(); });
    document.getElementById('cancel-address').addEventListener('click', function () { dialog.close(); });
    dialog.addEventListener('click', function (event) {
        if (event.target === dialog) dialog.close();
    });

    document.getElementById('use-current-location').addEventListener('click', function () {
        var status = document.getElementById('map-selection');
        if (!navigator.geolocation) {
            status.textContent = 'Location access is not available in this browser. Choose a point on the map.';
            return;
        }
        status.textContent = 'Finding your current location…';
        navigator.geolocation.getCurrentPosition(function (position) {
            var point = [position.coords.latitude, position.coords.longitude];
            map.setView(point, 16);
            updatePoint({ lat: point[0], lng: point[1] });
        }, function () {
            status.textContent = 'Could not access your location. Allow location access or choose a point on the map.';
        }, { enableHighAccuracy: true, timeout: 10000 });
    });

    form.addEventListener('submit', async function (event) {
        event.preventDefault();
        var error = document.getElementById('address-error');
        error.hidden = true;
        if (!validateDeliveryPhone()) { fields.phone.focus(); return; }
        if (!form.reportValidity()) return;
        if (!selectedPoint) {
            error.textContent = 'Choose your exact delivery point on the map before saving.';
            error.hidden = false;
            return;
        }

        var delivery = {
            name: fields.name.value.trim(), phone: fields.phone.value.trim(), governorate: fields.governorate.value,
            city: fields.city.value.trim(), street: fields.street.value.trim(), building: fields.building.value.trim(),
            unit: fields.unit.value.trim(), notes: fields.notes.value.trim(), latitude: Number(fields.latitude.value), longitude: Number(fields.longitude.value)
        };
        try {
            await refreshDeliveryQuote(delivery);
            if (document.getElementById('save-address-future').checked) savedDelivery = await window.NostalgiaAPI.delivery.save(delivery) || delivery;
            deliveryForOrder = document.getElementById('save-address-future').checked ? savedDelivery : delivery;
        } catch (error) {
            document.getElementById('address-error').textContent = error.message || 'The delivery details could not be used.';
            document.getElementById('address-error').hidden = false;
            if (deliveryForOrder) {
                try { await refreshDeliveryQuote(deliveryForOrder); } catch (_) { }
            } else {
                if (checkoutQuote) { checkoutQuote.deliveryFee = null; checkoutQuote.totalAmount = null; }
                document.getElementById('summary-delivery-fee').textContent = 'Choose a delivery location';
                document.getElementById('summary-total').textContent = 'Choose a delivery location';
            }
            return;
        }
        renderDeliveryAddress(deliveryForOrder, Boolean(document.getElementById('save-address-future').checked));
        document.getElementById('delivery-location-required').hidden = true;
        dialog.close();
    });
});
