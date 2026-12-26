/*
 * Pages for long lists. A list asks for it with data-paged="name": the page shows a few records at a time,
 * and the visitor chooses how many. Searching and filtering stay in the page's own code: a record it hides
 * with "hidden" is not counted, and the pages follow what is left.
 *   data-paged-cards       the list is a grid of cards, so the choices are multiples of 12
 *   data-paged-heads="…"   titles between the records; each stays with its records and is not counted
 * Lists that get one page at a time from the server (the audit log) use NostalgiaPager.bar directly.
 */
(function () {
    'use strict';
    if (window.NostalgiaPager) return;
    var ROWS = [10, 20, 50, 100], CARDS = [12, 24, 48, 96], lists = [];

    function arabic() { return document.documentElement.lang === 'ar'; }
    function savedSize(name, sizes) {
        var value = 0;
        try { value = Number(localStorage.getItem('nostalgia-per-page-' + name)); } catch (_) { /* The usual number is used. */ }
        return sizes.indexOf(value) >= 0 ? value : sizes[0];
    }
    // The page stays in the browser's history, so coming back from an item opens the same page of the list.
    function savedPage(name) { return Number(((history.state || {}).pages || {})[name]) || 1; }
    function keepPage(name, page) {
        var state = Object.assign({}, history.state);
        state.pages = Object.assign({}, state.pages); state.pages[name] = page;
        try { history.replaceState(state, ''); } catch (_) { /* Only the way back is lost. */ }
    }

    /** The row under a list. draw(total, page) returns the page that is really shown. */
    function bar(name, sizes, change) {
        var node = document.createElement('nav'), size = savedSize(name, sizes), total = 0, page = 1, drawn = '';
        node.className = 'pager'; node.hidden = true;
        node.setAttribute('data-no-translate', '');
        function pages() { return Math.max(1, Math.ceil(total / size)); }
        function button(target, text, label, current) {
            return '<button type="button" data-to="' + target + '"' + (label ? ' aria-label="' + label + '"' : '') + (current ? ' aria-current="page"' : '') +
                (target < 1 || target > pages() ? ' disabled' : '') + '>' + text + '</button>';
        }
        function draw(newTotal, wanted) {
            total = newTotal; page = Math.max(1, Math.min(pages(), wanted));
            var ar = arabic(), last = pages(), first = (page - 1) * size + 1, look = [total, page, size, ar].join();
            node.hidden = total <= sizes[0];
            if (look === drawn) return page;
            drawn = look;
            var arrow = function (way) { return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + (way < 0 ? 'm15 6-6 6 6 6' : 'm9 6 6 6-6 6') + '"/></svg>'; }, numbers = '', gap = false;
            for (var n = 1; n <= last; n++) {
                if (last > 7 && n > 1 && n < last && Math.abs(n - page) > 1 && !(page < 4 && n < 5) && !(page > last - 3 && n > last - 4)) {
                    if (!gap) numbers += '<span aria-hidden="true">…</span>';
                    gap = true; continue;
                }
                gap = false;
                numbers += button(n, n, (ar ? 'صفحة ' : 'Page ') + n, n === page);
            }
            var end = Math.min(total, first + size - 1);
            node.setAttribute('aria-label', ar ? 'صفحات القائمة' : 'List pages');
            node.innerHTML = '<div class="pager-info"><label>' + (ar ? 'في الصفحة' : 'Per page') + ' <select>' + sizes.map(function (s) { return '<option' + (s === size ? ' selected' : '') + '>' + s + '</option>'; }).join('') + '</select></label><p>' + (ar ? 'عرض ' + first + ' إلى ' + end + ' من ' + total : 'Showing ' + first + ' to ' + end + ' of ' + total) + '</p></div>' +
                '<div class="pager-pages"' + (last < 2 ? ' hidden' : '') + '>' + button(page - 1, arrow(-1), ar ? 'السابق' : 'Previous') + numbers + button(page + 1, arrow(1), ar ? 'التالي' : 'Next') + '</div>';
            return page;
        }
        node.addEventListener('click', function (event) {
            var target = event.target.closest('[data-to]');
            if (!target || target.disabled || target.hasAttribute('aria-current')) return;
            var to = Number(target.dataset.to);
            keepPage(name, to); change(to, true);
            // The buttons are drawn again, so the keyboard stays on the page that was chosen.
            var chosen = node.querySelector('[aria-current]');
            if (chosen) chosen.focus({ preventScroll: true });
        });
        node.addEventListener('change', function (event) {
            // The first record on the screen stays on the screen.
            var top = (page - 1) * size;
            size = Number(event.target.value);
            try { localStorage.setItem('nostalgia-per-page-' + name, size); } catch (_) { /* Kept for this visit only. */ }
            var to = Math.floor(top / size) + 1;
            keepPage(name, to); change(to, false);
            node.querySelector('select').focus({ preventScroll: true });
        });
        return { node: node, draw: draw, get size() { return size; } };
    }

    function toTop(node) {
        var header = document.getElementById('site-header'), room = (header ? Math.min(header.offsetHeight, 180) : 0) + 24;
        var top = node.getBoundingClientRect().top;
        if (top < room) window.scrollBy({ top: top - room, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    }

    function attach(list) {
        var name = list.dataset.paged, heads = list.dataset.pagedHeads, wanted = savedPage(name);
        var frame = list.tagName === 'TBODY' ? list.closest('.table-wrap') || list.closest('table') : list;
        var row = bar(name, list.hasAttribute('data-paged-cards') ? CARDS : ROWS, function (page, moved) { wanted = page; list.classList.add('is-paging'); show(); if (moved) toTop(frame); });
        function show() {
            if (!row.node.isConnected || row.node.previousElementSibling !== frame) frame.after(row.node);
            var records = [], title = null, titles = [];
            Array.prototype.forEach.call(list.children, function (child) {
                if (heads && child.matches(heads)) { title = child; titles.push(child); return; }
                if (!child.hidden) records.push([child, title]);
            });
            var page = row.draw(records.length, wanted), from = (page - 1) * row.size, kept = [];
            records.forEach(function (record, i) {
                var here = i >= from && i < from + row.size;
                record[0].classList.toggle('is-off-page', !here);
                if (here) kept.push(record[1]);
            });
            titles.forEach(function (t) { t.classList.toggle('is-off-page', kept.indexOf(t) < 0); });
        }
        new MutationObserver(function (changes) {
            if (changes.some(function (c) { return c.type === 'childList' ? c.target === list : c.target.parentNode === list; })) show();
        }).observe(list, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'] });
        // The row leaves with a list that the page removes or replaces.
        lists.push({ list: list, row: row, show: show, first: function () { if (wanted !== 1) { wanted = 1; keepPage(name, 1); show(); } } });
        show();
    }
    function look() {
        lists = lists.filter(function (item) { if (item.list.isConnected) return true; item.row.node.remove(); return false; });
        document.querySelectorAll('[data-paged]').forEach(function (list) { if (!lists.some(function (item) { return item.list === list; })) attach(list); });
    }

    // A new search or filter starts from the first page; a choice inside the list or under it does not.
    function filtered(event) {
        if (!(event.target instanceof Element) || event.target.closest('.pager, dialog')) return;
        if (event.type === 'click' && !event.target.closest('[role="tab"], .chip, .notes-tab')) return;
        lists.forEach(function (item) { if (!item.list.contains(event.target)) item.first(); });
    }
    ['input', 'change', 'click'].forEach(function (type) { document.addEventListener(type, filtered); });
    window.addEventListener('nostalgia-language-changed', function () { lists.forEach(function (item) { item.show(); }); });

    window.NostalgiaPager = { bar: bar, rows: ROWS, toTop: toTop, savedPage: savedPage };
    function start() { look(); new MutationObserver(look).observe(document.body, { childList: true, subtree: true }); }
    if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
})();
