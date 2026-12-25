/* Recently viewed: a member sees the history saved with their account; a visitor sees only what this tab remembers. */
(function () {
    var key = 'nostalgia-recent-listings';
    function read() {
        try { var ids = JSON.parse(sessionStorage.getItem(key) || '[]'); return Array.isArray(ids) ? ids.filter(Number.isInteger).slice(0, 8) : []; }
        catch (_) { return []; }
    }
    function write(ids) { try { sessionStorage.setItem(key, JSON.stringify(ids)); } catch (_) {} }
    async function init() {
        var target = document.getElementById('product-side-recent');
        var id = Number(new URLSearchParams(location.search).get('item'));
        if (!target || !Number.isInteger(id) || id <= 0) return;
        var member = null;
        try { member = window.NostalgiaAuth && await window.NostalgiaAuth.ready; } catch (_) {}
        var previous = [];
        if (member) {
            // Nothing from a visitor or another account may show here, or stay behind after signing out.
            try { sessionStorage.removeItem(key); } catch (_) {}
        } else {
            previous = read().filter(function (n) { return n !== id; });
            write([id].concat(previous).slice(0, 8));
            if (!previous.length) return;
        }
        try {
            var response = await fetch('/api/listings/recently-viewed?ids=' + encodeURIComponent(previous.join(',')) + '&current=' + id, { credentials: 'same-origin', cache: 'no-store' });
            if (!response.ok) return;
            var items = await response.json();
            if (!Array.isArray(items) || !items.length) return;
            target.replaceChildren();
            items.forEach(function (item) {
                var link = document.createElement('a'); link.className = 'recent-product';
                link.href = '../item-details/item-details.html?item=' + encodeURIComponent(item.id);
                var thumb = document.createElement('span'); thumb.className = 'recent-product-image';
                if (item.imageUrl) {
                    var image = document.createElement('img'); image.alt = ''; image.loading = 'lazy'; image.src = item.imageUrl;
                    image.addEventListener('error', function () { image.remove(); }); thumb.appendChild(image);
                }
                var title = document.createElement('span'); title.textContent = item.title; title.dir = 'auto'; title.dataset.noTranslate = '';
                link.append(thumb, title); target.appendChild(link);
            });
        } catch (_) { /* Keep the empty state when history cannot be loaded. */ }
    }
    document.addEventListener('DOMContentLoaded', init);
})();