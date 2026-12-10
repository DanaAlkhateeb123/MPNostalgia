document.addEventListener('DOMContentLoaded', function () {
    var list = document.getElementById('favorites-list');
    var count = document.getElementById('favorites-count');
    var empty = document.getElementById('favorites-empty');
    var loadError = document.getElementById('favorites-error');
    var guestNotice = document.getElementById('guest-favorites-notice');
    var signInButton = document.getElementById('favorites-signin');
    var favorites = [];

    function getId(item) { return String(item.listingId || item.id || item.listing && item.listing.id || ''); }
    function details(item) { return item.listing || item; }
    function cardFor(favorite) {
        var item = details(favorite), id = getId(favorite);
        var card = document.createElement('article');
        card.className = 'favorite-item'; card.dataset.item = id;
        var imageWrap = document.createElement('div'); imageWrap.className = 'favorite-image-wrap';
        var image = document.createElement('img'); image.className = 'favorite-image'; image.loading = 'lazy'; image.alt = item.title || 'Saved item'; image.src = item.imageUrl || item.image || '';
        var remove = document.createElement('button'); remove.className = 'remove-button'; remove.type = 'button'; remove.title = 'Remove from favorites'; remove.setAttribute('aria-label', 'Remove ' + (item.title || 'item') + ' from favorites');
        remove.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.8 8.8c0 5.2-8.8 10.2-8.8 10.2S3.2 14 3.2 8.8A4.7 4.7 0 0 1 12 6.4a4.7 4.7 0 0 1 8.8 2.4Z"/></svg>';
        imageWrap.append(image, remove);
        var info = document.createElement('div'); info.className = 'favorite-info';
        var title = document.createElement('a'); title.className = 'favorite-title'; title.href = '../item-details/item-details.html?item=' + encodeURIComponent(id); title.textContent = item.title || 'Marketplace item';
        var seller = document.createElement('p'); seller.className = 'favorite-seller'; seller.textContent = (item.sellerName || item.seller || 'Nostalgia seller') + ' · ' + (item.location || item.itemLocation || 'Jordan');
        var meta = document.createElement('div'); meta.className = 'favorite-meta';
        var price = document.createElement('span'); price.className = 'favorite-price'; price.textContent = item.price == null ? '' : String(item.price) + ' ' + (item.currencyCode || '');
        var condition = document.createElement('span'); condition.className = 'favorite-condition'; condition.textContent = item.itemCondition || item.condition || item.listingType || '';
        meta.append(price, condition); info.append(title, seller, meta); card.append(imageWrap, info);
        return card;
    }
    function render() {
        list.replaceChildren();
        favorites.forEach(function (item) { list.appendChild(cardFor(item)); });
        var total = favorites.length;
        count.textContent = total + (total === 1 ? ' saved piece' : ' saved pieces');
        list.setAttribute('aria-busy', 'false');
        empty.hidden = total > 0;
        loadError.hidden = true;
        count.hidden = total === 0;
        list.hidden = total === 0;
    }
    list.addEventListener('click', async function (event) {
        var button = event.target.closest('.remove-button');
        if (!button) return;
        var card = button.closest('.favorite-item');
        button.disabled = true;
        try {
            await window.NostalgiaAPI.favorites.remove(card.dataset.item);
            favorites = favorites.filter(function (item) { return getId(item) !== card.dataset.item; });
            render();
        } catch (error) {
            if (!error || error.status !== 401) window.NostalgiaDialogs.alert(error.message || 'This item could not be removed from your favorites.', { title: 'Favorite not removed', tone: 'error' });
            button.disabled = false;
        }
    });
    Promise.resolve(window.NostalgiaAuth && window.NostalgiaAuth.ready).then(function (user) {
        guestNotice.hidden = Boolean(user);
        signInButton.hidden = Boolean(user);
        var returnUrl = encodeURIComponent(window.location.pathname + window.location.search + window.location.hash);
        document.getElementById('guest-sign-in').href = '../login/login.html?returnUrl=' + returnUrl;
        document.getElementById('guest-register').href = '../login/login.html?mode=register&returnUrl=' + returnUrl;
        if (!user) document.getElementById('favorites-empty-copy').textContent = 'Tap the heart on any piece to save it here. Guest favorites stay on this device for 7 days, so start exploring and collect the finds you love.';
        return window.NostalgiaAPI.favorites.list().then(function (items) {
            var rows = Array.isArray(items) ? items : items && items.items || [];
            return Promise.all(rows.map(function (row) {
                if ((row.title || row.Title) && (row.imageUrl || row.image)) return row;
                return window.NostalgiaAPI.listings.get(getId(row)).then(function (listing) {
                    return Object.assign({}, listing, { listingId: getId(row), expiresAt: row.expiresAt, isGuestFavorite: row.isGuestFavorite });
                }).catch(function () { return null; });
            })).then(function (resolved) {
                favorites = resolved.filter(Boolean);
                render();
            });
        }).catch(function (error) {
            list.setAttribute('aria-busy', 'false');
            if (error && error.status === 401) return;
            empty.hidden = true;
            loadError.hidden = false;
        });
    });
});
