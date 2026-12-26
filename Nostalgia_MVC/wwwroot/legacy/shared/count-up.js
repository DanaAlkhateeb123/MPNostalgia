/*
 * The big numbers on cards count up from zero each time a page is opened.
 * It reads the finished text ("304.8 JD", "46.2%", "1 h 20 min"), so pages keep writing their numbers as usual.
 * When a page draws the same number again (after a filter or an approval) nothing moves; a changed number moves from the old one.
 */
(function () {
    'use strict';
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) return;

    var GROUPS = ['.kpi-value:not([data-k])', '.summary-box strong', '.cd-tile strong', '.nc-donut-center strong', '#chart-total', '.today-list b'];
    var NUMBER = /\d[\d,]*(?:\.\d+)?/g;
    var shown = {};              // the numbers last shown in each place on the page
    var busy = new WeakSet();
    var watched = new WeakMap();

    function numbersIn(text) { return (text.match(NUMBER) || []).map(function (part) { return Number(part.replace(/,/g, '')); }); }
    function draw(node, text, from, to, part) {
        var i = 0;
        node.textContent = text.replace(NUMBER, function (written) {
            var decimals = (written.split('.')[1] || '').length, start = from[i] || 0, end = to[i++];
            return (start + (end - start) * part).toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
        });
    }
    var watcher = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
            if (!entry.isIntersecting) return;
            var node = entry.target, job = watched.get(node), began = performance.now();
            watcher.unobserve(node);
            requestAnimationFrame(function step(now) {
                var part = Math.min(1, Math.max(0, now - began) / 1500);
                if (part === 1) { node.textContent = job.text; busy.delete(node); return; }
                draw(node, job.text, job.from, job.to, 1 - Math.pow(1 - part, 3));
                requestAnimationFrame(step);
            });
        });
    });
    function look() {
        GROUPS.forEach(function (group) {
            document.querySelectorAll(group).forEach(function (node, index) {
                if (busy.has(node) || node.children.length) return;
                var place = group + index, text = node.textContent, to = numbersIn(text), before = shown[place];
                // "—" and a zero that only waits for the data.
                if (!to.some(function (n) { return n > 0; })) return;
                // The middle of a ring shows shares while the mouse is over it.
                if (before && group.indexOf('donut') > 0) return;
                if (before && before.join() === to.join()) return;
                shown[place] = to;
                var from = before && before.length === to.length ? before : to.map(function () { return 0; });
                busy.add(node); watched.set(node, { text: text, from: from, to: to });
                draw(node, text, from, to, 0);
                watcher.observe(node);
            });
        });
    }
    new MutationObserver(look).observe(document.documentElement, { childList: true, subtree: true, characterData: true });
    look();
})();
