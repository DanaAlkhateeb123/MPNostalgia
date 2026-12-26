/* The page is written for the buyer. This rewrites it for the seller, and neutrally for an administrator. */
(function () {
    'use strict';
    var saleStatuses = { 'Out for Delivery': 'On the way', 'Delivered Awaiting Buyer': 'Reached the buyer', 'Delivered': 'Reached the buyer' };
    var saleEvents = {
        'Awaiting payment confirmation.': 'Waiting for the buyer to pay.',
        'The order was placed.': 'A buyer placed this order.',
        'Demo payment completed. The order is ready for seller preparation.': 'The buyer paid. You can prepare the item now.',
        'The seller saved pickup details. Pickup coordination is underway.': 'You saved the pickup details.',
        'Pickup details were saved and pickup coordination is underway.': 'You saved the pickup details.',
        'The seller updated the pickup location or contact details.': 'You updated the pickup details.',
        'The seller started preparing the order.': 'You started preparing the item.',
        'A Courier accepted the delivery assignment.': 'A courier accepted the delivery.',
        'The Courier arrived at the seller pickup location.': 'The courier arrived at your address.',
        'The item was handed to the Courier after pickup code verification.': 'You gave the item to the courier.',
        'Your item is on its way to you! ❤️': 'The item is on its way to the buyer.',
        'Your item has been delivered! Please confirm that you received it. ❤️': 'The item reached the buyer. They still need to confirm it.',
        'The Courier marked the item delivered. Buyer confirmation is still required.': 'The item reached the buyer. They still need to confirm it.',
        'The order was marked delivered. The buyer can confirm receipt.': 'The item reached the buyer. They still need to confirm it.',
        'Buyer confirmed receipt of the order.': 'The buyer confirmed receipt. This sale is complete.',
        'The order was cancelled because it was not paid in time.': 'Cancelled because the buyer did not pay in time.'
    };

    // One short sentence for where the order is: buyer, seller, administrator
    var nowTitles = {
        'Awaiting Payment': ['Waiting for your payment', 'Waiting for the buyer to pay', 'Waiting for payment'],
        'Order Confirmed': ['Your order is confirmed', 'You have a new sale', 'The order is confirmed'],
        'Preparing': ['The seller is preparing your item', 'You are preparing the item', 'The seller is preparing the item'],
        'Courier Assigned': ['A courier will collect your item', 'A courier will collect the item', 'A courier will collect the item'],
        'Pickup In Progress': ['A courier is collecting your item', 'The courier is at your address', 'The courier is at the seller'],
        'Picked Up': ['The courier has your item', 'The courier has the item', 'The courier has the item'],
        'Out for Delivery': ['Your item is on its way', 'The item is on its way to the buyer', 'The item is on its way'],
        'Delivered': ['Your item has arrived', 'The item reached the buyer', 'The item reached the buyer'],
        'Completed': ['Your order is complete', 'This sale is complete', 'This order is complete'],
        'Cancelled': ['This order was cancelled', 'This sale was cancelled', 'This order was cancelled']
    };
    nowTitles.Shipped = nowTitles['Picked Up'];
    nowTitles['Delivered Awaiting Buyer'] = nowTitles.Delivered;

    function find(selector) { return document.querySelector(selector); }
    function money(value) { return Number(value || 0).toFixed(2) + ' JD'; }

    // The reference the administrator wrote down, so the seller can compare it with the bank.
    async function showTransfer(orderId) {
        var found;
        try { found = await window.NostalgiaAPI.request('/orders/' + encodeURIComponent(orderId) + '/transfer'); } catch (_) { return; }
        if (!found || !found.reference || document.getElementById('payment-transfer')) return;
        var line = document.createElement('p'), label = document.createElement('span'), code = document.createElement('bdi'), day = document.createElement('span');
        line.id = 'payment-transfer'; line.className = 'payment-method payment-transfer';
        label.textContent = 'Transfer reference';
        code.dir = 'ltr'; code.textContent = found.reference; code.setAttribute('data-no-translate', ''); day.setAttribute('data-no-translate', '');
        function write() { day.textContent = new Date(window.NostalgiaTime.parse(found.sentAt)).toLocaleDateString(document.documentElement.lang === 'ar' ? 'ar-JO-u-nu-latn' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Amman' }); }
        write(); window.addEventListener('nostalgia-language-changed', write);
        line.append(label, ' ', code, ' · ', day);
        document.getElementById('payment-method').after(line);
    }
    // A new element, because the translator remembers the words of headings it has already seen.
    function heading(selector, text, accent) {
        var old = find(selector), fresh = old.cloneNode(false), mark = document.createElement('span');
        fresh.removeAttribute('data-no-translate');
        mark.className = 'heading-accent'; mark.textContent = accent;
        fresh.append(text + ' ', mark);
        old.replaceWith(fresh);
    }
    function head(eyebrow, text, accent, subtitle) {
        find('.track-eyebrow').textContent = eyebrow;
        heading('.track-heading', text, accent);
        find('.track-subtitle').textContent = subtitle;
    }

    // What the seller should do at this moment
    function nextStep(order, sale) {
        var arrange = { text: 'Arrange the pickup, then start preparing the item.', label: 'Arrange pickup', href: '../notifications/notifications.html' + (sale.pickupNotificationId ? '?pickup=' + encodeURIComponent(sale.pickupNotificationId) : '') };
        var sales = '../user-selling/user-selling.html';
        switch (order.status) {
            case 'Awaiting Payment': return { text: 'Wait for the buyer to pay. We will tell you when they do.' };
            case 'Order Confirmed': return sale.pickup ? { text: 'Start preparing the item from My sales.', label: 'Open My sales', href: sales } : arrange;
            case 'Preparing': return { text: 'Pack the item. We are finding a courier.' };
            case 'Courier Assigned': return { text: 'Pack the item. The courier is coming to you.' };
            case 'Pickup In Progress': return { text: 'Give the courier the item and your pickup code from My sales.', label: 'Open My sales', href: sales };
            case 'Picked Up': case 'Shipped': case 'Out for Delivery': return { text: 'Nothing to do. The courier has the item.' };
            case 'Delivered': case 'Delivered Awaiting Buyer': return { text: 'Nothing to do. The buyer needs to confirm receipt.' };
            case 'Completed': return { text: 'This sale is complete.' };
            case 'Cancelled': return { text: 'Nothing to do. This sale was cancelled.' };
            default: return { text: 'Order status updates appear here.' };
        }
    }

    window.NostalgiaTrackingView = {
        saleStatus: function (status) { return saleStatuses[status] || status; },
        saleEvent: function (text) { return /^Buyer cancelled before seller preparation\./.test(text || '') ? 'The buyer cancelled before you started preparing.' : saleEvents[text] || text; },
        nowTitle: function (status, viewer) { return (nowTitles[status] || [status, status, status])[viewer]; },
        purchase: function (status) {
            if (status === 'Completed') head('YOUR FIND', 'It is finally', 'home.', 'We hope you love it as much as its last owner did.');
            if (status === 'Cancelled') head('YOUR ORDER', 'This order was', 'cancelled.', 'You can still find something with a story.');
        },
        admin: function () {
            head('ORDER', 'Order', 'progress', 'Every step of this order.');
            heading('.summary-heading', 'The', 'order');
        },
        sale: function (order) {
            var sale = order.sale || {}, cancelled = order.status === 'Cancelled', done = order.status === 'Completed';
            var back = find('.track-back');
            back.href = '../user-selling/user-selling.html'; back.textContent = '← Back to Selling';
            head('YOUR SALE', cancelled ? 'This sale was' : done ? 'Sold and home' : 'On its way to a', cancelled ? 'cancelled.' : done ? 'safely.' : 'new home.', 'Follow your sale from your door to the buyer.');
            heading('.summary-heading', 'Your', 'sale');

            find('.aside-price').textContent = cancelled ? 'No money is due for this sale.' : 'You receive ' + money(sale.netAmount);
            find('.aside-price-note').textContent = cancelled ? '' : 'Sold for ' + money(order.itemPrice) + ' · Commission: ' + money(sale.commissionAmount);

            var avatar = find('.seller-track-avatar');
            avatar.textContent = 'N';
            find('.aside-seller-info p').textContent = order.buyerName || 'Nostalgia buyer';
            find('.aside-seller-info div > span').textContent = 'Buyer';

            var paid = order.payoutStatus === 'Paid', due = paid || order.payoutStatus === 'Due';
            var status = find('#payment-status');
            find('.payment-status-line .label').textContent = 'Your earnings';
            status.textContent = cancelled ? 'Payout cancelled' : paid ? 'Paid to you' : due ? 'Payout due' : 'Payout pending';
            status.classList.toggle('is-paid', due && !cancelled); status.classList.toggle('is-pending', !due || cancelled);
            find('#payment-method').textContent = cancelled ? 'No money is due for this sale.'
                : paid ? 'Nostalgia sent you this amount.'
                : due ? 'The buyer confirmed receipt. Nostalgia owes you this amount.'
                : sale.buyerPaid ? 'The buyer paid. Your money is due after they confirm receipt.'
                : order.status === 'Awaiting Payment' ? 'The buyer has not paid yet.' : 'The buyer pays on delivery. Your money is due after they confirm receipt.';

            if (paid && !cancelled) showTransfer(order.id || order.orderId);

            var place = find('#ship-to'), pickup = sale.pickup;
            place.querySelector('.label').textContent = 'Pickup from you';
            place.querySelector('.strong').textContent = pickup ? pickup.contactName : 'Not arranged yet';
            place.querySelector('.small').textContent = pickup ? [pickup.street, pickup.building, pickup.unit, pickup.city, pickup.governorate].filter(Boolean).join(', ') : '';
            find('#sale-courier').hidden = cancelled;
            find('#sale-courier .strong').textContent = sale.courierName || 'Not assigned yet';
            var next = nextStep(order, sale), step = find('#sale-next-step');
            find('#delivery-when').hidden = true;
            step.hidden = false;
            step.querySelector('.tracking-chip').textContent = next.text;
            if (next.href) {
                var link = document.createElement('a');
                link.className = 'now-action'; link.href = next.href; link.textContent = next.label;
                step.after(link);
            }
        }
    };
})();
