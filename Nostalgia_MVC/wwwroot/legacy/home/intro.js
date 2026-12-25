/* Runs right after the opening screen's markup. The screen stays hidden without this script, so it can never block the page. */
(function () {
    'use strict';
    var screen = document.getElementById('intro'), key = 'nostalgia-intro-seen', seen = true;
    try { seen = sessionStorage.getItem(key) === '1'; sessionStorage.setItem(key, '1'); } catch (_) { /* no storage: skip it rather than repeat it */ }
    if (seen || location.hash || matchMedia('(prefers-reduced-motion: reduce)').matches) { screen.remove(); return; }

    screen.classList.add('is-on');
    var leaving = false;
    function leave() {
        if (leaving) return;
        leaving = true;
        ['pointerdown', 'keydown', 'wheel', 'touchmove'].forEach(function (name) { window.removeEventListener(name, leave); });
        screen.classList.add('is-closing');
        setTimeout(function () {
            screen.classList.add('is-open');
            screen.getBoundingClientRect();
            screen.classList.add('is-parted');
            window.dispatchEvent(new Event('nostalgia:intro-done'));
        }, 960);
        setTimeout(function () { screen.remove(); }, 2000);
    }
    // Any touch, scroll or key skips the wait.
    ['pointerdown', 'keydown', 'wheel', 'touchmove'].forEach(function (name) { window.addEventListener(name, leave, { passive: true }); });
    setTimeout(leave, 2100);
})();
