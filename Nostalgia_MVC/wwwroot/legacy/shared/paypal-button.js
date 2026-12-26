/* PayPal's own button. The buyer signs in and pays in PayPal's window; the server creates the payment and captures it. */
(function () {
    'use strict';
    var loading;
    function load(settings) {
        if (window.paypal && window.paypal.Buttons) return Promise.resolve(window.paypal);
        if (!loading) loading = new Promise(function (resolve, reject) {
            var script = document.createElement('script');
            script.src = 'https://www.paypal.com/sdk/js?' + new URLSearchParams({ 'client-id': settings.clientId, currency: settings.currency, intent: 'capture', components: 'buttons', 'disable-funding': 'card,credit,paylater,venmo' });
            script.onload = function () { if (window.paypal && window.paypal.Buttons) resolve(window.paypal); else script.onerror(); };
            script.onerror = function () { loading = null; script.remove(); reject(new Error('PayPal could not be loaded. Check your connection and try again.')); };
            document.head.append(script);
        });
        return loading;
    }
    function post(orderId, action) {
        return window.NostalgiaAPI.request('/payments/orders/' + encodeURIComponent(orderId) + '/paypal' + action, { method: 'POST', body: {} });
    }

    window.NostalgiaPayPal = {
        dollars: function (settings, dinars) { return (Math.round((Number(dinars) / settings.jodPerDollar + 1e-9) * 100) / 100).toFixed(2) + ' USD'; },
        /**
         * options.ready()   may stop the click, for example when the address is missing
         * options.orderId() gives the Nostalgia order, creating it the first time
         * options.done(payment) gets what the server answered
         * options.failed(error) when there is no order to show
         */
        render: async function (host, settings, options) {
            var paypal = await load(settings), orderId = null, finished = false;
            function finish(payment) { if (!finished) { finished = true; options.done(payment, orderId); } }
            await paypal.Buttons({
                style: { layout: 'vertical', color: 'gold', shape: 'pill', label: 'pay', height: 48 },
                onClick: function (data, actions) { return !options.ready || options.ready() ? actions.resolve() : actions.reject(); },
                createOrder: async function () {
                    finished = false;
                    orderId = await options.orderId();
                    var payment = await post(orderId, '');
                    if (payment.status === 'Ready') return payment.messageId;
                    finish(payment);
                    throw new Error(payment.message);
                },
                onApprove: async function () {
                    try { finish(await post(orderId, '/capture')); }
                    catch (error) { finish({ status: 'Pending', message: 'We could not check the payment. Your order is saved, and you can try the payment again from Buying.' }); }
                },
                onCancel: function () { finish({ status: 'Pending', message: 'You closed PayPal before paying. Your order is saved, and you can pay from Buying.' }); },
                onError: function (error) {
                    if (finished) return;
                    if (orderId) finish({ status: 'Pending', message: 'PayPal could not complete the payment. Your order is saved, and you can try again from Buying.' });
                    else options.failed(error);
                }
            }).render(host);
        }
    };
})();
