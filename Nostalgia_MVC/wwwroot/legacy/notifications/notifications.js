document.addEventListener('DOMContentLoaded', function () {
    'use strict';
    var store = window.NostalgiaNotifications, api = window.NostalgiaAPI.notifications, filter = 'all', items = [];
    var $ = function (id) { return document.getElementById(id); };
    var icons = {
        orders: '<path d="m3 7 9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10"/>',
        selling: '<path d="M4 9h16l-2 12H6zM8 9V6a4 4 0 0 1 8 0v3"/>',
        auctions: '<path d="m5 15 8-8 4 4-8 8zM11 5l2-2 8 8-2 2zM3 21h13"/>',
        listings: '<path d="M3 4h9l9 9-8 8-10-9z"/><circle cx="8" cy="8" r="1.5"/>',
        truck: '<path d="M2 6h12v11H2zM14 10h4l4 4v3h-8z"/><circle cx="7" cy="18" r="2"/><circle cx="17.5" cy="18" r="2"/>',
        check: '<path d="m5 12.5 4.5 4.5L19 7"/>',
        cancel: '<path d="m7 7 10 10M17 7 7 17"/>',
        trophy: '<path d="M7 4h10v5a5 5 0 0 1-10 0zM7 6H4c0 3 1 4 3 4M17 6h3c0 3-1 4-3 4M12 14v4M8 21h8"/>'
    };
    var tasks = { pickup: 'Add pickup address', pay: 'Continue to payment', confirm: 'Confirm received', review: 'Review listing' };

    function el(tag, cls, value) { var node = document.createElement(tag); if (cls) node.className = cls; if (value != null) node.textContent = value; return node; }
    function svg(path) { return '<svg viewBox="0 0 24 24" aria-hidden="true">' + path + '</svg>'; }
    function say(message) { $('notification-status').textContent = message; }
    function money(value) { value = Number(value); return Number.isInteger(value) ? String(value) : value.toFixed(2); }
    function stamp(item) { return window.NostalgiaTime.parse(item.createdAt); }
    function iconFor(item) {
        var type = item.type || '';
        if (type === 'AuctionWon') return icons.trophy;
        if (/cancelled|expired|unpaid|rejected/i.test(type)) return icons.cancel;
        if (/completed|delivered|approved/i.test(type)) return icons.check;
        if (/courier|delivery/i.test(type)) return icons.truck;
        return icons[item.group] || icons.orders;
    }
    function ago(time) {
        var minutes = Math.max(0, Math.floor((Date.now() - time) / 60000)), hours = Math.floor(minutes / 60);
        if (minutes < 1) return 'Just now';
        if (minutes < 60) return minutes + (minutes === 1 ? ' minute ago' : ' minutes ago');
        return hours < 6 ? hours + (hours === 1 ? ' hour ago' : ' hours ago') : window.NostalgiaTime.time(time);
    }
    function dayName(time) {
        var day = window.NostalgiaTime.date(time, { month: 'long' });
        return day === window.NostalgiaTime.date(Date.now(), { month: 'long' }) ? 'Today' : day === window.NostalgiaTime.date(Date.now() - 86400000, { month: 'long' }) ? 'Yesterday' : day;
    }

    // Many bids on the same auction become one notice that carries the others with it.
    function stacked(list) {
        var seen = {}, result = [];
        list.forEach(function (item) {
            var first = item.stackKey && seen[item.stackKey];
            if (first) { first.members.push(item); if (!item.read) first.unread = true; return; }
            var entry = { item: item, members: [item], unread: !item.read };
            if (item.stackKey) seen[item.stackKey] = entry;
            result.push(entry);
        });
        return result;
    }
    function setRead(entry, value) {
        var changed = entry.members.filter(function (item) { return item.read !== value; });
        changed.forEach(function (item) { item.read = value; });
        return Promise.all(changed.map(function (item) { return api.update(item.id, { isRead: value }); }))
            .then(function () { window.dispatchEvent(new Event('nostalgia-notifications-changed')); })
            .catch(function (error) { say(error.message || 'Changes could not be saved.'); });
    }
    function photo(item) {
        var box = el('span', 'note-photo'), source = item.item && item.item.image;
        box.setAttribute('aria-hidden', 'true');
        if (source) {
            var image = el('img'); image.alt = ''; image.loading = 'lazy'; image.src = source;
            image.addEventListener('error', function () { box.innerHTML = svg(iconFor(item)); }, { once: true });
            var badge = el('span', 'note-badge'); badge.innerHTML = svg(iconFor(item));
            box.append(image, badge);
        } else box.innerHTML = svg(iconFor(item));
        return box;
    }
    function facts(item) {
        var row = el('div', 'note-facts');
        if (item.item && item.item.price != null) row.append(el('strong', '', money(item.item.price) + ' JD'));
        if (item.orderId && item.item && item.item.fromAuction) { var from = el('span', 'note-from'); from.innerHTML = svg(icons.auctions); from.append(el('span', '', 'From an auction')); row.append(from); }
        if (item.orderNumber) row.append(el('span', '', 'Order #' + item.orderNumber));
        return row;
    }
    function itemName(tag, cls, item) { var name = el(tag, cls); name.setAttribute('data-no-translate', ''); name.append(el('bdi', '', item.item.title)); return name; }

    function task(item) {
        var card = el('article', 'note task is-unread'), copy = el('div');
        copy.append(el('p', 'note-event', item.title));
        copy.append(item.item ? itemName('p', 'note-item', item) : '');
        copy.append(el('p', 'note-body', item.body), facts(item));
        var button;
        if (item.needs === 'pickup') {
            button = el('button', 'task-button', tasks.pickup); button.type = 'button';
            button.setAttribute('aria-haspopup', 'dialog'); button.setAttribute('aria-controls', 'pickup-dialog');
            button.addEventListener('click', function () { window.NostalgiaPickup.open(item.id); });
        } else {
            button = el('a', 'task-button', tasks[item.needs]); button.href = item.link;
            button.addEventListener('click', function () { setRead({ members: [item] }, true); });
        }
        card.append(photo(item), copy, button);
        return card;
    }
    function closeMenus() {
        document.querySelectorAll('.note-menu').forEach(function (menu) { menu.hidden = true; });
        document.querySelectorAll('.note-more').forEach(function (button) { button.setAttribute('aria-expanded', 'false'); });
    }
    function menuButton(text, action) { var button = el('button', '', text); button.type = 'button'; button.addEventListener('click', action); return button; }
    function note(entry) {
        var item = entry.item, card = el('article', 'note' + (entry.unread ? ' is-unread' : '')), copy = el('div');
        var event = el('p', 'note-event');
        if (item.link) {
            var link = el('a', '', item.title); link.href = item.link;
            link.addEventListener('click', function () { setRead(entry, true); });
            event.append(link);
        } else event.textContent = item.title;
        copy.append(event);
        if (item.item) copy.append(itemName('p', 'note-item', item));
        if (item.body) copy.append(el('p', 'note-body', item.body));
        var row = facts(item);
        if (item.type === 'AuctionNewBid' && entry.members.length > 1) row.append(el('span', '', entry.members.length + ' bids'));
        if (row.childNodes.length) copy.append(row);

        var side = el('div', 'note-side'), time = el('time'), at = stamp(item);
        if (Number.isFinite(at)) { time.dateTime = new Date(at).toISOString(); time.textContent = ago(at); time.title = window.NostalgiaTime.dateTime(at) + ' · Jordan'; }
        var options = el('div', 'note-options'), more = el('button', 'note-more'), menu = el('div', 'note-menu');
        more.type = 'button'; more.innerHTML = svg('<circle cx="12" cy="5" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="12" cy="19" r="1.8"/>');
        more.setAttribute('aria-label', 'More options'); more.setAttribute('aria-expanded', 'false'); menu.hidden = true;
        more.addEventListener('click', function () { var open = menu.hidden; closeMenus(); menu.hidden = !open; more.setAttribute('aria-expanded', String(open)); });
        if (window.NostalgiaPickup.eligible(item)) menu.append(menuButton(window.NostalgiaPickup.hasDetails(item) ? 'Edit pickup address' : 'Add pickup address', function () { closeMenus(); window.NostalgiaPickup.open(item.id); }));
        menu.append(menuButton(entry.unread ? 'Mark as read' : 'Mark as unread', function () { setRead(entry, entry.unread); render(); }));
        menu.append(menuButton('Dismiss', function () {
            items = items.filter(function (other) { return entry.members.indexOf(other) < 0; }); render();
            Promise.all(entry.members.map(function (member) { return api.remove(member.id); }))
                .then(function () { window.dispatchEvent(new Event('nostalgia-notifications-changed')); })
                .catch(function (error) { say(error.message || 'Changes could not be saved.'); load(); });
        }));
        options.append(more, menu); side.append(time, options);
        card.append(photo(item), copy, side);
        return card;
    }

    function matches(entry, name) { return name === 'all' || (name === 'unread' ? entry.unread : entry.item.group === name); }
    function render() {
        var waiting = items.filter(function (item) { return tasks[item.needs]; });
        var news = stacked(items.filter(function (item) { return !tasks[item.needs]; }));
        $('waiting').hidden = waiting.length === 0;
        $('waiting-count').textContent = waiting.length;
        $('waiting-list').replaceChildren.apply($('waiting-list'), waiting.map(task));

        if (filter !== 'all' && filter !== 'unread' && !news.some(function (entry) { return matches(entry, filter); })) filter = 'all';
        document.querySelectorAll('[data-filter]').forEach(function (button) {
            var name = button.dataset.filter, count = news.filter(function (entry) { return matches(entry, name); }).length;
            button.querySelector('b').textContent = count;
            button.hidden = !count && name !== 'all' && name !== 'unread';
            button.setAttribute('aria-pressed', String(name === filter));
        });
        $('mark-all').disabled = !items.some(function (item) { return !item.read; });
        document.querySelector('.notes-bar').hidden = !news.length;

        var shown = news.filter(function (entry) { return matches(entry, filter); }), day = null, nodes = [];
        if ($('notification-sort').value === 'oldest') shown.reverse();
        shown.forEach(function (entry) {
            var name = dayName(stamp(entry.item));
            if (name !== day) { day = name; var head = el('div', 'note-day'); head.append(el('h2', '', name)); nodes.push(head); }
            nodes.push(note(entry));
        });
        $('notification-list').replaceChildren.apply($('notification-list'), nodes);
        $('empty-state').hidden = shown.length > 0 || (waiting.length > 0 && !news.length);
    }

    var requestedPickup = new URLSearchParams(location.search).get('pickup'), drawn = '';
    function load() {
        return store.load().then(function (rows) {
            items = rows.filter(function (item) { return item.category !== 'messages'; })
                .sort(function (a, b) { return stamp(b) - stamp(a) || Number(b.id) - Number(a.id); });
            // The regular check redraws only when something changed, and never closes an open menu.
            var now = JSON.stringify(items);
            if (now !== drawn && !document.querySelector('.note-menu:not([hidden])')) { drawn = now; render(); }
            if (requestedPickup) {
                var id = requestedPickup; requestedPickup = null;
                if (window.NostalgiaPickup.eligible(items.find(function (item) { return item.id === id; }))) window.NostalgiaPickup.open(id);
            }
        }).catch(function (error) { items = []; drawn = ''; render(); say(error.message || 'Notifications could not be loaded.'); });
    }
    document.querySelectorAll('[data-filter]').forEach(function (button) { button.addEventListener('click', function () { filter = button.dataset.filter; render(); }); });
    $('notification-sort').addEventListener('change', render);
    $('mark-all').addEventListener('click', async function () {
        try { await api.markAllRead(); items.forEach(function (item) { item.read = true; }); render(); window.dispatchEvent(new Event('nostalgia-notifications-changed')); say('All notifications marked as read.'); }
        catch (error) { say(error.message || 'Could not update notifications.'); }
    });
    document.addEventListener('click', function (event) { if (!event.target.closest('.note-options')) closeMenus(); });
    document.addEventListener('keydown', function (event) {
        var open = document.querySelector('.note-menu:not([hidden])');
        if (event.key === 'Escape' && open) { closeMenus(); open.parentElement.querySelector('.note-more').focus(); }
    });
    window.addEventListener('nostalgia-pickup-updated', load);
    window.addEventListener('nostalgia-auth-changed', load); load();
    window.setInterval(function () { if (!document.hidden) load(); }, 45000);
});
