/* Search by meaning and by photo on the categories page. Matching titles show at once; the AI adds the rest a moment later. */
window.NostalgiaSmartSearch = (function () {
    var photoKey = 'nostalgia-photo-search';
    var box, turn = 0;

    function el(tag, className, text) { var node = document.createElement(tag); if (className) node.className = className; if (text) node.textContent = text; return node; }
    function show(parts, loading) {
        if (!box) {
            box = el('div', 'smart-note');
            box.setAttribute('role', 'status');
            document.getElementById('product-grid').before(box);
        }
        box.hidden = false;
        box.classList.toggle('is-loading', !!loading);
        box.replaceChildren.apply(box, parts);
    }
    function clear() { turn++; if (box) box.hidden = true; }
    function chips(result) {
        var money = function (n) { return Number(n) + ' JD'; }, list = [];
        if (result.minPrice != null) list.push('From ' + money(result.minPrice));
        if (result.maxPrice != null) list.push('Up to ' + money(result.maxPrice));
        if (result.condition) list.push({ excellent: 'Excellent condition', 'very-good': 'Very good condition or better', good: 'Good condition or better' }[result.condition]);
        if (result.cheapestFirst) list.push('Cheapest first');
        return list.map(function (text) { return el('span', 'smart-chip', text); });
    }

    // onResult(ids) gets the matching listing ids, best first, or null when the AI is not available.
    async function text(query, onResult) {
        var mine = ++turn;
        show([el('p', '', 'Looking for pieces that fit your search…')], true);
        try {
            var result = await window.NostalgiaAPI.request('/discovery/search?q=' + encodeURIComponent(query));
            if (mine !== turn) return;
            onResult(result.ids);
            var found = chips(result);
            if (found.length) show([el('p', '', 'We looked for:')].concat(found)); else box.hidden = true;
        } catch (error) {
            if (mine !== turn) return;
            onResult(null);
            show([el('p', '', 'Smart search is not available right now. Showing matching titles only.')]);
        }
    }

    async function photo(onResult) {
        var mine = ++turn, saved;
        try { saved = JSON.parse(sessionStorage.getItem(photoKey) || 'null'); } catch (_) { saved = null; }
        if (!saved || !/^data:image\/jpeg;base64,/.test(saved.image || '')) { onResult([], 'Choose a photo with the camera button in the search box.'); return; }
        var image = el('img', 'smart-photo'); image.src = saved.image; image.alt = 'Your photo';
        try {
            if (!saved.result) {
                show([image, el('p', '', 'Looking at your photo. This takes a few seconds…')], true);
                var body = new FormData();
                body.append('photo', await (await fetch(saved.image)).blob(), 'photo.jpg');
                saved.result = await window.NostalgiaAPI.request('/discovery/photo', { method: 'POST', body: body });
                try { sessionStorage.setItem(photoKey, JSON.stringify(saved)); } catch (_) {}
            }
            if (mine !== turn) return;
            var name = el('strong'); name.dataset.noTranslate = ''; name.dir = 'auto';
            var arabic = document.documentElement.lang === 'ar';
            name.textContent = arabic && saved.result.seenArabic || saved.result.seen;
            var line = el('p'); line.append(el('span', '', 'In your photo we see:'), ' ', name);
            show([image, line]);
            onResult(saved.result.ids, 'We have nothing like this right now. Try another photo or search in your own words.');
        } catch (error) {
            if (mine !== turn) return;
            show([image, el('p', '', error.message || 'Photo search is not available right now.')]);
            onResult([], 'No items to show for this photo.');
        }
    }
    return { text: text, photo: photo, clear: clear, photoKey: photoKey };
})();
