/* The category prints wait in a pile, slide to their places when the section is reached, and each one is pinned. */
(function () {
    'use strict';
    var board = document.querySelector('.memories-board');
    if (!board || !('IntersectionObserver' in window) || matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    var row = matchMedia('(max-width: 900px)').matches;
    var middle = board.getBoundingClientRect(), moves = [];
    Array.from(board.children).forEach(function (print, i) {
        var card = print.querySelector('.memory-print'), box = print.getBoundingClientRect();
        var tilt = parseFloat(getComputedStyle(card).rotate) || 0;
        var from = row ? { translate: '0 46px', opacity: 0 } : {
            translate: (middle.left + middle.width / 2 - box.left - box.width / 2) + 'px ' + (middle.top + middle.height / 2 - box.top - box.height / 2) + 'px',
            rotate: (i % 2 ? 1 : -1) * (4 + i * 2) + 'deg', opacity: 1
        };
        var wait = 150 + i * 130;
        moves.push(print.animate([from, { translate: '0 0', rotate: '0deg', opacity: 1 }],
            { duration: 950, delay: wait, easing: 'cubic-bezier(.2, .8, .2, 1)', fill: 'backwards' }));
        // The pin drops in, and the print swings a little around it.
        ['::before', '::after'].forEach(function (part) {
            moves.push(card.animate([{ translate: '0 -34px', scale: 1.7, opacity: 0 }, { translate: '0 0', scale: 1, opacity: 1 }],
                { duration: 260, delay: wait + 850, easing: 'cubic-bezier(.5, 0, .9, .5)', fill: 'backwards', pseudoElement: part }));
        });
        moves.push(card.animate([{ rotate: tilt + 'deg' }, { rotate: tilt + 5 + 'deg' }, { rotate: tilt - 3 + 'deg' }, { rotate: tilt + 1.2 + 'deg' }, { rotate: tilt + 'deg' }],
            { duration: 900, delay: wait + 1090, easing: 'ease-in-out' }));
    });
    moves.forEach(function (move) { move.pause(); });

    new IntersectionObserver(function (entries, watcher) {
        if (!entries.some(function (entry) { return entry.isIntersecting; })) return;
        watcher.disconnect();
        moves.forEach(function (move) { move.play(); });
    }, { threshold: row ? .2 : .35 }).observe(board);
})();
