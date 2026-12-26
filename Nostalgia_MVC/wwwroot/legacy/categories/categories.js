document.addEventListener('DOMContentLoaded', async function () {
    var tabs = Array.from(document.querySelectorAll('.category-tab'));
    var title = document.getElementById('category-title');
    var description = document.getElementById('category-description');
    var conditionButtons = Array.from(document.querySelectorAll('[data-filter]'));
    var sortSelect = document.getElementById('sort-products');
    var grid = document.getElementById('product-grid');
    var emptyMessage = document.getElementById('empty-category');

    // Published marketplace inventory comes from the server.
    function isAuction(item) {
        return !!(item && (item.auctionId || item.auction || /auction/i.test(item.listingType || item.type || '')));
    }
    function addPublishedItems(publishedItems) {
        (Array.isArray(publishedItems) ? publishedItems : publishedItems && publishedItems.items || []).forEach(function (item) {
            if (!item || isAuction(item) || !item.title || !(item.id || item.listingId)) return;
            var card = document.createElement('article');
            var itemId = String(item.id || item.listingId);
            var categoryKey = item.categoryKey || item.category && item.category.key || item.category || 'other';
            var conditionValue = String(item.itemCondition || item.condition || 'used').trim().replace(/\s+/g, '-');
            var condition = ['new', 'excellent', 'very-good', 'good', 'fair', 'poor'].indexOf(String(conditionValue).toLowerCase()) !== -1 ? String(conditionValue).toLowerCase() : 'used';
            card.className = 'product-card';
            card.dataset.item = itemId;
            card._nostalgiaItem = item;
            card.dataset.category = categoryKey;
            card.dataset.condition = condition === 'new' ? 'new' : 'used';
            card.dataset.price = String(Number(item.price) || 0);
            card.dataset.created = item.createdAt || item.created || window.NostalgiaTime.toInput(Date.now()).slice(0, 10);
            var imageWrap = document.createElement('div');
            imageWrap.className = 'product-image';
            var imageUrl = item.imageUrl || item.image || '';
            if (imageUrl) {
                var image = document.createElement('img');
                image.src = imageUrl;
                image.alt = item.title;
                image.loading = 'lazy';
                imageWrap.appendChild(image);
            }
            var favorite = document.createElement('button');
            favorite.className = 'favorite-button';
            favorite.type = 'button';
            favorite.setAttribute('aria-label', 'Save ' + item.title);
            favorite.setAttribute('aria-pressed', 'false');
            favorite.innerHTML = '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M2 9.5a5.5 5.5 0 0 1 9.591-3.676.56.56 0 0 0 .818 0A5.49 5.49 0 0 1 22 9.5c0 2.29-1.5 4-3 5.5l-5.492 5.313a2 2 0 0 1-3 .019L5 15c-1.5-1.5-3-3.2-3-5.5"/></svg>';
            imageWrap.appendChild(favorite);
            var info = document.createElement('div');
            info.className = 'product-info';
            var titleWrap = document.createElement('h3');
            titleWrap.className = 'product-title';
            var link = document.createElement('a');
            link.href = '../item-details/item-details.html?item=' + encodeURIComponent(itemId);
            link.textContent = item.title;
            titleWrap.appendChild(link);
            var meta = document.createElement('p');
            meta.className = 'product-meta';
            meta.textContent = (item.currencyCode === 'JOD' ? (Number(item.price) || 0) + ' JD' : '$' + (Number(item.price) || 0).toFixed(2)) + ' • ' + (condition === 'new' ? 'New' : condition.replace(/-/g, ' ').replace(/^./, function (c) { return c.toUpperCase(); }));
            var seller = document.createElement('p');
            seller.className = 'product-seller';
            seller.textContent = 'Seller: ' + (item.sellerName || 'Nostalgia member');
            info.append(titleWrap, meta, seller);
            card.append(imageWrap, info);
            grid.appendChild(card);
        });
        cards = Array.from(grid.querySelectorAll('.product-card'));
    }

    // The message for an empty result lives in the grid too, so it stays.
    grid.replaceChildren(emptyMessage);

    try { addPublishedItems(await window.NostalgiaAPI.listings.list({ status: 'Published' })); }
    catch (error) { emptyMessage.hidden = false; emptyMessage.textContent = error.message || 'Marketplace listings could not be loaded.'; }
    var cards = Array.from(grid.querySelectorAll('.product-card'));
    cards.forEach(function (card) {
        var detailLink = card.querySelector('.product-title a');
        if (detailLink) detailLink.href = '../item-details/item-details.html?item=' + encodeURIComponent(card.dataset.item);
        grid.appendChild(card);
    });
    var resultsHeader = document.querySelector('.category-header');
    function scrollToResults(requestedBehavior) {
        if (!resultsHeader) return;
        var siteHeader = document.getElementById('site-header');
        var offset = (siteHeader ? siteHeader.getBoundingClientRect().height : 0) + 16;
        // On wide screens the ribbon stays whole under the menu instead of hiding behind it.
        var ribbon = window.matchMedia('(min-width: 1001px)').matches && document.querySelector('.collection-ribbon');
        var top = (ribbon || resultsHeader).getBoundingClientRect().top + window.scrollY - offset;
        var behavior = requestedBehavior || (window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth');
        window.scrollTo({ top: Math.max(0, top), behavior: behavior });
    }
    function categoryLabel(tab) { return (tab.dataset.label || tab.textContent).trim(); }

    var categoryDescriptions = {
        electronics: 'Phones, gadgets and everyday tech looking for a new home.',
        clothes: 'Pre-loved and new clothing for every style and age.',
        furniture: 'Furniture to make every room feel like home.',
        books: 'Stories, textbooks and great reads ready for another reader.',
        games: 'Video games, board games and playtime favorites.',
        antiques: 'One-of-a-kind vintage finds with a story to tell.',
        accessories: 'Jewelry and finishing touches to make every outfit yours.',
        bags: 'Handbags, clutches and totes to carry it all with you.',
        shoes: 'Everyday sneakers, dress shoes and more for every step.',
        other: 'The useful, unusual and wonderful finds that do not fit anywhere else.'
    };

    var params = new URLSearchParams(window.location.search);
    var searchQuery = (params.get('search') || '').trim();
    var normalizedSearch = searchQuery.toLocaleLowerCase();
    var requestedCategory = params.get('category');
    var categoryFromUrl = tabs.find(function (tab) {
        return requestedCategory && tab.dataset.category === requestedCategory.toLocaleLowerCase();
    });
    var matchedCategory = tabs.find(function (tab) {
        var label = categoryLabel(tab).toLocaleLowerCase();
        return normalizedSearch && (normalizedSearch === tab.dataset.category || normalizedSearch === label || normalizedSearch === label.replace(/s$/, ''));
    });
    var photoSearch = params.has('photo');
    var state = {
        category: matchedCategory ? matchedCategory.dataset.category : (categoryFromUrl ? categoryFromUrl.dataset.category : 'all'),
        condition: 'all', sort: 'default',
        search: photoSearch || !matchedCategory ? normalizedSearch : '',
        // Listing ids chosen by the smart search, best first. While it is still looking, "waiting" keeps the empty message away.
        found: photoSearch ? [] : null, waiting: false
    };
    var categoryEmptyMessage = emptyMessage.textContent;

    if (matchedCategory || categoryFromUrl) {
        var selectedCategoryTab = matchedCategory || categoryFromUrl;
        title.textContent = categoryLabel(selectedCategoryTab);
        description.textContent = categoryDescriptions[state.category];
    } else if (photoSearch) {
        title.textContent = 'Search by photo';
        description.textContent = 'Pieces like the one in your photo.';
    } else if (state.search) {
        title.textContent = 'Search results';
        description.textContent = 'Items matching “' + searchQuery + '”.';
    } else {
        title.textContent = 'All items';
        description.textContent = 'A little something from every category, ready to find a new home.';
    }
    tabs.forEach(function (tab) {
        var selected = tab === matchedCategory || (!matchedCategory && !state.search && !photoSearch && tab.dataset.category === state.category);
        tab.classList.toggle('is-active', selected);
        tab.setAttribute('aria-selected', String(selected));
        if (selected) tab.setAttribute('aria-current', 'true');
        else tab.removeAttribute('aria-current');
    });

    function place(card) { return state.found ? state.found.indexOf(Number(card.dataset.item)) : -1; }
    function applyFilters() {
        var visibleCount = 0;
        var matchingCards = cards.filter(function (card) {
            var matches = (state.category === 'all' || card.dataset.category === state.category) &&
                (state.condition === 'all' || card.dataset.condition === state.condition) &&
                ((!state.search && !state.found) || place(card) >= 0 ||
                    (state.search && (card.querySelector('.product-title').textContent).toLocaleLowerCase().includes(state.search)));
            card.hidden = !matches;
            if (matches) visibleCount += 1;
            return matches;
        });

        matchingCards.sort(function (a, b) {
            var priceDiff = Number(a.dataset.price) - Number(b.dataset.price);
            var dateDiff = window.NostalgiaTime.parse(a.dataset.created) - window.NostalgiaTime.parse(b.dataset.created);
            if (state.sort === 'price-asc') return priceDiff;
            if (state.sort === 'price-desc') return -priceDiff;
            if (state.sort === 'date-desc') return -dateDiff;
            if (state.sort === 'date-asc') return dateDiff;
            if (state.found && place(a) !== place(b)) return (place(a) < 0 ? Infinity : place(a)) - (place(b) < 0 ? Infinity : place(b));
            return cards.indexOf(a) - cards.indexOf(b);
        });
        matchingCards.forEach(function (card) { grid.appendChild(card); });

        emptyMessage.hidden = visibleCount > 0 || state.waiting;
    }

    tabs.forEach(function (tab) {
        tab.addEventListener('click', function () {
            if (tab.dataset.category === 'antiques') {
                window.location.href = '../antiqes/antiqes.html';
                return;
            }
            tabs.forEach(function (item) {
                var selected = item === tab;
                item.classList.toggle('is-active', selected);
                item.setAttribute('aria-selected', String(selected));
                if (selected) item.setAttribute('aria-current', 'true');
                else item.removeAttribute('aria-current');
            });
            state.category = tab.dataset.category;
            state.search = '';
            state.found = null;
            state.waiting = false;
            emptyMessage.textContent = categoryEmptyMessage;
            window.NostalgiaSmartSearch.clear();
            title.textContent = categoryLabel(tab);
            description.textContent = categoryDescriptions[state.category];
            state.condition = 'all';
            conditionButtons.forEach(function (button) {
                var selected = button.dataset.filter === 'all';
                button.classList.toggle('is-active', selected);
                button.setAttribute('aria-pressed', String(selected));
            });
            applyFilters();
            scrollToResults();
        });
    });

    conditionButtons.forEach(function (button) {
        button.addEventListener('click', function () {
            state.condition = button.dataset.filter;
            conditionButtons.forEach(function (item) {
                var selected = item === button;
                item.classList.toggle('is-active', selected);
                item.setAttribute('aria-pressed', String(selected));
            });
            applyFilters();
        });
    });

    sortSelect.addEventListener('change', function () {
        state.sort = sortSelect.value;
        applyFilters();
    });

    var savedIds = [];
    cards.forEach(function (card) {
        card.addEventListener('click', function (event) {
            if (event.target.closest('.favorite-button, a, button')) return;
            window.location.href = '../item-details/item-details.html?item=' + encodeURIComponent(card.dataset.item);
        });
        card.addEventListener('keydown', function (event) {
            if (event.key !== 'Enter' && event.key !== ' ') return;
            event.preventDefault();
            window.location.href = '../item-details/item-details.html?item=' + encodeURIComponent(card.dataset.item);
        });
        card.setAttribute('tabindex', '0');
    });
    document.querySelectorAll('.favorite-button').forEach(function (button) {
        button.addEventListener('click', async function () {
            var card = button.closest('.product-card');
            if (!card || !card.dataset.item) return;
            var itemId = card.dataset.item;
            var pressed = button.getAttribute('aria-pressed') === 'true';
            button.disabled = true;
            try {
                if (pressed) await window.NostalgiaAPI.favorites.remove(itemId);
                else await window.NostalgiaAPI.favorites.add(itemId, card._nostalgiaItem);
                savedIds = pressed ? savedIds.filter(function (id) { return id !== itemId; }) : savedIds.concat([itemId]);
                button.setAttribute('aria-pressed', String(!pressed));
            } catch (error) { if (!error || error.status !== 401) window.NostalgiaDialogs.alert(error.message || 'This item could not be updated in your favorites.', { title: 'Favorite not updated', tone: 'error' }); }
            finally { button.disabled = false; }
        });
        var card = button.closest('.product-card');
        var isSaved = card && savedIds.indexOf(card.dataset.item) !== -1;
        button.setAttribute('aria-pressed', String(Boolean(isSaved)));
    });

    window.NostalgiaAPI.favorites.list().then(function (rows) {
        savedIds = (Array.isArray(rows) ? rows : rows && rows.items || []).map(function (row) { return String(row.listingId || row.id || row.listing && row.listing.id); }).filter(Boolean);
        document.querySelectorAll('.favorite-button').forEach(function (button) {
            var card = button.closest('.product-card');
            button.setAttribute('aria-pressed', String(Boolean(card && savedIds.indexOf(card.dataset.item) !== -1)));
        });
    }).catch(function () {});

    function useFound(ids, message) {
        state.waiting = false;
        if (ids) state.found = ids;
        if (!ids && partCategory) {
            // Without the AI, "leather bags" still opens the bags.
            state.search = '';
            state.category = partCategory.dataset.category;
        }
        emptyMessage.textContent = message || 'Nothing fits your search right now. Try other words or a different price.';
        applyFilters();
    }
    var partCategory = tabs.find(function (tab) { return normalizedSearch.includes(categoryLabel(tab).toLocaleLowerCase()); });
    if (photoSearch || state.search) {
        state.waiting = true;
        if (photoSearch) window.NostalgiaSmartSearch.photo(useFound);
        else window.NostalgiaSmartSearch.text(searchQuery, useFound);
    }
    applyFilters();
    // Someone who asked for a category, a search or a photo lands on its items, not on the top of the page.
    // A visitor coming back, or already scrolling, stays where they are.
    var asked = categoryFromUrl || photoSearch || searchQuery || window.location.hash === '#category-results';
    if (asked && (window.scrollY === 0 || window.location.hash === '#category-results')) {
        scrollToResults('instant');
        // The menu and photos arrive a little later and push the page down; hold the place until they settle or the visitor moves.
        var hold = new ResizeObserver(function () { scrollToResults('instant'); });
        var release = function () { hold.disconnect(); };
        hold.observe(document.body);
        ['wheel', 'touchstart', 'pointerdown', 'keydown'].forEach(function (name) { window.addEventListener(name, release, { once: true, passive: true }); });
        // Two frames later, so a tab opened in the background still settles when it is first shown.
        window.setTimeout(function () { requestAnimationFrame(function () { requestAnimationFrame(release); }); }, 3000);
    }
});








