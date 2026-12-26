/* Payment history: filters and pages are worked out on the server. */
(function () {
    'use strict';
    var table = document.querySelector('.payments-table');
    if (!table || !window.NostalgiaAPI) return;
    var rows = document.getElementById('payments-rows'), empty = document.getElementById('payments-empty');
    var search = document.getElementById('payments-search'), status = document.getElementById('payments-status'), range = document.getElementById('payments-range'), provider = document.getElementById('payments-provider');
    var page = window.NostalgiaPager.savedPage('payments'), latest = 0, typing;
    var pager = window.NostalgiaPager.bar('payments', window.NostalgiaPager.rows, function (to, moved) { page = to; load().then(function () { if (moved) window.NostalgiaPager.toTop(table); }); });
    empty.after(pager.node);
    var states = { Succeeded: ['Successful', 'success'], Pending: ['Pending', 'warning'], Failed: ['Failed', 'error'] };

    function make(tag, name, text, asWritten) {
        var node = document.createElement(tag);
        if (name) node.className = name;
        if (text != null) node.textContent = text;
        if (asWritten) { node.setAttribute('data-no-translate', ''); node.dir = 'auto'; }
        return node;
    }
    function money(amount) { return Number(amount).toFixed(2) + ' JD'; }

    function summary(totals) {
        var host = document.getElementById('payments-summary');
        host.replaceChildren.apply(host, [['Successful', totals.succeeded], ['Pending', totals.pending], ['Failed', totals.failed], ['All payments', totals.all]].map(function (item) {
            var card = make('article', 'kpi span-3'), top = make('div', 'kpi-top'), foot = make('div', 'kpi-foot');
            top.append(make('span', 'kpi-label', item[0]));
            foot.append(make('span', 'kpi-note', 'Number of payments: ' + item[1].count));
            card.append(top, make('div', 'kpi-value', money(item[1].amount)), foot);
            return card;
        }));
    }
    function row(entry) {
        var line = make('tr'), when = new Date(window.NostalgiaTime.parse(entry.createdAt)), format = document.documentElement.lang === 'ar' ? 'ar-JO-u-nu-latn' : 'en-GB';
        var time = make('td', 'audit-time'), stamp = make('time', '', when.toLocaleDateString(format, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Amman' }));
        stamp.dateTime = when.toISOString(); stamp.setAttribute('data-no-translate', '');
        var clock = make('small', '', when.toLocaleTimeString(format, { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Amman' })); clock.setAttribute('data-no-translate', '');
        time.append(stamp, clock);
        var order = make('td'), number = make('bdi', '', entry.orderNumber, true); number.dir = 'ltr'; order.append(number);
        var buyer = make('td'); buyer.append(make('span', 'strong', entry.buyer, true));
        var state = make('td'), look = states[entry.status] || [entry.status, 'muted'];
        state.append(make('span', 'pill pill--' + look[1], look[0]));
        if (entry.refundAmount > 0) state.append(make('small', '', (entry.refundStatus === 'Refunded' ? 'Refunded: ' : 'Refund pending: ') + money(entry.refundAmount)));
        if (entry.reason) state.append(make('small', '', entry.reason));
        var ids = make('td', 'payments-ids');
        [['Transaction reference', entry.reference], [entry.provider === 'PayPal' ? 'PayPal order' : 'Message ID', entry.messageId], ['Confirmation ID', entry.confirmationId], ['Refund ID', entry.refundId]].forEach(function (item) {
            if (!item[1]) return;
            var part = make('small'), id = make('bdi', '', item[1], true); id.dir = 'ltr';
            part.append(make('span', '', item[0]), ' ', id); ids.append(part);
        });
        var amount = make('td', 'payments-amount'), charged = make('small', '', Number(entry.chargedAmount).toFixed(2) + ' ' + entry.chargedCurrency);
        amount.append(make('span', '', money(entry.amount)));
        if (entry.chargedCurrency !== entry.currencyCode) { charged.setAttribute('data-no-translate', ''); amount.append(charged); }
        line.append(time, order, buyer, make('td', '', entry.provider), amount, state, ids);
        return line;
    }
    function say(message) { empty.hidden = !message; empty.textContent = message || ''; table.parentElement.hidden = !!message; }

    async function load() {
        var turn = ++latest, picked = {};
        if (status.value !== 'all') picked.status = status.value;
        if (provider.value !== 'all') picked.provider = provider.value;
        if (range.value !== 'all') picked.range = range.value;
        if (search.value.trim()) picked.search = search.value.trim();
        table.setAttribute('aria-busy', 'true');
        try {
            var answer = await window.NostalgiaAPI.admin.resource('payments', Object.assign({ page: page, size: pager.size }, picked));
            // A slower answer to an earlier search must not replace this one.
            if (turn !== latest) return;
            page = pager.draw(answer.total, answer.page);
            summary(answer.summary);
            rows.replaceChildren.apply(rows, answer.items.map(row));
            say(answer.total ? '' : Object.keys(picked).length ? 'No payments match your filters.' : 'No online payments yet.');
        } catch (error) {
            if (turn !== latest) return;
            pager.draw(0, 1);
            say('The payments could not be loaded. Please try again.');
        } finally { if (turn === latest) table.removeAttribute('aria-busy'); }
    }
    function restart() { page = 1; load(); }
    status.addEventListener('change', restart);
    range.addEventListener('change', restart);
    provider.addEventListener('change', restart);
    search.addEventListener('input', function () { clearTimeout(typing); typing = setTimeout(restart, 300); });
    window.addEventListener('nostalgia-language-changed', load);
    load();
})();
