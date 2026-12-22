(function () {
    var storageKey = 'nostalgia-recent-listings';
    function read() {
        try { var ids = JSON.parse(sessionStorage.getItem(storageKey) || '[]'); return Array.isArray(ids) ? ids.filter(Number.isInteger).slice(0, 8) : []; }
        catch (_) { return []; }
    }
    function remember(id, ids) {
        try { sessionStorage.setItem(storageKey, JSON.stringify([id].concat(ids.filter(function (n) { return n !== id; })).slice(0, 8))); } catch (_) {}
    }
    function render(group, items) {
        if (!group || !Array.isArray(items) || !items.length) return false;
        var grid = group.querySelector('.discovery-grid');
        grid.replaceChildren();
        items.forEach(function (item) {
            var link = document.createElement('a');
            link.className = 'discovery-card';
            link.href = '../item-details/item-details.html?item=' + encodeURIComponent(item.id);
            var imageBox = document.createElement('span'); imageBox.className = 'discovery-image';
            if (item.imageUrl) {
                var image = document.createElement('img');
                image.alt = ''; image.loading = 'lazy'; image.src = item.imageUrl;
                image.addEventListener('error', function () { image.remove(); });
                imageBox.appendChild(image);
            }
            var copy = document.createElement('span'); copy.className = 'discovery-copy';
            var title = document.createElement('strong'); title.textContent = item.title || 'Marketplace item';
            var price = document.createElement('span'); price.className = 'discovery-price';
            price.textContent = item.price == null ? 'Price unavailable' : Number(item.price).toFixed(2) + ' ' + (item.currencyCode === 'JOD' ? 'JD' : item.currencyCode || 'JD');
            copy.append(title, price);
            if (item.condition) { var condition = document.createElement('small'); condition.textContent = item.condition; copy.appendChild(condition); }
            link.append(imageBox, copy); grid.appendChild(link);
        });
        group.hidden = false;
        return true;
    }
    async function load(id, categoryKey) {
        id = Number(id);
        if (!Number.isInteger(id) || id <= 0) return;
        var previous = read().filter(function (n) { return n !== id; });
        remember(id, previous);
        var root = document.querySelector('.item-discovery');
        if (!root) return;
        try {
            var result = await window.NostalgiaAPI.listings.recommendations(id, previous);
            var similar = document.getElementById('similar-items');
            if (categoryKey) similar.querySelector('a').href = '../categories/categories.html?category=' + encodeURIComponent(categoryKey);
            var suggestions = result.similar || [];
            if (!suggestions.length) {
                var listings = await window.NostalgiaAPI.listings.list({ limit: 12 });
                suggestions = (Array.isArray(listings) ? listings : []).filter(function (item) {
                    return Number(item.id || item.listingId) !== id;
                }).slice(0, 4).map(function (item) {
                    return { id: item.id || item.listingId, title: item.title, price: item.price,
                        currencyCode: item.currencyCode, condition: item.itemCondition || item.condition, imageUrl: item.imageUrl || item.image };
                });
                similar.querySelector('h2').textContent = 'More to explore';
                similar.querySelector('.discovery-category-link').hidden = true;
            }
            var shown = render(similar, suggestions);
            shown = render(document.getElementById('recently-viewed'), result.recentlyViewed) || shown;
            root.hidden = !shown;
        } catch (_) { root.hidden = true; }
    }
    window.NostalgiaDiscovery = { load: load };
})();