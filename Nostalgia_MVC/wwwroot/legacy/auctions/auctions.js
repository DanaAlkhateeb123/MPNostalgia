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
        // Only the four that ended last are shown.
        completedAuctions = mapped.filter(function (item) { return item.state === 'ended'; })
            .sort(function (a, b) { return b.endAt - a.endAt; }).slice(0, 4);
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
        var source = item.image && /^(data:image\/|https:\/\/|\/api\/)/i.test(item.image) ? item.image : '../assets/images/' + (item.image || '');
        return '<div class="auction-image-frame ' + extraClass + '" data-art="' + (item.art || 'listing') + '"><img src="' + escapeHtml(source) + '" alt="' + escapeHtml(item.title) + '" loading="lazy"><span class="auction-image-fallback" aria-hidden="true"><span class="auction-fallback-mark">N</span><small>' + escapeHtml(item.category) + '</small></span></div>';
    }
    function roomUrl(item) { return '../auction-room/auction-room.html?auction=' + encodeURIComponent(item.id); }
    function photoLink(item, extraClass) { return '<a class="auction-photo-link" href="' + roomUrl(item) + '" tabindex="-1" aria-hidden="true">' + imageMarkup(item, extraClass) + '</a>'; }
    function timeMarkup(id, additionalClass) { return '<span class="auction-timer ' + (additionalClass || '') + '" data-auction-timer="' + id + '" aria-label="Time remaining">' + icon('clock') + '<span>—</span></span>'; }
    function liveCard(item, index) {
        return '<article class="auction-card" data-auction-card="' + item.id + '" data-reveal="up" style="--reveal-delay:' + (index * 65) + 'ms">' +
            photoLink(item, 'auction-card-image') + '<span class="auction-live-badge"><i></i> Live</span>' +
            '<div class="auction-card-body"><div class="auction-card-kicker"><span class="auction-card-category">' + escapeHtml(item.category) + '</span><span>' + escapeHtml(item.condition) + '</span></div>' +
            '<h3 class="auction-card-title">' + escapeHtml(item.title) + '</h3><div class="auction-card-divider"></div>' +
            '<div class="auction-card-bid-row"><div><span class="auction-card-bid-label">Current bid</span><strong class="auction-card-bid" data-auction-price="' + item.id + '">' + item.price + ' <small>JD</small></strong>' +
            '<div class="auction-card-activity"><span>' + icon('arrow-right') + '<b data-auction-bids="' + item.id + '">' + item.bids + '</b> ' + (item.bids === 1 ? 'bid' : 'bids') + '</span><span>' + icon('users') + '<b data-auction-participants="' + item.id + '">' + item.participants + '</b> people</span></div></div></div>' +
            '<div class="auction-card-timer-row">' + timeMarkup(item.id) + '<span class="auction-card-status" data-auction-status="' + item.id + '"></span></div>' +
            '<div class="auction-card-actions"><a class="auction-button auction-button-secondary auction-card-action" href="' + roomUrl(item) + '">Enter the room</a><button class="auction-button auction-button-primary auction-card-action" type="button" data-open-bid="' + item.id + '">Place a Bid</button></div></div></article>';
    }
    function compactCard(item) {
        return '<article class="auction-compact-card" data-auction-card="' + item.id + '">' + photoLink(item, 'auction-compact-image') +
            '<div class="auction-compact-copy"><h3>' + escapeHtml(item.title) + '</h3><p>Current bid <span class="auction-compact-price" data-auction-price="' + item.id + '">' + item.price + ' JD</span></p>' +
            '<p class="auction-compact-meta"><span><b data-auction-bids="' + item.id + '">' + item.bids + '</b> bids</span><span>' + escapeHtml(item.category) + '</span></p><div class="auction-compact-timer">' + timeMarkup(item.id) + '</div></div>' +
            '<div class="auction-compact-actions"><a class="auction-icon-link" href="' + roomUrl(item) + '" aria-label="Enter the room">' + icon('arrow-right') + '</a></div></article>';
    }
    function upcomingCard(item, index) {
        return '<article class="auction-card" data-auction-card="' + item.id + '" data-reveal="up" style="--reveal-delay:' + (index * 65) + 'ms">' +
            photoLink(item, 'auction-card-image') + '<div class="auction-card-body"><div class="auction-card-kicker"><span class="auction-card-category">' + escapeHtml(item.category) + '</span><span>' + escapeHtml(item.condition) + '</span></div>' +
            '<h3 class="auction-card-title">' + escapeHtml(item.title) + '</h3><div class="auction-card-bid-row"><div><span class="auction-card-bid-label" data-start-label="' + item.id + '">Starting bid</span><strong class="auction-card-bid" data-auction-price="' + item.id + '">' + item.price + ' <small>JD</small></strong></div></div>' +
            '<p class="auction-start-date" data-auction-start="' + item.id + '">' + icon('clock') + '<span>Starts in —</span></p>' +
            '<div class="auction-card-actions"><a class="auction-button auction-button-secondary auction-card-action" href="' + roomUrl(item) + '">Enter the room</a><button class="auction-button auction-button-secondary auction-card-action auction-reminder" type="button" data-reminder="' + item.id + '" aria-pressed="' + String(reminders.indexOf(item.id) !== -1) + '">' + icon('bell') + '<span>' + (reminders.indexOf(item.id) !== -1 ? 'Reminder Set' : 'Remind Me') + '</span></button></div>' +
            '<button class="auction-button auction-button-primary auction-card-action" type="button" data-open-bid="' + item.id + '" hidden disabled>Place a Bid</button></div></article>';
    }
    function completedCard(item, index) {
        return '<article class="auction-card" data-reveal="soft" style="--reveal-delay:' + (index * 65) + 'ms">' + photoLink(item, 'auction-card-image') +
            '<div class="auction-card-body"><div class="auction-card-kicker"><span class="auction-card-category">' + escapeHtml(item.category) + '</span><span class="auction-sold-badge">' + icon('check') + (item.bids ? ' Ended' : ' No bids') + '</span></div>' +
            '<h3 class="auction-card-title">' + escapeHtml(item.title) + '</h3><div class="auction-card-divider"></div><div class="auction-card-bid-row"><div><span class="auction-card-bid-label">' + (item.bids ? 'Final price' : 'Starting bid') + '</span><strong class="auction-card-bid">' + item.price + ' <small>JD</small></strong></div><span class="auction-card-activity"><b>' + item.bids + '</b> bids</span></div>' + (item.won ? '<div class="auction-card-actions"><a class="auction-button auction-button-primary auction-card-action" href="../auction-room/auction-room.html?auction=' + encodeURIComponent(item.id) + '">See my certificate</a></div>' : '<div class="auction-card-actions"><a class="auction-button auction-button-secondary auction-card-action" href="' + roomUrl(item) + '">See the result</a></div>') + '</div></article>';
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
        var upcomingCount = document.querySelector('#auction-upcoming-title .auction-count-badge');
        var completedCount = document.querySelector('#auction-completed-title .auction-count-badge');
        var completedTotal = completedAuctions.length;
        if (upcomingCount) upcomingCount.textContent = upcoming.length + (upcoming.length === 1 ? ' upcoming auction' : ' upcoming auctions');
        if (completedCount) completedCount.textContent = completedTotal + ' recently completed';
        document.getElementById('auction-upcoming-grid').innerHTML = upcoming.map(upcomingCard).join('');
        document.getElementById('auction-completed-grid').innerHTML = completedAuctions.map(completedCard).join('');
        document.querySelectorAll('.auction-image-frame > img').forEach(function (image) {
            image.addEventListener('error', function () { image.closest('.auction-image-frame').classList.add('auction-image-missing'); }, { once: true });
            if (image.complete && image.naturalWidth === 0) image.closest('.auction-image-frame').classList.add('auction-image-missing');
        });
        renderSpotlight(live[0]);
        renderStageNow(live[0]);
        [['live', live], ['ending', ending], ['upcoming', upcoming], ['completed', completedAuctions]].forEach(function (group) {
            var empty = document.querySelector('[data-auction-empty="' + group[0] + '"]');
            if (empty) empty.hidden = group[1].length > 0;
        });
        updateTimers();
    }
    // The same auction is named in the hero, one click away from its room.
    function renderStageNow(item) {
        var link = document.getElementById('stage-now');
        link.hidden = !item;
        if (!item) return;
        link.href = roomUrl(item);
        link.innerHTML = '<i aria-hidden="true"></i><span>On stage now</span><b data-no-translate>' + escapeHtml(item.title) + '</b><strong data-auction-price="' + item.id + '">' + item.price + ' JD</strong>';
    }
    // The auction that ends first takes the stage at the top of the page.
    function renderSpotlight(item) {
        var stage = document.getElementById('auction-spotlight');
        stage.hidden = !item;
        if (!item) { stage.replaceChildren(); return; }
        stage.innerHTML = '<i class="auction-spot-beam" aria-hidden="true"></i><div class="auction-spot-photo">' + photoLink(item, 'auction-spot-image') + '</div>' +
            '<div class="auction-spot-copy"><span class="auction-spot-live"><i></i> <span>On stage now</span></span><h2 data-no-translate>' + escapeHtml(item.title) + '</h2>' +
            '<div class="auction-spot-numbers"><div><small>Current bid</small><strong data-auction-price="' + item.id + '">' + item.price + ' <small>JD</small></strong></div><div><small>Time left</small>' + timeMarkup(item.id) + '</div></div>' +
            '<a class="auction-button auction-spot-enter" href="' + roomUrl(item) + '">Enter the room</a></div>';
    }
    // A new bid updates the numbers in place; the page is only rebuilt when an auction opens, ends or appears.
    function shape(list) { return list.map(function (item) { return item.id + item.state + item.group + item.won; }).join('|'); }
    async function update() {
        var before = shape(auctions) + '#' + shape(completedAuctions), prices = {};
        auctions.forEach(function (item) { prices[item.id] = item.price; });
        await refreshAuctions();
        if (before !== shape(auctions) + '#' + shape(completedAuctions)) { render(); return; }
        auctions.forEach(function (item) {
            document.querySelectorAll('[data-auction-bids="' + item.id + '"]').forEach(function (node) { node.textContent = item.bids; });
            document.querySelectorAll('[data-auction-participants="' + item.id + '"]').forEach(function (node) { node.textContent = item.participants; });
            if (prices[item.id] !== item.price) showPrice(item);
            if (activeAuction && activeAuction.id === item.id) { activeAuction = item; if (dialog.open && !dialog.classList.contains('auction-bid-success-state')) fillBidPrices(); }
        });
        updateTimers();
    }
    function showPrice(item) {
        document.querySelectorAll('[data-auction-price="' + item.id + '"]').forEach(function (node) {
            node.innerHTML = item.price + (node.querySelector('small') ? ' <small>JD</small>' : ' JD');
            node.classList.remove('is-bumped'); void node.offsetWidth; node.classList.add('is-bumped');
        });
    }
    function fillBidPrices() {
        var item = activeAuction, step = item.increment, quick = document.getElementById('auction-quick');
        document.getElementById('auction-dialog-current').textContent = item.price + ' JD';
        document.getElementById('auction-dialog-minimum').textContent = (item.price + step) + ' JD';
        bidInput.min = item.price + step;
        bidInput.placeholder = String(item.price + step);
        quick.innerHTML = [1, 2, 4].map(function (times) { return '<button type="button" data-quick="' + (item.price + step * times) + '" data-no-translate>+' + step * times + '</button>'; }).join('');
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
                item.state = 'ended'; stateChanged = true; window.setTimeout(function () { refreshAuctions().then(render).catch(function () {}); }, 3500);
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
            if (status) {
                var standing = item.state !== 'live' ? '' : item.userWinning ? "You're winning" : item.userParticipating ? 'Someone passed you' : '';
                if (status.textContent !== standing) status.textContent = standing;
                status.classList.toggle('is-behind', standing === 'Someone passed you');
            }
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
        fillBidPrices();
        bidInput.value = '';
        bidError.textContent = '';
        document.getElementById('auction-bid-success').hidden = true;
        document.getElementById('auction-submit-bid').hidden = false;
        document.getElementById('auction-cancel-bid').textContent = 'Cancel';
        dialog.classList.remove('auction-bid-success-state');
        dialog.showModal();
        document.body.classList.add('auction-modal-open');
        window.setTimeout(function () { bidInput.focus(); }, 0);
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
        if (event.target.closest('[data-close-bid]')) closeBid();
    });
    // "Explore Live Auctions" also works while another filter hides the live section.
    document.querySelectorAll('a[href$="#auction-live"]').forEach(function (link) {
        link.addEventListener('click', function () {
            if (document.getElementById('auction-live').hidden) document.querySelector('[data-auction-filter="all"]').click();
        });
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
    dialog.addEventListener('keydown', function (event) {
        if (event.key !== 'Tab') return;
        var focusable = Array.prototype.slice.call(dialog.querySelectorAll('button:not([hidden]):not(:disabled), input:not([hidden]), [href], [tabindex]:not([tabindex="-1"])'));
        if (!focusable.length) return;
        var first = focusable[0], last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    });
    document.getElementById('auction-quick').addEventListener('click', function (event) {
        var choice = event.target.closest('[data-quick]');
        if (choice) { bidInput.value = choice.dataset.quick; bidError.textContent = ''; bidInput.focus(); }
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
        submitBid.disabled = false;
        await update().catch(function () {});
        if (!result.userWinning) { bidError.textContent = 'An automatic bid answered right away. You can bid again.'; fillBidPrices(); bidInput.value = ''; return; }
        document.getElementById('auction-success-amount').textContent = value + ' JD';
        document.getElementById('auction-bid-success').hidden = false;
        document.getElementById('auction-submit-bid').hidden = true;
        document.getElementById('auction-cancel-bid').textContent = 'Close';
        dialog.classList.add('auction-bid-success-state');
    });
    window.setInterval(function () {
        var now = Date.now();
        if (now - lastTick < 900) return;
        lastTick = now;
        updateTimers();
    }, 1000);
    window.setInterval(function () { if (!document.hidden) update().catch(function () {}); }, 30000);
    window.NostalgiaAPI.auctions.live(0, function () { update().catch(function () {}); });
    refreshAuctions().then(render).catch(function (error) { document.getElementById('auction-live-grid').textContent = error.message || 'Auctions could not be loaded.'; });
    // Administrators watch auctions; they cannot bid or set reminders, so those buttons are hidden for them.
    function showForAccount() {
        var auth = window.NostalgiaAuth;
        document.body.classList.toggle('auctions-watch-only', Boolean(auth && auth.isAdmin(auth.getUser())));
    }
    if (window.NostalgiaAuth) window.NostalgiaAuth.ready.then(showForAccount);
    window.addEventListener('nostalgia-auth-changed', showForAccount);
    window.addEventListener('nostalgia-auth-changed', function () { refreshAuctions().then(render).catch(function () {}); });
});




