/* Money owed to sellers. It is sent outside the site; here the administrator writes down that it was sent. */
(function () {
    'use strict';
    var table = document.querySelector('.payouts-table');
    if (!table || !window.NostalgiaAPI) return;
    var rows = document.getElementById('payouts-rows'), empty = document.getElementById('payouts-empty'), total = document.getElementById('payouts-total');
    var search = document.getElementById('payouts-search'), status = document.getElementById('payouts-status');
    var page = window.NostalgiaPager.savedPage('payouts'), latest = 0, typing;
    var pager = window.NostalgiaPager.bar('payouts', window.NostalgiaPager.rows, function (to, moved) { page = to; load().then(function () { if (moved) window.NostalgiaPager.toTop(table); }); });
    empty.after(pager.node);

    function make(tag, name, text, asWritten) {
        var node = document.createElement(tag);
        if (name) node.className = name;
        if (text != null) node.textContent = text;
        if (asWritten) { node.setAttribute('data-no-translate', ''); node.dir = 'auto'; }
        return node;
    }
    function ltr(text) { var node = make('bdi', '', text, true); node.dir = 'ltr'; return node; }
    function money(amount) { return Number(amount).toFixed(2) + ' JD'; }
    function day(value) {
        var when = new Date(window.NostalgiaTime.parse(value));
        return when.toLocaleDateString(document.documentElement.lang === 'ar' ? 'ar-JO-u-nu-latn' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Amman' });
    }

    function row(entry) {
        var line = make('tr'), order = make('td'), seller = make('td'), contact = make('small'), state = make('td');
        order.append(ltr(entry.orderNumber), make('small', 'piece-title', entry.item, true));
        contact.append(ltr(entry.phone || entry.email)); seller.append(make('span', 'strong', entry.seller, true), contact);
        if (entry.paidAt) {
            var note = make('small');
            state.append(make('span', 'pill pill--success', 'Paid'));
            if (entry.reference) { note.append(make('span', '', 'Transfer reference'), ' ', ltr(entry.reference)); state.append(note); }
        } else {
            var button = make('button', 'admin-action admin-action--primary', 'Mark as paid');
            button.type = 'button';
            button.addEventListener('click', function () { pay(entry, button); });
            state.append(button);
        }
        line.append(make('td', 'payouts-day', day(entry.paidAt || entry.dueSince), true), order, seller, make('td', 'payments-amount', money(entry.amount)), state);
        return line;
    }
    async function pay(entry, button) {
        var reference = await window.NostalgiaDialogs.prompt('Send ' + money(entry.amount) + ' to ' + entry.seller + ' from your bank or CliQ first. Then write the transfer reference here, and the seller is told.',
            { title: 'Did you send the money?', inputLabel: 'Transfer reference', placeholder: 'Transfer reference', requiredMessage: 'Write the transfer reference.', confirmText: 'Mark as paid', cancelText: 'Go back' });
        if (reference == null) return;
        button.disabled = true;
        try { await window.NostalgiaAPI.request('/admin/payouts/' + entry.id + '/paid', { method: 'POST', body: { reference: reference } }); }
        catch (error) { await window.NostalgiaDialogs.alert(error.message || 'The payment could not be saved. Please try again.', { title: 'Not saved', tone: 'error' }); }
        load();
    }
    function say(message) { empty.hidden = !message; empty.textContent = message || ''; table.parentElement.hidden = !!message; }

    async function load() {
        var turn = ++latest, text = search.value.trim(), paid = status.value === 'paid', filters = { status: status.value, page: page, size: pager.size };
        if (text) filters.search = text;
        table.setAttribute('aria-busy', 'true');
        try {
            var answer = await window.NostalgiaAPI.admin.resource('payouts', filters);
            if (turn !== latest) return;
            page = pager.draw(answer.total, answer.page);
            total.textContent = paid ? 'Paid to sellers: ' + money(answer.summary.paid.amount) : 'You owe sellers: ' + money(answer.summary.due.amount);
            table.querySelector('[data-day]').textContent = paid ? 'Paid on' : 'Due since';
            rows.replaceChildren.apply(rows, answer.items.map(row));
            say(answer.total ? '' : text ? 'No sellers match your search.' : paid ? 'No seller has been marked as paid yet.' : 'You do not owe any seller right now.');
        } catch (error) {
            if (turn !== latest) return;
            pager.draw(0, 1);
            say('The seller payouts could not be loaded. Please try again.');
        } finally { if (turn === latest) table.removeAttribute('aria-busy'); }
    }
    function restart() { page = 1; load(); }
    status.addEventListener('change', restart);
    search.addEventListener('input', function () { clearTimeout(typing); typing = setTimeout(restart, 300); });
    window.addEventListener('nostalgia-language-changed', load);
    load();
})();
