/* The audit log: filters and pages are worked out on the server, so a long log stays quick. */
(function () {
    'use strict';
    var table = document.querySelector('.audit-table');
    if (!table || !window.NostalgiaAPI) return;
    var rows = document.getElementById('audit-rows'), empty = document.getElementById('audit-empty');
    var search = document.getElementById('audit-search'), category = document.getElementById('audit-category'), range = document.getElementById('audit-range');
    var exportLink = document.getElementById('audit-export'), exportPath = exportLink.getAttribute('href');
    var page = window.NostalgiaPager.savedPage('audit'), latest = 0, typing;
    var pager = window.NostalgiaPager.bar('audit', window.NostalgiaPager.rows, function (to, moved) { page = to; load().then(function () { if (moved) window.NostalgiaPager.toTop(table); }); });
    empty.after(pager.node);
    var tones = { 'Listing approved': 'success', 'Seller paid': 'success', 'Member verified': 'success', 'Account reactivated': 'success', 'Courier activated': 'success', 'Courier added': 'success', 'Auction resumed': 'success',
        'Listing rejected': 'error', 'Order cancelled': 'error', 'Auction cancelled': 'error', 'Account suspended': 'error', 'Account deleted': 'error', 'Courier deactivated': 'error', 'Sign-in failed': 'error',
        'Listing returned': 'warning', 'Auction paused': 'warning', 'Verification removed': 'warning', 'Courier password reset': 'warning', 'Password changed': 'warning' };

    function make(tag, name, text, asWritten) {
        var node = document.createElement(tag);
        if (name) node.className = name;
        if (text != null) node.textContent = text;
        // Names, titles and reasons stay in the words they were written in.
        if (asWritten) { node.setAttribute('data-no-translate', ''); node.dir = 'auto'; }
        return node;
    }
    function filters() {
        var picked = {};
        if (category.value !== 'all') picked.category = category.value;
        if (range.value !== 'all') picked.range = range.value;
        if (search.value.trim()) picked.search = search.value.trim();
        return picked;
    }

    function summary(numbers) {
        var host = document.getElementById('audit-summary');
        host.replaceChildren.apply(host, [
            ['All entries', numbers.total, 'Since the log was started'], ['Today', numbers.today, 'Since midnight'],
            ['Entries this week', numbers.week, 'Last 7 days'], ['Failed sign-ins', numbers.failedSignIns, 'To administrator accounts, last 7 days']
        ].map(function (item) {
            var card = make('article', 'kpi span-3'), top = make('div', 'kpi-top'), foot = make('div', 'kpi-foot');
            top.append(make('span', 'kpi-label', item[0]));
            foot.append(make('span', 'kpi-note', item[2]));
            card.append(top, make('div', 'kpi-value', Number(item[1]).toLocaleString('en-US')), foot);
            return card;
        }));
    }

    function row(entry) {
        var line = make('tr'), when = new Date(window.NostalgiaTime.parse(entry.createdAt));
        var arabic = document.documentElement.lang === 'ar', format = arabic ? 'ar-JO-u-nu-latn' : 'en-GB';
        var time = make('td', 'audit-time'), stamp = make('time', '', when.toLocaleDateString(format, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Amman' }));
        stamp.dateTime = when.toISOString();
        stamp.setAttribute('data-no-translate', '');
        var clock = make('small', '', when.toLocaleTimeString(format, { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Amman' }));
        clock.setAttribute('data-no-translate', '');
        time.append(stamp, clock);

        var who = make('td');
        who.append(make('span', 'strong', entry.actorName, true));
        var action = make('td');
        action.append(make('span', 'pill pill--' + (tones[entry.action] || 'muted'), entry.action), make('small', '', entry.category));

        var item = make('td', 'audit-item');
        if (entry.target) item.append(make('span', '', entry.target, true));

        var change = make('td', 'audit-change');
        // A courier's name is a name; everything else is a state with a translation.
        var names = entry.category === 'Deliveries';
        if (entry.before) change.append(make('s', '', entry.before, names), make('span', 'audit-arrow', '→'));
        if (entry.after) change.append(make('span', 'strong', entry.after, names));
        if (entry.details) {
            var note = make('small');
            if (entry.category === 'Settings') entry.details.split(', ').forEach(function (part, i) { if (i) note.append(' · '); note.append(make('span', '', part)); });
            else note.append(make('span', '', entry.details, entry.category !== 'Security'));
            change.append(note);
        }
        var address = make('td', 'muted', entry.ipAddress || '', !!entry.ipAddress);
        if (entry.ipAddress) address.dir = 'ltr';
        if (arabic && entry.ipAddress) address.style.textAlign = 'right';
        line.append(time, who, action, item, change, address);
        return line;
    }

    function say(message) {
        empty.hidden = !message;
        empty.textContent = message || '';
        table.parentElement.hidden = !!message;
    }

    async function load() {
        var turn = ++latest, picked = filters();
        exportLink.href = exportPath + '?' + new URLSearchParams(picked);
        table.setAttribute('aria-busy', 'true');
        try {
            var answer = await window.NostalgiaAPI.admin.resource('audit-logs', Object.assign({ page: page, size: pager.size }, picked));
            // A slower answer to an earlier search must not replace this one.
            if (turn !== latest) return;
            page = pager.draw(answer.total, answer.page);
            summary(answer.summary);
            rows.replaceChildren.apply(rows, answer.items.map(row));
            say(answer.total ? '' : Object.keys(picked).length ? 'No entries match your filters.' : 'Nothing has been recorded yet.');
        } catch (error) {
            if (turn !== latest) return;
            pager.draw(0, 1);
            say('The audit log could not be loaded. Please try again.');
        } finally {
            if (turn === latest) table.removeAttribute('aria-busy');
        }
    }
    function restart() { page = 1; load(); }

    category.addEventListener('change', restart);
    range.addEventListener('change', restart);
    search.addEventListener('input', function () { clearTimeout(typing); typing = setTimeout(restart, 300); });
    window.addEventListener('nostalgia-language-changed', load);
    load();
})();
