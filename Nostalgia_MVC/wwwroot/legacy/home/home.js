document.addEventListener('DOMContentLoaded', async function () {
    if (!window.NostalgiaAPI) return;
    var profile;
    try { profile = await window.NostalgiaAPI.users.me(); }
    catch (_) { return; }
    if (!profile || !(profile.profileSetupPending === true || profile.isProfileComplete === false)) return;

    try {
        var css = document.createElement('link');
        css.rel = 'stylesheet';
        css.href = new URL('../complete-profile/complete-profile.css', window.location.href).href;
        document.head.appendChild(css);
        var modalCss = document.createElement('link');
        modalCss.rel = 'stylesheet';
        modalCss.href = new URL('../complete-profile/complete-profile-modal.css', window.location.href).href;
        document.head.appendChild(modalCss);

        var response = await fetch(new URL('../complete-profile/complete-profile.html', window.location.href), { cache: 'no-store' });
        if (!response.ok) throw new Error('Could not load profile form: ' + response.status);
        var source = new DOMParser().parseFromString(await response.text(), 'text/html');
        source.querySelectorAll('script').forEach(function (script) { script.remove(); });
        var profile = source.querySelector('.profile-wrap');
        if (!profile) throw new Error('Profile form was not found.');

        var dialog = document.createElement('dialog');
        dialog.className = 'profile-setup-dialog';
        dialog.id = 'profile-setup-dialog';
        dialog.setAttribute('aria-labelledby', 'profile-setup-title');
        var main = document.createElement('main');
        main.className = 'profile-main';
        main.appendChild(profile);
        dialog.appendChild(main);
        document.body.appendChild(dialog);

        var heading = dialog.querySelector('.profile-intro h1');
        if (heading) heading.id = 'profile-setup-title';
        var form = dialog.querySelector('#profile-form');
        var skip = document.createElement('button');
        skip.type = 'button';
        skip.className = 'profile-skip-button';
        skip.textContent = 'Skip for now';
        form.appendChild(skip);

        skip.addEventListener('click', function () {
            dialog.close();
            dialog.remove();
        });
        window.initCompleteProfileForm(dialog, { modal: true });
        try { await window.NostalgiaAPI.users.markProfileSetupPrompted(); }
        catch (markError) { console.warn('Could not save the profile setup prompt state.', markError); }
        dialog.showModal();
    } catch (error) {
        console.error('Could not open the new member profile form.', error);
    }
});

/* Public marketplace figures are supplied by the server. */
(function loadPublicStats() {
    var nodes = document.querySelectorAll('[data-public-stat]');
    window.NostalgiaAPI.stats.public().then(function (stats) {
        nodes.forEach(function (node) {
            if (node.dataset.publicStat === 'averageRating' && stats.averageRating == null) return;
            var value = Number(stats[node.dataset.publicStat]);
            if (!Number.isFinite(value)) return;
            var decimals = Number(node.dataset.decimals || 0);
            node.textContent = value.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals }) + (node.dataset.suffix || '');
        });
        var average = stats.averageRating == null ? NaN : Number(stats.averageRating);
        var stars = document.querySelector('.fb-summary .fb-stars');
        if (stars && Number.isFinite(average)) { var rounded = Math.max(0, Math.min(5, Math.round(average))); stars.textContent = '★'.repeat(rounded) + '☆'.repeat(5 - rounded); stars.setAttribute('aria-label', average.toFixed(1) + ' out of 5 stars'); }
    }).catch(function () { nodes.forEach(function (node) { node.textContent = '—'; }); });
})();
(function initHeroVideo() {
    var video = document.querySelector('.home-hero .hero-video');
    if (!video) return;
    video.muted = true;
    video.defaultMuted = true;
    video.playsInline = true;
    video.addEventListener('canplay', function () {
        var playback = video.play();
        if (playback && typeof playback.catch === 'function') playback.catch(function () { /* Keep the poster/background visible when autoplay is blocked. */ });
    });
    video.load();
    var playback = video.play();
    if (playback && typeof playback.catch === 'function') playback.catch(function () { /* Muted autoplay may still be restricted by the browser. */ });
})();
(function loadMemberReviews() {
    var track = document.getElementById('member-reviews');
    if (!track) return;
    var fallbackAvatar = '/legacy/home/assets/reviewers/reviewer-portraits.png';
    var sampleReviews = [
        { rating: 5, reviewText: 'I found a lovely piece with a story, and the whole experience felt clear and easy.', reviewerName: 'Lina A.', context: 'Sample buyer feedback' },
        { rating: 5, reviewText: 'The listing had the details I needed, and I knew what to expect at every step.', reviewerName: 'Sara M.', context: 'Sample buyer feedback' },
        { rating: 5, reviewText: 'A thoughtful way to find pre-loved treasures and give them a new home.', reviewerName: 'Omar K.', context: 'Sample buyer feedback' },
        { rating: 5, reviewText: 'Browsing was simple, and coordinating my order felt reassuring.', reviewerName: 'Rana H.', context: 'Sample buyer feedback' }
    ];
    function createCard(review, index) {
        var figure = document.createElement('figure'); figure.className = 'fb-card'; figure.tabIndex = 0;
        var rating = Math.max(0, Math.min(5, Math.round(Number(review.rating) || 0)));
        var stars = document.createElement('div'); stars.className = 'fb-stars'; stars.textContent = '★'.repeat(rating) + '☆'.repeat(5 - rating);
        var quote = document.createElement('blockquote'); quote.textContent = review.reviewText || review.text || '';
        var caption = document.createElement('figcaption'), avatar = document.createElement('span'); avatar.className = 'avatar fb-avatar';
        var name = review.reviewerName || review.authorName || 'Member';
        function useFallbackPortrait() {
            var positions = ['left top', 'right top', 'left bottom', 'right bottom'];
            avatar.style.backgroundImage = 'url("' + fallbackAvatar + '")';
            avatar.style.backgroundSize = '200% 200%';
            avatar.style.backgroundPosition = positions[index % positions.length];
        }
        if (review.avatarUrl) {
            var image = document.createElement('img');
            image.src = review.avatarUrl;
            image.alt = '';
            image.loading = 'lazy';
            image.width = 44;
            image.height = 44;
            image.onerror = function () { image.remove(); useFallbackPortrait(); };
            avatar.appendChild(image);
        } else useFallbackPortrait();
        var attribution = document.createElement('span'), strong = document.createElement('strong'), small = document.createElement('small');
        strong.textContent = name; small.textContent = review.listingTitle || review.context || '';
        attribution.append(strong, small); caption.append(avatar, attribution); figure.append(stars, quote, caption); return figure;
    }
    var originalCards = [];
    function fillMarquee() {
        if (!originalCards.length) return;
        var group = document.createElement('div');
        group.className = 'fb-group';
        track.replaceChildren(group);
        originalCards.forEach(function (card) { group.appendChild(card.cloneNode(true)); });
        var minimumWidth = track.parentElement.clientWidth;
        while (group.getBoundingClientRect().width < minimumWidth && group.children.length < 200) {
            originalCards.forEach(function (card) {
                var copy = card.cloneNode(true);
                copy.setAttribute('aria-hidden', 'true'); copy.tabIndex = -1;
                group.appendChild(copy);
            });
        }
        var duplicate = group.cloneNode(true);
        duplicate.setAttribute('aria-hidden', 'true');
        duplicate.querySelectorAll('.fb-card').forEach(function (card) { card.tabIndex = -1; });
        track.appendChild(duplicate);
        track.style.setProperty('--fb-duration', Math.max(20, group.getBoundingClientRect().width / 35) + 's');
    }
    function renderReviews(reviews) {
        track.replaceChildren();
        reviews.forEach(function (review, index) { if (review && (review.reviewText || review.text)) track.appendChild(createCard(review, index)); });
        if (!track.children.length) sampleReviews.forEach(function (review, index) { track.appendChild(createCard(review, index)); });
        originalCards = Array.from(track.children);
        fillMarquee();
    }
    if ('ResizeObserver' in window) {
        var lastWidth = 0;
        new ResizeObserver(function () {
            var width = track.parentElement.clientWidth;
            if (width !== lastWidth) { lastWidth = width; fillMarquee(); }
        }).observe(track.parentElement);
    }
    window.NostalgiaAPI.reviews.list({ featured: true, limit: 8 }).then(function (response) {
        var reviews = Array.isArray(response) ? response : response && response.items || [];
        renderReviews(reviews);
    }).catch(function () { renderReviews([]); });
})();
/* Home FAQ: accessible single-open accordion with a measured height transition. */
(function initHomeFaq() {
    'use strict';

    var section = document.querySelector('.home-faq-section');
    if (!section) return;

    var triggers = Array.prototype.slice.call(section.querySelectorAll('.home-faq-trigger'));
    var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

    function closeItem(trigger) {
        var item = trigger.closest('.home-faq-item');
        var panel = document.getElementById(trigger.getAttribute('aria-controls'));
        if (!item || !panel || trigger.getAttribute('aria-expanded') !== 'true') return;

        trigger.setAttribute('aria-expanded', 'false');
        item.classList.remove('is-open');
        panel.setAttribute('aria-hidden', 'true');
        panel.inert = true;

        if (reduceMotion.matches) {
            panel.style.height = '0px';
            panel.hidden = true;
            return;
        }

        panel.style.height = panel.scrollHeight + 'px';
        panel.offsetHeight;
        requestAnimationFrame(function () { panel.style.height = '0px'; });
    }

    function openItem(trigger) {
        var item = trigger.closest('.home-faq-item');
        var panel = document.getElementById(trigger.getAttribute('aria-controls'));
        if (!item || !panel) return;

        panel.hidden = false;
        panel.inert = false;
        panel.setAttribute('aria-hidden', 'false');
        trigger.setAttribute('aria-expanded', 'true');
        item.classList.add('is-open');

        if (reduceMotion.matches) {
            panel.style.height = 'auto';
            return;
        }

        panel.style.height = '0px';
        panel.offsetHeight;
        requestAnimationFrame(function () { panel.style.height = panel.scrollHeight + 'px'; });
    }

    triggers.forEach(function (trigger) {
        var panel = document.getElementById(trigger.getAttribute('aria-controls'));
        var isOpen = trigger.getAttribute('aria-expanded') === 'true';
        if (!panel) return;

        if (isOpen) {
            panel.hidden = false;
            panel.inert = false;
            panel.setAttribute('aria-hidden', 'false');
            panel.style.height = 'auto';
        } else {
            panel.hidden = true;
            panel.inert = true;
            panel.setAttribute('aria-hidden', 'true');
        }

        panel.addEventListener('transitionend', function (event) {
            if (event.target !== panel || event.propertyName !== 'height') return;
            if (trigger.getAttribute('aria-expanded') === 'true') panel.style.height = 'auto';
            else panel.hidden = true;
        });

        trigger.addEventListener('click', function () {
            var wasOpen = trigger.getAttribute('aria-expanded') === 'true';
            triggers.forEach(function (other) { if (other !== trigger) closeItem(other); });
            if (wasOpen) closeItem(trigger);
            else openItem(trigger);
        });
    });

    function revealLinkedQuestion() {
        var linkedTrigger = triggers.find(function (trigger) {
            var item = trigger.closest('.home-faq-item');
            return window.location.hash === '#' + trigger.id ||
                (item && item.id && window.location.hash === '#' + item.id);
        });
        if (!linkedTrigger) return;

        var smoothScroll = document.readyState === 'complete' && !reduceMotion.matches;

        triggers.forEach(function (trigger) {
            var selected = trigger === linkedTrigger;
            var item = trigger.closest('.home-faq-item');
            var panel = document.getElementById(trigger.getAttribute('aria-controls'));
            trigger.setAttribute('aria-expanded', String(selected));
            item.classList.toggle('is-open', selected);
            panel.hidden = !selected;
            panel.inert = !selected;
            panel.setAttribute('aria-hidden', String(!selected));
            panel.style.height = selected ? 'auto' : '0px';
        });

        function scrollToQuestion() {
            requestAnimationFrame(function () {
                var header = document.getElementById('site-header');
                var offset = (header ? header.getBoundingClientRect().height : 0) + 16;
                var top = linkedTrigger.getBoundingClientRect().top + window.scrollY - offset;
                window.scrollTo({ top: Math.max(0, top), behavior: smoothScroll ? 'smooth' : 'auto' });
            });
        }
        if (document.readyState === 'complete') scrollToQuestion();
        else window.addEventListener('load', scrollToQuestion, { once: true });
    }
    revealLinkedQuestion();
    window.addEventListener('hashchange', revealLinkedQuestion);
    document.addEventListener('click', function (event) {
        var link = event.target.closest('a[href*="#"]');
        if (link && link.pathname === window.location.pathname && link.hash === window.location.hash) {
            revealLinkedQuestion();
        }
    });
})();

/* ==========================================================================
   Home page behaviour: navbar spacing, hero light and parallax, tile tilt, favourites
   ========================================================================== */
(function () {
    'use strict';

    var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    var home = document.querySelector('.home');
    var hero = document.querySelector('.home-hero');

    // ---- the hero slides up under the floating navbar: measure the navbar's real height ----
    function measureHeader() {
        var header = document.querySelector('.site-header');
        if (!header || !home) return false;
        var style = window.getComputedStyle(header);
        var height = header.offsetHeight + (parseFloat(style.marginTop) || 0);
        home.style.setProperty('--home-nav-h', Math.round(height) + 'px');
        return true;
    }
    var tries = 0;
    var waitForHeader = setInterval(function () {            // the navbar is injected a moment after load
        tries += 1;
        if (measureHeader() || tries > 40) clearInterval(waitForHeader);
    }, 100);
    window.addEventListener('resize', measureHeader);

    if (hero && !reduce) {
        // ---- gentle parallax for the glowing orbs and rings ----
        var ticking = false;
        window.addEventListener('scroll', function () {
            if (ticking) return;
            ticking = true;
            requestAnimationFrame(function () {
                var progress = Math.min(1, window.scrollY / Math.max(1, hero.offsetHeight));
                hero.style.setProperty('--py', progress.toFixed(3));
                ticking = false;
            });
        }, { passive: true });

        // ---- a soft golden light follows the mouse inside the hero ----
        if (finePointer) {
            var light = hero.querySelector('.hero-light');
            hero.addEventListener('pointermove', function (event) {
                var rect = hero.getBoundingClientRect();
                hero.style.setProperty('--mx', (event.clientX - rect.left) + 'px');
                hero.style.setProperty('--my', (event.clientY - rect.top) + 'px');
                if (light) light.style.setProperty('--light', '1');
            });
            hero.addEventListener('pointerleave', function () { if (light) light.style.setProperty('--light', '0'); });
        }
    }

    // ---- category tiles tilt slightly towards the mouse ----
    if (finePointer && !reduce) {
        document.querySelectorAll('.tile').forEach(function (tile) {
            var frame = tile.querySelector('.tile-frame');
            tile.addEventListener('pointermove', function (event) {
                var rect = tile.getBoundingClientRect();
                var x = (event.clientX - rect.left) / rect.width - 0.5;
                var y = (event.clientY - rect.top) / rect.height - 0.5;
                frame.style.setProperty('--ry', (x * 8).toFixed(2) + 'deg');
                frame.style.setProperty('--rx', (-y * 8).toFixed(2) + 'deg');
            });
            tile.addEventListener('pointerleave', function () {
                frame.style.setProperty('--rx', '0deg');
                frame.style.setProperty('--ry', '0deg');
            });
        });
    }

    // Load published featured listings and their saved state from the API.
    var featuredGrid = document.getElementById('featured-listings');
    function isAuction(item) {
        return !!(item && (item.auctionId || item.auction || /auction/i.test(item.listingType || item.type || '')));
    }
    function renderFeatured(items) {
        featuredGrid.replaceChildren();
        var eligible = items.filter(function (item) {
            return item && !isAuction(item) && item.title && (item.id || item.listingId) && Boolean(item.imageUrl || item.image);
        });
        var antiques = eligible.filter(function (item) { return String(item.categoryKey || '').toLowerCase() === 'antiques'; });
        var otherPieces = eligible.filter(function (item) { return String(item.categoryKey || '').toLowerCase() !== 'antiques'; });
        otherPieces.sort(function (a, b) {
            function localImage(item) { return /^(\/legacy\/|data:)/i.test(item.imageUrl || item.image || ''); }
            return Number(localImage(b)) - Number(localImage(a));
        });
        antiques.concat(otherPieces).slice(0, 4).forEach(function (item) {
            if (!item || !item.title || !(item.id || item.listingId)) return;
            var id = String(item.id || item.listingId);
            var card = document.createElement('article'); card.className = 'piece'; card.dataset.reveal = 'up';
            card.dataset.item = id; card._nostalgiaItem = item;
            var media = document.createElement('div'); media.className = 'piece-media';
            var photo = document.createElement('img'); photo.src = item.imageUrl || item.image; photo.alt = item.title; photo.loading = 'lazy';
            photo.addEventListener('error', function () { card.remove(); });
            media.appendChild(photo);
            var favorite = document.createElement('button'); favorite.className = 'favorite-button'; favorite.type = 'button'; favorite.setAttribute('aria-label', 'Save ' + item.title); favorite.setAttribute('aria-pressed', 'false');
            favorite.innerHTML = '<svg class="icon" aria-hidden="true"><use href="../assets/icons/icons.svg#heart"/></svg>'; media.appendChild(favorite);
            var body = document.createElement('div'); body.className = 'piece-body';
            var category = document.createElement('p'); category.className = 'piece-cat'; category.textContent = item.categoryName || item.category || 'Marketplace';
            var heading = document.createElement('h3'); heading.className = 'piece-title'; var link = document.createElement('a'); link.href = '../item-details/item-details.html?item=' + encodeURIComponent(id); link.textContent = item.title; heading.appendChild(link);
            var location = document.createElement('p'); location.className = 'piece-loc'; location.textContent = item.itemLocation || item.location || '';
            var foot = document.createElement('div'); foot.className = 'piece-foot'; var price = document.createElement('strong'); price.textContent = Number(item.price || 0) + ' JD';
            var details = document.createElement('a'); details.className = 'piece-link'; details.href = link.href; details.textContent = 'View details'; foot.append(price, details); body.append(category, heading, location, foot); card.append(media, body); featuredGrid.appendChild(card);
        });
    }
    window.NostalgiaAPI.listings.list({ status: 'Published', featured: true, limit: 100 }).then(function (response) {
        renderFeatured(Array.isArray(response) ? response : response && response.items || []);
        return window.NostalgiaAPI.favorites.list().catch(function () { return []; });
    }).then(function (rows) {
        var ids = new Set((Array.isArray(rows) ? rows : rows && rows.items || []).map(function (row) { return String(row.listingId || row.id || row.listing && row.listing.id); }));
        document.querySelectorAll('#featured-listings .piece').forEach(function (card) {
            var link = card.querySelector('.piece-title a'), button = card.querySelector('.favorite-button');
            if (link && button) button.setAttribute('aria-pressed', String(ids.has(new URL(link.href, window.location.href).searchParams.get('item'))));
        });
    }).catch(function (error) { featuredGrid.textContent = error.message || 'Featured listings could not be loaded.'; });
    featuredGrid.addEventListener('click', async function (event) {
        var button = event.target.closest('.favorite-button');
        if (!button) return;
        event.preventDefault(); event.stopPropagation();
        var link = button.closest('.piece').querySelector('.piece-title a');
        var itemId = new URL(link.href, window.location.href).searchParams.get('item');
        var on = button.getAttribute('aria-pressed') === 'true'; button.disabled = true;
        try {
            if (on) await window.NostalgiaAPI.favorites.remove(itemId);
            else await window.NostalgiaAPI.favorites.add(itemId, button.closest('.piece')._nostalgiaItem);
            button.setAttribute('aria-pressed', String(!on));
        } catch (error) { if (!error || error.status !== 401) button.setAttribute('aria-label', error.message || 'Could not update saved item.'); }
        finally { button.disabled = false; }
    });})();
