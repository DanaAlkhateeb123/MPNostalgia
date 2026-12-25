document.addEventListener('DOMContentLoaded', async function () {
    var hero = document.querySelector('.antiques-hero');
    if (hero) {
        var clockLayer = document.createElement('div');
        clockLayer.className = 'hero-clock-layer';
        clockLayer.setAttribute('aria-hidden', 'true');
        var numerals = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
        var dial = '';
        for (var tick = 0; tick < 60; tick += 1) {
            dial += '<path d="M0 -238 v' + (tick % 5 === 0 ? '16' : '7') + '" transform="rotate(' + tick * 6 + ')"/>';
        }
        var numbers = numerals.map(function (label, index) {
            var angle = index * Math.PI / 6;
            return '<text x="' + Math.sin(angle) * 194 + '" y="' + (-Math.cos(angle) * 194 + 13) + '">' + label + '</text>';
        }).join('');
        clockLayer.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1900 1900">' +
            '<defs><radialGradient id="hero-dial-paper"><stop stop-color="#f8f2df"/><stop offset=".8" stop-color="#e9dfc8"/><stop offset="1" stop-color="#bcae91"/></radialGradient></defs>' +
            '<g transform="translate(960 780) scale(.96 1.04)">' +
            '<circle r="244" fill="url(#hero-dial-paper)" stroke="#9c8968" stroke-width="3"/>' +
            '<g fill="none" stroke="#6b5c49" stroke-width="2">' + dial + '<circle r="219" stroke-width="1"/><circle r="158" stroke-width="1" opacity=".4"/></g>' +
            '<g fill="#29283b" font-family="Georgia,serif" font-size="42" text-anchor="middle">' + numbers + '</g>' +
            '<g fill="#4a3620" stroke="#b49a61" stroke-width="2"><g data-clock-hour><path d="M-7 25 L-10 -70 L0 -139 L10 -70 L7 25Z"/><circle cy="-83" r="11" fill="#e9dfc8"/></g>' +
            '<g data-clock-minute><path d="M-5 32 L-7 -130 L0 -195 L7 -130 L5 32Z"/><circle cy="-138" r="8" fill="#e9dfc8"/></g></g>' +
            '<g data-clock-second stroke="#864333" stroke-width="3"><path d="M0 42V-214"/><circle cy="31" r="8" fill="none"/></g>' +
            '<circle r="12" fill="#a08249" stroke="#46341e" stroke-width="3"/></g></svg>';
        hero.insertBefore(clockLayer, hero.firstChild);
        var hourHand = clockLayer.querySelector('[data-clock-hour]');
        var minuteHand = clockLayer.querySelector('[data-clock-minute]');
        var secondHand = clockLayer.querySelector('[data-clock-second]');
        function positionClock() {
            var size = Math.max(hero.clientWidth, hero.clientHeight);
            var horizontalPosition = parseFloat(window.getComputedStyle(hero).backgroundPositionX) / 100;
            clockLayer.style.width = clockLayer.style.height = size + 'px';
            clockLayer.style.left = (hero.clientWidth - size) * horizontalPosition + 'px';
            clockLayer.style.top = (hero.clientHeight - size) * .5 + 'px';
        }
        var clockStartTime = Date.now();
        var clockAnimationStart = performance.now();
        function updateClock() {
            var now = new Date(clockStartTime + (performance.now() - clockAnimationStart) * 6);
            var seconds = now.getSeconds() + now.getMilliseconds() / 1000;
            var minutes = now.getMinutes() + seconds / 60;
            hourHand.setAttribute('transform', 'rotate(' + ((now.getHours() % 12 + minutes / 60) * 30) + ')');
            minuteHand.setAttribute('transform', 'rotate(' + minutes * 6 + ')');
            secondHand.setAttribute('transform', 'rotate(' + seconds * 6 + ')');
        }
        positionClock();
        updateClock();
        new ResizeObserver(positionClock).observe(hero);
        window.setInterval(function () { if (!document.hidden) updateClock(); }, 40);
        document.addEventListener('visibilitychange', updateClock);
    }
    var listingRail = document.getElementById('antique-listings');
    var listingCards = [];
    var typeFilter = document.getElementById('listing-type-filter');
    var priceSort = document.getElementById('listing-price-sort');
    var noResults = document.getElementById('no-antique-results');

    function updateListings() {
        var selectedType = typeFilter ? typeFilter.value : 'all';
        var selectedSort = priceSort ? priceSort.value : 'default';
        var visibleCards = listingCards.filter(function (card) {
            return selectedType === 'all' || card.dataset.listingType === selectedType;
        });

        if (selectedSort === 'price-asc') {
            visibleCards.sort(function (a, b) { return Number(a.dataset.price) - Number(b.dataset.price); });
        } else if (selectedSort === 'price-desc') {
            visibleCards.sort(function (a, b) { return Number(b.dataset.price) - Number(a.dataset.price); });
        } else {
            visibleCards.sort(function (a, b) { return listingCards.indexOf(a) - listingCards.indexOf(b); });
        }

        listingCards.forEach(function (card) {
            card.hidden = visibleCards.indexOf(card) === -1;
        });
        visibleCards.forEach(function (card) { listingRail.appendChild(card); });
        if (noResults) noResults.hidden = visibleCards.length > 0;
    }

    listingRail.replaceChildren();
    try {
        var response = await window.NostalgiaAPI.listings.list({ status: 'Published', categoryKey: 'antiques', includeAuctions: true });
        var records = Array.isArray(response) ? response : response && response.items || [];
        records.forEach(function (item) {
            if (!item || !item.title || !(item.id || item.listingId)) return;
            var id = String(item.id || item.listingId), price = Number(item.price) || 0;
            var type = /auction/i.test(item.listingType || '') ? 'auction' : 'fixed-price';
            var card = document.createElement('article'); card.className = 'antique-card';
            card.dataset.antiqueCard = ''; card.dataset.item = id; card.dataset.listingType = type; card.dataset.price = String(price);
            card._nostalgiaItem = item;
            var imageWrap = document.createElement('div'); imageWrap.className = 'antique-card-image';
            var image = document.createElement('img'); image.src = item.imageUrl || item.image || ''; image.alt = item.title; image.loading = 'lazy'; imageWrap.appendChild(image);
            var heartButton = document.createElement('button'); heartButton.className = 'antique-heart'; heartButton.type = 'button'; heartButton.setAttribute('aria-label', 'Save ' + item.title); heartButton.setAttribute('aria-pressed', 'false');
            heartButton.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.8 8.8c0 5.2-8.8 10.2-8.8 10.2S3.2 14 3.2 8.8A4.7 4.7 0 0 1 12 6.4a4.7 4.7 0 0 1 8.8 2.4Z"/></svg>'; imageWrap.appendChild(heartButton);
            var info = document.createElement('div'); info.className = 'antique-card-info';
            var heading = document.createElement('h3'); heading.textContent = item.title;
            var listingType = document.createElement('p'); listingType.className = 'antique-listing-type'; listingType.textContent = 'Listing type: ' + (type === 'auction' ? 'Auction' : 'Fixed Price');
            var seller = document.createElement('p'); seller.className = 'antique-seller'; seller.textContent = 'Seller: ' + (item.sellerName || '');
            var rating = document.createElement('p'); rating.className = 'antique-rating'; rating.textContent = item.sellerRating == null ? '' : '★ ' + item.sellerRating;
            var priceRow = document.createElement('div'); priceRow.className = 'antique-price-row'; var priceText = document.createElement('strong'); priceText.textContent = price + ' JD'; priceRow.appendChild(priceText);
            var link = document.createElement('a'); link.className = 'listing-button filled'; link.href = '../item-details/item-details.html?item=' + encodeURIComponent(id); link.textContent = 'View Details →';
            info.append(heading, listingType, seller, rating, priceRow, link); card.append(imageWrap, info); listingRail.appendChild(card);
        });
    } catch (error) {
        if (noResults) { noResults.hidden = false; noResults.textContent = error.message || 'Antique listings could not be loaded.'; }
    }
    listingCards = Array.prototype.slice.call(listingRail.querySelectorAll('[data-antique-card]'));

    if (typeFilter) typeFilter.addEventListener('change', updateListings);
    if (priceSort) priceSort.addEventListener('change', updateListings);
    updateListings();

    document.querySelectorAll('.antique-card').forEach(function (card) {
        card.setAttribute('tabindex', '0');
        card.addEventListener('click', function (event) {
            if (event.target.closest('.antique-heart, a, button')) return;
            window.location.href = '../item-details/item-details.html?item=' + encodeURIComponent(card.dataset.item);
        });
        card.addEventListener('keydown', function (event) {
            if (event.key !== 'Enter' && event.key !== ' ') return;
            event.preventDefault();
            window.location.href = '../item-details/item-details.html?item=' + encodeURIComponent(card.dataset.item);
        });
    });


    var favorites = [];
    document.querySelectorAll('.antique-heart').forEach(function (button) {
        var card = button.closest('[data-antique-card]');
        var itemId = card && card.dataset.item;
        button.setAttribute('aria-pressed', 'false');
        button.addEventListener('click', async function () {
            if (!itemId) return;
            var currentlySaved = button.getAttribute('aria-pressed') === 'true';
            button.disabled = true;
            try {
                if (currentlySaved) await window.NostalgiaAPI.favorites.remove(itemId);
                else await window.NostalgiaAPI.favorites.add(itemId, card._nostalgiaItem);
                button.setAttribute('aria-pressed', String(!currentlySaved));
            } catch (error) { if (!error || error.status !== 401) window.NostalgiaDialogs.alert(error.message || 'This item could not be updated in your favorites.', { title: 'Favorite not updated', tone: 'error' }); }
            finally { button.disabled = false; }
        });
    });
    window.NostalgiaAPI.favorites.list().then(function (rows) {
        favorites = (Array.isArray(rows) ? rows : rows && rows.items || []).map(function (row) { return String(row.listingId || row.id || row.listing && row.listing.id); });
        document.querySelectorAll('.antique-heart').forEach(function (button) {
            var card = button.closest('[data-antique-card]');
            button.setAttribute('aria-pressed', String(Boolean(card && favorites.indexOf(card.dataset.item) !== -1)));
        });
    }).catch(function () {});

    if (window.location.hash === '#all-listings') {
        var listings = document.getElementById('all-listings');
        listings.scrollIntoView({ block: 'start', behavior: 'instant' });
        // The menu and photos arrive a little later and push the page down; hold the place until they settle or the visitor moves.
        var hold = new ResizeObserver(function () { listings.scrollIntoView({ block: 'start', behavior: 'instant' }); });
        var release = function () { hold.disconnect(); };
        hold.observe(document.body);
        ['wheel', 'touchstart', 'pointerdown', 'keydown'].forEach(function (name) { window.addEventListener(name, release, { once: true, passive: true }); });
        // Two frames later, so a tab opened in the background still settles when it is first shown.
        window.setTimeout(function () { requestAnimationFrame(function () { requestAnimationFrame(release); }); }, 3000);
    }

    var auctionBanner = document.querySelector('.auction-banner');
    if (auctionBanner) {
        auctionBanner.hidden = true;
        try {
            var auctionResponse = await window.NostalgiaAPI.auctions.list({ categoryKey: 'antiques', status: 'live' });
            var liveAuctions = Array.isArray(auctionResponse) ? auctionResponse : auctionResponse && auctionResponse.items || [];
            liveAuctions = liveAuctions.filter(function (item) { return window.NostalgiaTime.parse(item.endsAt || item.endTime) > Date.now(); });
            liveAuctions.sort(function (a, b) { return window.NostalgiaTime.parse(a.endsAt || a.endTime) - window.NostalgiaTime.parse(b.endsAt || b.endTime); });
            if (liveAuctions.length) {
                var featured = liveAuctions[0], endTime = window.NostalgiaTime.parse(featured.endsAt || featured.endTime);
                auctionBanner.hidden = false;
                auctionBanner.querySelector('.auction-feature').src = featured.imageUrl || featured.image || '';
                auctionBanner.querySelector('.auction-feature').alt = featured.title || 'Live auction item';
                auctionBanner.querySelector('.auction-current strong').textContent = Number(featured.currentBid || featured.startingPrice || 0) + ' JD';
                auctionBanner.querySelector('.auction-current span').lastChild.textContent = (featured.participantCount || 0) + ' Participants';
                var parts = auctionBanner.querySelectorAll('.auction-countdown b');
                function tickCountdown() {
                    var remaining = Math.max(0, Math.floor((endTime - Date.now()) / 1000));
                    [Math.floor(remaining / 86400), Math.floor(remaining % 86400 / 3600), Math.floor(remaining % 3600 / 60), remaining % 60].forEach(function (value, index) { parts[index].textContent = String(value).padStart(2, '0'); });
                }
                tickCountdown(); window.setInterval(tickCountdown, 1000);
            }
        } catch (_) { auctionBanner.hidden = true; }
    }
});
