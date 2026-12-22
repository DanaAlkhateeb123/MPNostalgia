document.addEventListener('DOMContentLoaded', function () {
    'use strict';
    var DAY = 86400000, HOUR = 3600000, MINUTE = 60000;
    var auctions = [], completedAuctions = [], reminders = [];
    function normalizeAuction(item) {
        var now = Date.now();
        var start = window.NostalgiaTime.parse(item.startsAt || item.startTime);
        var end = window.NostalgiaTime.parse(item.endsAt || item.endTime);
        if (!Number.isFinite(start)) start = now;
        if (!Number.isFinite(end)) end = now;
        var status = String(item.status || '').toLowerCase();
        var state = status.indexOf('complete') >= 0 || status === 'ended' || status === 'sold' || end <= now ? 'ended' : start > now ? 'upcoming' : 'live';
        return { id: String(item.id || item.auctionId), title: item.title || item.listing && item.listing.title || 'Auction item', category: item.categoryName || item.category || 'Antiques', condition: item.itemCondition || item.condition || 'Used', increment: Number(item.minimumIncrement) || 10, price: Number(item.currentBid != null ? item.currentBid : item.price) || 0, startingPrice: Number(item.startingPrice) || 0, bids: Number(item.bidCount || item.bids) || 0, participants: Number(item.participantCount || item.participants) || 0, startsAt: start, endAt: end, state: state, group: state === 'ended' ? 'completed' : state === 'upcoming' ? 'upcoming' : end - Date.now() <= DAY ? 'ending' : 'live', image: item.imageUrl || item.image || '', images: item.images || [], description: item.description || '', location: item.itemLocation || item.location || '', material: item.material || '', seller: item.sellerName || item.seller || 'Nostalgia seller', userWinning: Boolean(item.userWinning || item.currentUserWon || item.isCurrentUserWinner), won: Boolean(item.currentUserWon || item.isCurrentUserWinner), userParticipating: Boolean(item.currentUserBid), userListing: true, bidHistory: item.recentBids || [] };
    }
    async function refreshAuctions() {
        var response = await window.NostalgiaAPI.auctions.list();
        var rows = Array.isArray(response) ? response : response && response.items || [];
        var mapped = rows.map(normalizeAuction);
        auctions = mapped.filter(function (item) { return item.state !== 'ended'; });
        completedAuctions = mapped.filter(function (item) { return item.state === 'ended'; });
        reminders = rows.filter(function (item) { return item.reminderSet || item.currentUserReminder; }).map(function (item) { return String(item.id || item.auctionId); });
    }
    var dialog = document.getElementById('auction-bid-dialog');
    var form = document.getElementById('auction-bid-form');
    var bidInput = document.getElementById('auction-bid-amount');
    var bidError = document.getElementById('auction-bid-error');
    var activeAuction = null;
    var returnFocus = null;
    var lastTick = 0;

    function escapeHtml(value) { return String(value).replace(/[&<>"']/g, function (character) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character]; }); }
    function icon(name) { return '<svg class="icon" aria-hidden="true"><use href="../assets/icons/icons.svg#' + name + '"></use></svg>'; }
    function imageMarkup(item, extraClass) {
        var source = item.image && (item.image.indexOf('data:image/') === 0 || /^https:\/\//i.test(item.image)) ? item.image : '../assets/images/' + (item.image || '');
        return '<div class="auction-image-frame ' + extraClass + '" data-art="' + (item.art || 'listing') + '"><img src="' + escapeHtml(source) + '" alt="' + escapeHtml(item.title) + '" loading="lazy"><span class="auction-image-fallback" aria-hidden="true"><span class="auction-fallback-mark">N</span><small>' + escapeHtml(item.category) + '</small></span></div>';
    }
    function timeMarkup(id, additionalClass) { return '<span class="auction-timer ' + (additionalClass || '') + '" data-auction-timer="' + id + '" aria-label="Time remaining">' + icon('clock') + '<span>—</span></span>'; }
    function liveCard(item, index) {
        return '<article class="auction-card" data-auction-card="' + item.id + '" data-reveal="up" style="--reveal-delay:' + (index * 65) + 'ms">' +
            imageMarkup(item, 'auction-card-image') + '<span class="auction-live-badge"><i></i> Live</span>' +
            '<div class="auction-card-body"><div class="auction-card-kicker"><span class="auction-card-category">' + escapeHtml(item.category) + '</span><span>' + escapeHtml(item.condition) + '</span></div>' +
            '<h3 class="auction-card-title">' + escapeHtml(item.title) + '</h3><div class="auction-card-divider"></div>' +
            '<div class="auction-card-bid-row"><div><span class="auction-card-bid-label">Current bid</span><strong class="auction-card-bid" data-auction-price="' + item.id + '">' + item.price + ' <small>JD</small></strong>' +
            '<div class="auction-card-activity"><span>' + icon('arrow-right') + '<b data-auction-bids="' + item.id + '">' + item.bids + '</b> bids</span><span>' + icon('users') + '<b data-auction-participants="' + item.id + '">' + item.participants + '</b> people</span></div></div></div>' +
            '<div class="auction-card-timer-row">' + timeMarkup(item.id) + '<span class="auction-card-status" data-auction-status="' + item.id + '"></span></div>' +
            '<div class="auction-card-actions"><button class="auction-button auction-button-secondary auction-card-action" type="button" data-auction-details="' + item.id + '">Details</button><button class="auction-button auction-button-primary auction-card-action" type="button" data-open-bid="' + item.id + '">Place a Bid</button></div></div></article>';
    }
    function compactCard(item) {
        return '<article class="auction-compact-card" data-auction-card="' + item.id + '">' + imageMarkup(item, 'auction-compact-image') +
            '<div class="auction-compact-copy"><h3>' + escapeHtml(item.title) + '</h3><p>Current bid <span class="auction-compact-price" data-auction-price="' + item.id + '">' + item.price + ' JD</span></p>' +
            '<p class="auction-compact-meta"><span><b data-auction-bids="' + item.id + '">' + item.bids + '</b> bids</span><span>' + escapeHtml(item.category) + '</span></p><div class="auction-compact-timer">' + timeMarkup(item.id) + '</div></div>' +
            '<div class="auction-compact-actions"><button class="auction-icon-link" type="button" data-auction-details="' + item.id + '" aria-label="View details for ' + escapeHtml(item.title) + '">' + icon('arrow-right') + '</button></div></article>';
    }
    function upcomingCard(item, index) {
        return '<article class="auction-card" data-auction-card="' + item.id + '" data-reveal="up" style="--reveal-delay:' + (index * 65) + 'ms">' +
            imageMarkup(item, 'auction-card-image') + '<div class="auction-card-body"><div class="auction-card-kicker"><span class="auction-card-category">' + escapeHtml(item.category) + '</span><span>' + escapeHtml(item.condition) + '</span></div>' +
            '<h3 class="auction-card-title">' + escapeHtml(item.title) + '</h3><div class="auction-card-bid-row"><div><span class="auction-card-bid-label" data-start-label="' + item.id + '">Starting bid</span><strong class="auction-card-bid" data-auction-price="' + item.id + '">' + item.price + ' <small>JD</small></strong></div></div>' +
            '<p class="auction-start-date" data-auction-start="' + item.id + '">' + icon('clock') + '<span>Starts in —</span></p>' +
            '<div class="auction-card-actions"><button class="auction-button auction-button-secondary auction-card-action" type="button" data-auction-details="' + item.id + '">Details</button><button class="auction-button auction-button-secondary auction-card-action auction-reminder" type="button" data-reminder="' + item.id + '" aria-pressed="' + String(reminders.indexOf(item.id) !== -1) + '">' + icon('bell') + '<span>' + (reminders.indexOf(item.id) !== -1 ? 'Reminder Set' : 'Remind Me') + '</span></button></div>' +
            '<button class="auction-button auction-button-primary auction-card-action" type="button" data-open-bid="' + item.id + '" hidden disabled>Place a Bid</button></div></article>';
    }
    function completedCard(item, index) {
        return '<article class="auction-card" data-reveal="soft" style="--reveal-delay:' + (index * 65) + 'ms">' + imageMarkup(item, 'auction-card-image') +
            '<div class="auction-card-body"><div class="auction-card-kicker"><span class="auction-card-category">' + escapeHtml(item.category) + '</span><span class="auction-sold-badge">' + icon('check') + (item.bids ? ' Ended' : ' No bids') + '</span></div>' +
            '<h3 class="auction-card-title">' + escapeHtml(item.title) + '</h3><div class="auction-card-divider"></div><div class="auction-card-bid-row"><div><span class="auction-card-bid-label">Final price</span><strong class="auction-card-bid">' + item.price + ' <small>JD</small></strong></div><span class="auction-card-activity"><b>' + item.bids + '</b> bids</span></div>' + (item.won ? '<div class="auction-card-actions"><a class="auction-button auction-button-primary auction-card-action" href="../checkout-order-summary/checkout-order-summary.html?auction=' + encodeURIComponent(item.id) + '">Continue to checkout</a></div>' : '') + '</div></article>';
    }
    function render() {
        // Ending-soon auctions are still live and must remain open for bidding.
        var live = auctions.filter(function (item) { return item.state === 'live'; })
            .sort(function (a, b) { return a.endAt - b.endAt; });
        var ending = getEndingSoonAuctions();
        var upcoming = auctions.filter(function (item) { return item.group === 'upcoming'; });
        var liveCount = document.querySelector('#auction-live-title .auction-count-badge');
        var endingCount = document.querySelector('#auction-ending-title .auction-count-badge');
        if (liveCount) liveCount.textContent = live.length + (live.length === 1 ? ' active auction' : ' active auctions');
        if (endingCount) endingCount.textContent = ending.length + (ending.length === 1 ? ' auction ending within 24 hours' : ' auctions ending within 24 hours');
        document.getElementById('auction-live-grid').innerHTML = live.map(liveCard).join('');
        document.getElementById('auction-ending-list').innerHTML = ending.map(compactCard).join('');
        document.getElementById('auction-upcoming-grid').innerHTML = upcoming.map(upcomingCard).join('');
        document.getElementById('auction-completed-grid').innerHTML = completedAuctions.map(completedCard).join('');
        document.querySelectorAll('.auction-image-frame > img').forEach(function (image) {
            image.addEventListener('error', function () { image.closest('.auction-image-frame').classList.add('auction-image-missing'); }, { once: true });
            if (image.complete && image.naturalWidth === 0) image.closest('.auction-image-frame').classList.add('auction-image-missing');
        });
        updateTimers();
    }
    function formatTime(milliseconds, includeSeconds) {
        var total = Math.max(0, Math.floor(milliseconds / 1000));
        var days = Math.floor(total / 86400), hours = Math.floor(total % 86400 / 3600), minutes = Math.floor(total % 3600 / 60), seconds = total % 60;
        var pad = function (value) { return String(value).padStart(2, '0'); };
        return (days ? pad(days) + 'd : ' : '') + pad(hours) + 'h : ' + pad(minutes) + 'm' + (includeSeconds || days === 0 ? ' : ' + pad(seconds) + 's' : '');
    }
    function getEndingSoonAuctions() {
        var now = Date.now();
        return auctions.filter(function (item) {
            var remaining = item.endAt - now;
            return item.state === 'live' && now >= (item.startsAt || 0) && remaining > 0 && remaining <= DAY;
        }).sort(function (a, b) { return a.endAt - b.endAt; });
    }
    function updateTimers() {
        var now = Date.now();
        var stateChanged = false;
        auctions.forEach(function (item) {
            if (item.state === 'upcoming' && now >= item.startsAt) {
                item.state = 'live';
                item.group = 'live';
                stateChanged = true;
                var card = document.querySelector('[data-auction-card="' + item.id + '"]');
                if (card) {
                    var startLabel = card.querySelector('[data-auction-start] span');
                    if (startLabel) startLabel.textContent = 'Live now';
                    var bidButton = card.querySelector('[data-open-bid]');
                    if (bidButton) { bidButton.hidden = false; bidButton.disabled = false; }
                    var reminder = card.querySelector('[data-reminder]');
                    if (reminder) reminder.hidden = true;
                    var priceLabel = card.querySelector('[data-start-label]');
                    if (priceLabel) priceLabel.textContent = 'Current bid';
                    card.classList.add('auction-is-live');
                    var liveBadge = document.createElement('span');
                    liveBadge.className = 'auction-live-badge';
                    liveBadge.innerHTML = '<i></i> Live';
                    card.querySelector('.auction-card-image').appendChild(liveBadge);
                }
            }
            if (item.state === 'live' && now >= item.endAt) {
                item.state = 'ended'; stateChanged = true; window.setTimeout(function () { refreshAuctions().then(render).catch(function () {}); }, 11000);
            }
            var timerNodes = document.querySelectorAll('[data-auction-timer="' + item.id + '"]');
            timerNodes.forEach(function (node) {
                var value = node.querySelector('span');
                var remaining = item.state === 'upcoming' ? item.startsAt - now : item.endAt - now;
                if (item.state === 'ended' || remaining <= 0) {
                    item.state = 'ended';
                    node.textContent = 'Auction Ended';
                    var endedCard = node.closest('[data-auction-card]');
                    if (endedCard) {
                        endedCard.classList.add('auction-ended');
                        endedCard.querySelectorAll('[data-open-bid]').forEach(function (button) {
                            if (item.won) {
                                var checkout = document.createElement('a');
                                checkout.className = 'auction-button auction-button-primary auction-card-action';
                                checkout.href = '../checkout-order-summary/checkout-order-summary.html?auction=' + encodeURIComponent(item.id);
                                checkout.textContent = 'Continue to checkout';
                                button.replaceWith(checkout);
                            } else {
                                button.disabled = true;
                                button.textContent = 'Auction Ended';
                            }
                        });
                        var endedStatus = endedCard.querySelector('[data-auction-status]');
                        if (endedStatus && item.won) endedStatus.textContent = 'You won';
                    }
                    return;
                }
                if (value) value.textContent = item.state === 'upcoming' ? formatTime(remaining, false) : formatTime(remaining, true);
                node.classList.toggle('auction-timer-urgent', item.state === 'live' && remaining < HOUR);
            });
            var start = document.querySelector('[data-auction-start="' + item.id + '"] span');
            if (start && item.state === 'upcoming') start.textContent = 'Starts in ' + formatTime(item.startsAt - now, false).replace(' : ', ' ');
            var status = document.querySelector('[data-auction-status="' + item.id + '"]');
            if (status && item.userWinning) status.textContent = "You're winning";
        });
        var renderedEndingIds = Array.prototype.map.call(document.querySelectorAll('#auction-ending-list [data-auction-card]'), function (card) { return card.dataset.auctionCard; }).join('|');
        var currentEndingIds = getEndingSoonAuctions().map(function (item) { return item.id; }).join('|');
        if (renderedEndingIds !== currentEndingIds) stateChanged = true;
        if (stateChanged) render();
    }
    function openBid(id, opener) {
        var item = auctions.find(function (auction) { return auction.id === id; });
        if (!item || item.state === 'ended' || item.state === 'upcoming') return;
        activeAuction = item;
        returnFocus = opener;
        document.getElementById('auction-dialog-item').textContent = item.title;
        document.getElementById('auction-dialog-current').textContent = item.price + ' JD';
        document.getElementById('auction-dialog-minimum').textContent = (item.price + item.increment) + ' JD';
        bidInput.min = item.price + item.increment;
        bidInput.value = '';
        bidInput.placeholder = String(item.price + item.increment);
        bidError.textContent = '';
        document.getElementById('auction-bid-success').hidden = true;
        document.getElementById('auction-submit-bid').hidden = false;
        document.getElementById('auction-cancel-bid').textContent = 'Cancel';
        dialog.classList.remove('auction-bid-success-state');
        dialog.showModal();
        document.body.classList.add('auction-modal-open');
        window.setTimeout(function () { bidInput.focus(); }, 0);
    }
    async function openDetails(id, opener) {
        var item = auctions.concat(completedAuctions).find(function (auction) { return auction.id === id; });
        if (!item) return;
        try { item = normalizeAuction(await window.NostalgiaAPI.auctions.get(id)); } catch (_) { return; }
        var details = document.getElementById('auction-details-dialog');
        var now = Date.now();
        var start = item.startsAt ? window.NostalgiaTime.dateTime(item.startsAt) + ' · Jordan' : 'Already started';
        var end = item.endAt ? window.NostalgiaTime.dateTime(item.endAt) + ' · Jordan' : 'Not available';
        details.querySelector('[data-details-title]').textContent = item.title;
        details.querySelector('[data-details-copy]').textContent = item.description || 'No description provided.';
        details.querySelector('[data-details-meta]').textContent = item.category || 'Category not provided';
        details.querySelector('[data-details-start]').textContent = start;
        details.querySelector('[data-details-end]').textContent = end;
        details.querySelector('[data-details-seller]').textContent = item.seller || 'Nostalgia seller';
        details.querySelector('[data-details-condition]').textContent = item.condition || 'Not provided';
        details.querySelector('[data-details-material]').textContent = item.material || 'Not provided';
        details.querySelector('[data-details-location]').textContent = item.location || 'Not provided';
        details.querySelector('[data-details-starting]').textContent = (item.startingPrice != null ? item.startingPrice : item.price) + ' JD';
        details.querySelector('[data-details-current]').textContent = item.price + ' JD';
        details.querySelector('[data-details-participants]').textContent = item.participants + ' participants (' + item.bids + ' bids)';
        details.querySelector('[data-details-bids]').textContent = String(item.bids);
        var gallery = details.querySelector('[data-details-gallery]');
        gallery.replaceChildren();
        var photos = Array.isArray(item.images) && item.images.length ? item.images : (item.image ? [item.image] : []);
        photos.forEach(function (photo, index) {
            var image = document.createElement('img');
            image.alt = item.title + ' photo ' + (index + 1);
            image.src = photo.indexOf('data:image/') === 0 || /^https:\/\//i.test(photo) ? photo : '../assets/images/' + photo;
            gallery.appendChild(image);
        });
        gallery.hidden = photos.length === 0;
        details.querySelector('[data-details-bid]').hidden = item.state !== 'live' || now < (item.startsAt || 0);
        details.querySelector('[data-details-bid]').onclick = function () { details.close(); openBid(id, opener); };
        details.showModal();
    }
    function closeBid() {
        if (!dialog.open) return;
        dialog.close();
        document.body.classList.remove('auction-modal-open');
        if (returnFocus && document.contains(returnFocus)) returnFocus.focus();
    }
    document.addEventListener('click', async function (event) {
        var reminder = event.target.closest('[data-reminder]');
        if (reminder) {
            var reminderId = reminder.dataset.reminder;
            var enabled = reminders.indexOf(reminderId) === -1;
            reminder.disabled = true;
            try {
                await window.NostalgiaAPI.auctions.setReminder(reminderId, enabled);
                reminders = enabled ? reminders.concat([reminderId]) : reminders.filter(function (value) { return value !== reminderId; });
                reminder.setAttribute('aria-pressed', String(enabled));
                reminder.querySelector('span').textContent = enabled ? 'Reminder Set' : 'Remind Me';
            } catch (error) { if (!error || error.status !== 401) window.NostalgiaDialogs.alert(error.message || 'We couldn’t update your auction reminder. Please try again.', { title: 'Reminder not updated', tone: 'error' }); }
            finally { reminder.disabled = false; }
            return;
        }
        var opener = event.target.closest('[data-open-bid]');
        if (opener && !opener.disabled) { openBid(opener.dataset.openBid, opener); return; }
        var detailOpener = event.target.closest('[data-auction-details]');
        if (detailOpener) { openDetails(detailOpener.dataset.auctionDetails, detailOpener); return; }
        if (event.target.closest('[data-close-details]')) { document.getElementById('auction-details-dialog').close(); return; }
        if (event.target.closest('[data-close-bid]')) closeBid();
    });
    document.querySelectorAll('[data-auction-filter]').forEach(function (button) {
        button.addEventListener('click', function () {
            document.querySelectorAll('[data-auction-filter]').forEach(function (filter) {
                var selected = filter === button;
                filter.classList.toggle('is-active', selected);
                filter.setAttribute('aria-pressed', String(selected));
            });
            var filterValue = button.dataset.auctionFilter;
            document.querySelectorAll('[data-auction-section]').forEach(function (section) {
                var sectionType = section.dataset.auctionSection;
                section.hidden = filterValue !== 'all' && sectionType !== filterValue;
            });
            if (filterValue !== 'all') {
                var selectedSection = document.querySelector('[data-auction-section="' + filterValue + '"]');
                if (selectedSection) selectedSection.scrollIntoView({ block: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
            }
        });
    });
    document.querySelectorAll('[data-close-bid]').forEach(function (button) { button.addEventListener('click', closeBid); });
    dialog.addEventListener('click', function (event) { if (event.target === dialog) closeBid(); });
    dialog.addEventListener('close', function () { document.body.classList.remove('auction-modal-open'); });
    document.getElementById('auction-details-dialog').addEventListener('click', function (event) { if (event.target === event.currentTarget) event.currentTarget.close(); });
    dialog.addEventListener('keydown', function (event) {
        if (event.key !== 'Tab') return;
        var focusable = Array.prototype.slice.call(dialog.querySelectorAll('button:not([hidden]):not(:disabled), input:not([hidden]), [href], [tabindex]:not([tabindex="-1"])'));
        if (!focusable.length) return;
        var first = focusable[0], last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    });
    form.addEventListener('submit', async function (event) {
        event.preventDefault();
        if (!activeAuction || activeAuction.state !== 'live') return;
        var value = Number(bidInput.value), minimum = activeAuction.price + activeAuction.increment;
        if (!Number.isFinite(value) || value < minimum) {
            bidError.textContent = 'Your bid must be at least ' + minimum + ' JD.';
            bidInput.setAttribute('aria-invalid', 'true');
            bidInput.focus();
            return;
        }
        bidInput.removeAttribute('aria-invalid');
        if (!await window.NostalgiaDialogs.confirm('You’re about to place a bid of ' + value + ' JOD on “' + activeAuction.title + '”. Please check the amount before you continue.', { eyebrow: 'Live auction', title: 'Confirm your bid', confirmText: 'Place bid', cancelText: 'Review amount', tone: 'confirm' })) return;
        var submitBid = document.getElementById('auction-submit-bid');
        submitBid.disabled = true;
        var result;
        try { result = await window.NostalgiaAPI.auctions.bid(activeAuction.id, value); }
        catch (error) { if (!error || error.status !== 401) bidError.textContent = error.message || 'Your bid could not be submitted.'; submitBid.disabled = false; return; }
        activeAuction.price = Number(result.currentBid != null ? result.currentBid : result.price) || value;
        activeAuction.bids = Number(result.bidCount || result.bids) || activeAuction.bids + 1;
        activeAuction.participants = Number(result.participantCount || result.participants) || activeAuction.participants;
        activeAuction.userParticipating = Boolean(result.currentUserBid || result.userParticipating);
        activeAuction.userWinning = Boolean(result.currentUserWon || result.userWinning);
        document.querySelectorAll('[data-auction-price="' + activeAuction.id + '"]').forEach(function (node) {
            node.innerHTML = node.closest('.auction-featured-bid') ? value + ' <small>JD</small>' : value + (node.querySelector('small') ? ' <small>JD</small>' : ' JD');
        });
        document.querySelectorAll('[data-auction-bids="' + activeAuction.id + '"]').forEach(function (node) { node.textContent = activeAuction.bids; });
        document.querySelectorAll('[data-auction-participants="' + activeAuction.id + '"]').forEach(function (node) { node.textContent = activeAuction.participants; });
        document.querySelectorAll('[data-auction-status="' + activeAuction.id + '"]').forEach(function (node) { node.textContent = "You're winning"; });
        document.getElementById('auction-dialog-current').textContent = value + ' JD';
        document.getElementById('auction-dialog-minimum').textContent = (value + activeAuction.increment) + ' JD';
        document.getElementById('auction-success-amount').textContent = value + ' JD';
        document.getElementById('auction-bid-success').hidden = false;
        document.getElementById('auction-submit-bid').hidden = true;
        document.getElementById('auction-cancel-bid').textContent = 'Close';
        dialog.classList.add('auction-bid-success-state');
        submitBid.disabled = false;
    });
    window.setInterval(function () {
        var now = Date.now();
        if (now - lastTick < 900) return;
        lastTick = now;
        updateTimers();
    }, 1000);
    window.setInterval(function () { refreshAuctions().then(render).catch(function () {}); }, 30000);
    refreshAuctions().then(render).catch(function (error) { document.getElementById('auction-live-grid').textContent = error.message || 'Auctions could not be loaded.'; });
    window.addEventListener('nostalgia-auth-changed', function () { refreshAuctions().then(render).catch(function () {}); });
});




