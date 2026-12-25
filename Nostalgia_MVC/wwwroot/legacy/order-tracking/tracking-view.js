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

    function find(selector) { return document.querySelector(selector); }
    function money(value) { return Number(value || 0).toFixed(2) + ' JD'; }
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

            var due = order.payoutStatus === 'Due';
            var status = find('#payment-status');
            find('.payment-status-line .label').textContent = 'Your earnings';
            status.textContent = cancelled ? 'Payout cancelled' : due ? 'Payout due' : 'Payout pending';
            status.classList.toggle('is-paid', due && !cancelled); status.classList.toggle('is-pending', !due || cancelled);
            find('#payment-method').textContent = cancelled ? 'No money is due for this sale.'
                : due ? 'The buyer confirmed receipt. Nostalgia owes you this amount.'
                : sale.buyerPaid ? 'The buyer paid. Your money is due after they confirm receipt.'
                : order.status === 'Awaiting Payment' ? 'The buyer has not paid yet.' : 'The buyer pays on delivery. Your money is due after they confirm receipt.';

            var rows = document.querySelectorAll('.aside-delivery > div:not(.payment-summary)');
            var pickup = sale.pickup;
            rows[0].querySelector('.label').textContent = 'Pickup from you';
            rows[0].querySelector('.strong').textContent = pickup ? pickup.contactName : 'Not arranged yet';
            rows[0].querySelector('.small').textContent = pickup ? [pickup.street, pickup.building, pickup.unit, pickup.city, pickup.governorate].filter(Boolean).join(', ') : '';
            rows[1].querySelector('.label').textContent = 'Courier';
            rows[1].querySelector('#estimated-delivery').textContent = sale.courierName || 'Not assigned yet';
            var next = nextStep(order, sale);
            rows[2].querySelector('.label').textContent = 'What happens now';
            rows[2].querySelector('.tracking-chip').textContent = next.text;
            if (next.href) {
                var link = document.createElement('a');
                link.className = 'sale-next'; link.href = next.href; link.textContent = next.label;
                rows[2].append(link);
            }
        }
    };
})();
