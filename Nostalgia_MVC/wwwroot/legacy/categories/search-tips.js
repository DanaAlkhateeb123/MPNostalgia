/* Two small notes for a first visit: the search box understands sentences, and its camera searches by photo. Shown once per browser. */
document.addEventListener('DOMContentLoaded', function () {
    var key = 'nostalgia-search-tips-seen', params = new URLSearchParams(window.location.search);
    try { if (localStorage.getItem(key)) return; } catch (_) { return; }
    // Someone looking at results is already searching; the notes would only cover them.
    if (params.get('search') || params.has('photo')) return;

    var steps = [
        { target: '.nav-search', title: 'Search in your own words', text: 'Describe what you want and your budget, like this:', example: 'Camera under 80 JD' },
        { target: '.nav-photo', title: 'Or search with a photo', text: 'Saw something you like? Press the camera, choose a photo, and we will show you similar items.' }
    ];
    var step = 0, tip, marked;
    function el(tag, className, text) { var node = document.createElement(tag); if (className) node.className = className; if (text) node.textContent = text; return node; }

    function place() {
        if (!marked) return;
        var box = marked.getBoundingClientRect(), width = tip.offsetWidth, middle = box.left + box.width / 2;
        var left = Math.max(12, Math.min(document.documentElement.clientWidth - width - 12, middle - width / 2));
        tip.style.left = left + 'px';
        tip.style.top = box.bottom + 14 + 'px';
        tip.style.setProperty('--arrow', Math.max(20, Math.min(width - 20, middle - left)) + 'px');
    }
    function finish() {
        try { localStorage.setItem(key, '1'); } catch (_) {}
        marked.classList.remove('search-tip-target');
        tip.remove();
        window.removeEventListener('resize', place);
        window.removeEventListener('scroll', place);
        document.removeEventListener('keydown', onKey);
    }
    function onKey(event) { if (event.key === 'Escape') finish(); }
    function show() {
        var now = steps[step];
        if (marked) marked.classList.remove('search-tip-target');
        document.dispatchEvent(new Event('nostalgia:open-search')); // the notes point inside the opened search
        marked = document.querySelector(now.target);
        marked.classList.add('search-tip-target');
        var copy = tip.querySelector('.search-tip-copy');
        copy.replaceChildren(el('strong', '', now.title), el('p', '', now.text));
        if (now.example) copy.append(el('span', 'search-tip-example', now.example));
        tip.querySelectorAll('.search-tip-dots i').forEach(function (dot, i) { dot.classList.toggle('is-on', i === step); });
        place();
    }
    function start() {
        tip = el('div', 'search-tip');
        tip.setAttribute('role', 'region');
        tip.setAttribute('aria-label', 'Search tips');
        var copy = el('div', 'search-tip-copy'), row = el('div', 'search-tip-row'), dots = el('span', 'search-tip-dots'), ok = el('button', 'search-tip-ok', 'OK');
        copy.setAttribute('aria-live', 'polite');
        dots.setAttribute('aria-hidden', 'true');
        steps.forEach(function () { dots.append(el('i')); });
        ok.type = 'button';
        ok.addEventListener('click', function () { step++; if (step < steps.length) show(); else finish(); });
        row.append(dots, ok);
        tip.append(copy, row);
        document.body.append(tip);
        window.addEventListener('resize', place);
        window.addEventListener('scroll', place, { passive: true });
        document.addEventListener('keydown', onKey);
        // Using the camera already means the notes did their job.
        document.querySelector('.nav-photo').addEventListener('click', function () { if (tip.isConnected) finish(); });
        show();
        // Arabic text and fonts can change the size a moment later.
        if (window.ResizeObserver) new ResizeObserver(place).observe(tip);
    }
    // The navigation bar is added to the page after it loads.
    var tries = 0, wait = window.setInterval(function () {
        if (document.querySelector('.nav-photo')) { window.clearInterval(wait); window.setTimeout(start, 700); }
        else if (++tries > 40) window.clearInterval(wait);
    }, 150);
});
