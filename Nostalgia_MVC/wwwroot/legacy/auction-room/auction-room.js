/* The live auction room: one auction, its clock, its bids and the moment the gavel falls. */
document.addEventListener('DOMContentLoaded', function () {
    'use strict';
    var $ = function (id) { return document.getElementById(id); };
    var id = new URLSearchParams(window.location.search).get('auction');
    var room = $('room');
    var auction = null, clockOffset = 0, viewers = 0, seenBids = null, loading = null, again = false, closingPoll = null, soundOn = true, audio = null, lastCall = '', callTimer = null, finaleShown = false, lastTickSound = -1, allBids = false, leadTimer = null, knownClimb = null;
    var calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('reduce-motion');

    function arabic() { return document.documentElement.lang === 'ar'; }
    function money(value) { value = Number(value) || 0; return Number.isInteger(value) ? String(value) : value.toFixed(2); }
    function now() { return Date.now() + clockOffset; }
    function time(value) { return window.NostalgiaTime.parse(value); }
    function photoUrl(source) { return /^(data:image\/|https:\/\/|\/)/i.test(source || '') ? source : '../assets/images/' + (source || 'auction-hero-poster.jpg'); }
    function currentUser() { return window.NostalgiaAuth && window.NostalgiaAuth.getUser(); }
    function setText(node, value) { if (node.textContent !== value) node.textContent = value; }

    /* Sound is made on the spot, so there are no files to load. It is on unless the visitor turned it off before.
       Browsers stay silent until the first click or key on the page, so that first touch wakes it up. */
    try { soundOn = localStorage.getItem('nostalgia.auction.sound') !== 'off'; } catch (_) {}
    function wakeSound() {
        if (!soundOn) return;
        audio = audio || new (window.AudioContext || window.webkitAudioContext)();
        window.setTimeout(prepareStrike, 1500);
        if (audio.state !== 'running') audio.resume().then(showSound).catch(function () {});
    }
    function showSound() {
        $('room-sound').setAttribute('aria-pressed', String(soundOn));
        $('room-sound-text').textContent = soundOn ? 'Sound on' : 'Sound off';
    }
    document.addEventListener('pointerdown', wakeSound, true);
    document.addEventListener('keydown', wakeSound, true);
    if (navigator.userActivation && navigator.userActivation.hasBeenActive) wakeSound();
    showSound();
    function tone(frequency, length, volume, type, delay) {
        if (!soundOn || !audio || audio.state !== 'running') return;
        var start = audio.currentTime + (delay || 0), source = audio.createOscillator(), gain = audio.createGain();
        source.type = type || 'sine'; source.frequency.setValueAtTime(frequency, start);
        if (type === 'triangle') source.frequency.exponentialRampToValueAtTime(frequency / 3, start + length);
        gain.gain.setValueAtTime(volume, start); gain.gain.exponentialRampToValueAtTime(.0001, start + length);
        source.connect(gain).connect(audio.destination); source.start(start); source.stop(start + length);
    }
    /* Warm wood on wood: a rounded knock, the low notes the wood rings at, the small bounce, the hall around it and a faint golden ring at the end. */
    var strikeSound = null;
    function makeStrike() {
        var rate = audio.sampleRate, buffer = audio.createBuffer(2, Math.ceil(rate * 2.6), rate);
        var notes = [[146, .085, 1], [294, .06, .62], [523, .038, .3], [840, .022, .13], [1250, .013, .05]];
        for (var side = 0; side < 2; side++) {
            var data = buffer.getChannelData(side), dry = new Float32Array(data.length), peak = 0, soft = 0, i;
            [[0, 1, 1], [.165, .14, 1.05], [.245, .04, 1.09]].forEach(function (hit) {
                for (var n = Math.floor(hit[0] * rate), k = 0; k < rate * .4 && n + k < dry.length; k++) {
                    var t = k / rate, value = (Math.random() * 2 - 1) * Math.exp(-t / .004) * .07;
                    notes.forEach(function (note, index) { value += Math.sin(6.28318 * note[0] * hit[2] * (1 + side * .002 * index) * t) * Math.exp(-t / note[1]) * note[2] * Math.min(1, t * 450); });
                    dry[n + k] += value * hit[1];
                }
            });
            for (i = 0; i < data.length; i++) data[i] = dry[i];
            /* Echoes from the walls, each one later, weaker and duller */
            for (var echo = 0; echo < 46; echo++) {
                var late = .011 + Math.pow(echo / 46, 1.4) * .85 + Math.random() * .012, gain = .17 * Math.exp(-late / .24) * (Math.random() < .5 ? -1 : 1), start = Math.floor(late * rate), dull = Math.min(.3, .08 + (1 - late) * .22);
                for (i = 0, soft = 0; start + i < data.length; i++) { soft += (dry[i] - soft) * dull; data[start + i] += soft * gain; }
            }
            /* The ring: three quiet notes that open slowly after the knock and fade away */
            [[523.25, .05, .3], [783.99, .034, .38], [1046.5, .02, .46]].forEach(function (note) {
                for (var n = Math.floor(note[2] * rate), k = 0; n + k < data.length; k++) { var t = k / rate; data[n + k] += Math.sin(6.28318 * note[0] * (1 + side * .0015) * t) * Math.min(1, t * 14) * Math.exp(-t / .55) * note[1]; }
            });
            for (i = 0; i < data.length; i++) peak = Math.max(peak, Math.abs(data[i]));
            for (i = 0; i < data.length; i++) data[i] *= .5 / peak * Math.min(1, (data.length - i) / (rate * .2));
        }
        return buffer;
    }
    /* Made ahead of time, so the knock lands exactly when the gavel does. */
    function prepareStrike() { if (soundOn && audio && !strikeSound) strikeSound = makeStrike(); }
    function strike(delay) {
        if (!soundOn || !audio) return null;
        var source = audio.createBufferSource(); prepareStrike(); source.buffer = strikeSound;
        source.connect(audio.destination); source.start(audio.currentTime + delay); return source;
    }
    /* A light tap of the gavel for “once” and “twice”. */
    function tap() {
        if (!soundOn || !audio) return;
        var source = audio.createBufferSource(), quiet = audio.createGain(); prepareStrike(); source.buffer = strikeSound; quiet.gain.value = .32;
        source.connect(quiet); quiet.connect(audio.destination); source.start();
    }
    function chime() { tone(880, .5, .16); tone(1320, .6, .11, 'sine', .09); }
    $('room-sound').addEventListener('click', function () {
        soundOn = !soundOn;
        try { localStorage.setItem('nostalgia.auction.sound', soundOn ? 'on' : 'off'); } catch (_) {}
        if (soundOn) { wakeSound(); audio.resume().then(chime); }
        else if (audio) audio.suspend();
        showSound();
    });

    for (var i = 0; i < 22 && !calm; i++) {
        var speck = document.createElement('i');
        speck.style.cssText = 'left:' + Math.random() * 100 + '%;--s:' + (1.5 + Math.random() * 3) + 'px;--t:' + (12 + Math.random() * 14) + 's;--d:-' + Math.random() * 24 + 's;--x:' + (Math.random() * 160 - 80) + 'px';
        $('room-dust').appendChild(speck);
    }

    function call(text, seconds) {
        var node = $('room-call');
        node.textContent = text; node.classList.toggle('is-grand', Boolean(room.dataset.call)); node.classList.add('is-on');
        window.clearTimeout(callTimer);
        callTimer = window.setTimeout(function () { node.classList.remove('is-on'); }, (seconds || 3) * 1000);
    }
    function showError(error) {
        var node = $('room-error');
        node.hidden = !error;
        if (error) node.textContent = error.status === 401 ? 'Sign in to place a bid.' : error.status === 403 ? 'This account cannot place bids.' : error.message || 'Your bid could not be submitted.';
    }

    function load() {
        if (loading) { again = true; return loading; }
        loading = window.NostalgiaAPI.auctions.get(id).then(apply).catch(function (error) {
            if (auction && error.status !== 404) return;
            room.dataset.state = 'closed';
            $('room-layout').hidden = true; $('room-certificate').hidden = true;
            var message = $('room-message'); message.hidden = false;
            message.textContent = error.status === 404 ? 'This auction is not open right now.' : 'The room could not be opened. Please try again.';
        }).finally(function () { loading = null; if (again) { again = false; load(); } });
        return loading;
    }

    function phase() {
        if (!auction) return 'loading';
        if (auction.status === 'ended') return 'ended';
        if (time(auction.startsAt) > now()) return 'upcoming';
        return time(auction.endsAt) <= now() ? 'closing' : 'live';
    }

    function apply(next) {
        var before = auction, previousPhase = phase();
        auction = next;
        clockOffset = time(next.serverTime) - Date.now();
        $('room-message').hidden = true; $('room-layout').hidden = false;
        if (!before) renderItem();
        renderBids(); renderClimb(); followBids();
        if (before && next.currentBid !== before.currentBid) { countTo(before.currentBid, next.currentBid); chime(); }
        else if (!before) setText($('room-price'), money(next.currentBid));
        if (before && phase() === 'live' && time(next.endsAt) > time(before.endsAt)) { relight(); call('Extra time! Two more minutes', 4); }
        renderState();
        if (phase() === 'ended') {
            window.clearInterval(closingPoll); closingPoll = null;
            var firstVisitKey = 'nostalgia.auction.finale.' + id + '.' + (currentUser() ? currentUser().id : '');
            var witnessed = before && previousPhase !== 'ended';
            if (!finaleShown && (witnessed || (next.currentUserWon && !localStorage.getItem(firstVisitKey)))) finale();
            if (next.currentUserWon) try { localStorage.setItem(firstVisitKey, '1'); } catch (_) {}
        }
    }

    function renderItem() {
        document.title = auction.title + ' | Nostalgia';
        $('room-title').textContent = auction.title;
        $('room-category').textContent = auction.category || ''; $('room-condition').textContent = String(auction.itemCondition || '').replace(/-/g, ' ').replace(/\b[a-z]/g, function (letter) { return letter.toUpperCase(); });
        $('room-description').textContent = auction.description || '—';
        window.NostalgiaStory.load($('room-story'), auction.listingId);
        $('room-seller').textContent = auction.sellerName; $('room-material').textContent = auction.material || '—'; $('room-location').textContent = auction.location || '—';
        $('room-starting').textContent = money(auction.startingPrice);
        var photos = auction.images && auction.images.length ? auction.images : [auction.image], main = $('room-photo');
        main.onerror = function () { main.onerror = null; main.src = photoUrl(''); };
        main.src = photoUrl(photos[0]); main.alt = auction.title;
        if (photos.length < 2) return;
        startTurning(photos.map(photoUrl));
        photos.forEach(function (source, index) {
            var button = document.createElement('button'), image = document.createElement('img');
            button.type = 'button'; button.setAttribute('aria-label', 'Show photo ' + (index + 1)); button.setAttribute('aria-current', String(index === 0));
            image.src = photoUrl(source); image.alt = ''; button.appendChild(image);
            button.addEventListener('click', function () {
                turnTo(index); turnPause = Date.now() + 20000;
            });
            $('room-thumbs').appendChild(button);
        });
    }

    function renderBids() {
        var list = $('room-bids'), known = seenBids, bids = auction.bids || [], shown = allBids ? bids : bids.slice(0, 4);
        seenBids = new Set(bids.map(function (bid) { return bid.bidId; }));
        $('room-more').hidden = bids.length <= 4; setText($('room-more'), allBids ? 'Show fewer bids' : 'Show all bids'); $('room-more').setAttribute('aria-expanded', String(allBids));
        list.replaceChildren.apply(list, shown.map(function (bid) {
            var row = document.createElement('li'), badge = document.createElement('i'), who = document.createElement('span'), name = document.createElement('span'), when = document.createElement('small'), amount = document.createElement('strong'), value = document.createElement('span'), currency = document.createElement('span');
            row.classList.toggle('is-mine', bid.mine); row.classList.toggle('is-new', Boolean(known && !known.has(bid.bidId)));
            badge.textContent = String(bid.paddle); badge.setAttribute('aria-hidden', 'true'); badge.setAttribute('data-no-translate', '');
            if (bid.mine) name.textContent = 'You'; else { name.textContent = bid.bidder; name.setAttribute('data-no-translate', ''); }
            when.textContent = window.NostalgiaTime.time(bid.bidTime, { second: '2-digit' });
            value.textContent = money(bid.bidAmount); currency.textContent = 'JD';
            who.append(name, when); amount.append(value, ' ', currency); row.append(badge, who, amount);
            return row;
        }));
        $('room-no-bids').hidden = bids.length > 0;
    }

    $('room-more').addEventListener('click', function () { allBids = !allBids; renderBids(); });

    /* The line of the contest: every bid is a point that carries the paddle that raised it. */
    function climbPoints(width, height, pad) {
        var climb = auction.climb || [], low = climb.length === auction.bidCount ? auction.startingPrice : climb.length ? climb[0].amount : 0, high = climb.length ? climb[climb.length - 1].amount : 1;
        return climb.map(function (bid, index) {
            return { x: climb.length < 2 ? width / 2 : pad + (width - pad * 2) * index / (climb.length - 1), y: height - pad - (height - pad * 2) * (high > low ? (bid.amount - low) / (high - low) : 1), bid: bid };
        });
    }
    function climbPath(points) {
        return points.map(function (point, index) {
            if (!index) return 'M' + point.x.toFixed(1) + ' ' + point.y.toFixed(1);
            var before = points[index - 1], half = ((before.x + point.x) / 2).toFixed(1);
            return 'C' + half + ' ' + before.y.toFixed(1) + ' ' + half + ' ' + point.y.toFixed(1) + ' ' + point.x.toFixed(1) + ' ' + point.y.toFixed(1);
        }).join('');
    }
    function renderClimb() {
        var box = $('room-climb'), climb = auction.climb || [];
        box.hidden = climb.length < 2;
        if (box.hidden) return;
        var width = Math.max(240, box.clientWidth), height = box.clientHeight || 190, points = climbPoints(width, height, 24), path = climbPath(points), last = points[points.length - 1], roomy = width / points.length > 30;
        var isNew = box.dataset.last && box.dataset.last !== String(last.bid.bidId);
        if (box.dataset.last === String(last.bid.bidId) && box.dataset.width === String(width)) return;
        box.dataset.last = String(last.bid.bidId); box.dataset.width = String(width);
        box.innerHTML = '<svg viewBox="0 0 ' + width + ' ' + height + '" width="' + width + '" height="' + height + '"><defs><linearGradient id="climb-fill" x2="0" y2="1"><stop stop-color="#e6c98c" stop-opacity=".34"/><stop offset="1" stop-color="#e6c98c" stop-opacity="0"/></linearGradient><linearGradient id="climb-line"><stop stop-color="#94692a"/><stop offset="1" stop-color="#ffe9b8"/></linearGradient></defs>' +
            '<path class="climb-area" d="' + path + 'L' + last.x.toFixed(1) + ' ' + height + 'L' + points[0].x.toFixed(1) + ' ' + height + 'Z" fill="url(#climb-fill)"/><path class="climb-line" pathLength="1" d="' + path + '" stroke="url(#climb-line)"/>' +
            points.map(function (point) {
                var end = point === last, size = roomy || end ? 11 : 3.5;
                return '<g class="climb-point' + (point.bid.mine ? ' is-mine' : '') + (end ? ' is-last' : '') + '" transform="translate(' + point.x.toFixed(1) + ' ' + point.y.toFixed(1) + ')"><title>' + money(point.bid.amount) + ' JD</title>' + (end ? '<circle class="climb-ring" r="11"/>' : '') + '<circle r="' + size + '"/>' + (size > 5 ? '<text dy=".35em">' + Number(point.bid.paddle) + '</text>' : '') + '</g>';
            }).join('') + '</svg>';
        box.classList.toggle('is-new', Boolean(isNew)); box.style.setProperty('--from', String((points.length - 2) / (points.length - 1)));
    }
    window.addEventListener('resize', function () { if (auction) { renderClimb(); renderSeats(shownLead); } });

    /* The hall: one velvet chair for each bidder, seen from behind. The leading paddle stays raised. */
    var shownLead = 0;
    function leader() { var seat = (auction.seats || []).find(function (one) { return one.leads; }); return seat ? seat.number : 0; }
    function renderSeats(lead) {
        var box = $('room-seats'), count = window.innerWidth < 600 ? 5 : 7, middle = Math.floor(count / 2), admin = window.NostalgiaAuth && window.NostalgiaAuth.isAdmin(currentUser());
        shownLead = lead;
        while (box.children.length > count) box.lastChild.remove();
        while (box.children.length < count) {
            var made = document.createElement('div'); made.className = 'room-seat';
            made.innerHTML = '<span class="room-paddle"><b data-no-translate></b></span><i class="room-chair"></i><small></small>';
            box.appendChild(made);
        }
        var seats = auction.seats || [], mine = seats.find(function (seat) { return seat.mine; }), places = new Array(count).fill(null);
        var keepsPlace = Boolean(mine) || !auction.isOwner && !admin && phase() !== 'ended', free = count - (keepsPlace ? 1 : 0);
        var others = seats.filter(function (seat) { return !seat.mine; });
        if (others.length > free) {
            // The hall is full: those who bid last keep their chairs.
            var latest = (auction.climb || []).map(function (bid) { return bid.paddle; });
            others = others.sort(function (a, b) { return latest.lastIndexOf(b.number) - latest.lastIndexOf(a.number); }).slice(0, free).sort(function (a, b) { return a.number - b.number; });
        }
        if (keepsPlace) places[middle] = mine || { empty: true };
        var order = [middle]; for (var step = 1; step <= middle; step++) order.push(middle - step, middle + step);
        order.forEach(function (place) { if (!places[place] && others.length) places[place] = others.shift(); });
        places.forEach(function (seat, index) {
            var node = box.children[index], taken = Boolean(seat && !seat.empty), number = taken ? String(seat.number) : '';
            node.classList.toggle('is-taken', taken); node.classList.toggle('is-mine', Boolean(seat && (seat.mine || seat.empty)));
            node.classList.toggle('is-waiting', Boolean(seat && seat.empty)); node.classList.toggle('is-leading', taken && seat.number === lead);
            if (number) node.querySelector('b').textContent = number;
            var label = node.querySelector('small'); label.toggleAttribute('data-no-translate', taken && !seat.mine);
            setText(label, seat && seat.empty ? 'Your seat' : seat && seat.mine ? 'You' : number);
        });
    }
    function followBids() {
        var climb = auction.climb || [], fresh = knownClimb === null ? [] : climb.filter(function (bid) { return bid.bidId > knownClimb; });
        knownClimb = climb.length ? climb[climb.length - 1].bidId : 0;
        window.clearTimeout(leadTimer);
        // An automatic bid answers in the same moment, so the paddles go up one after the other.
        var turns = fresh.slice(-4).map(function (bid) { return bid.paddle; });
        if (calm || turns.length < 2) { renderSeats(leader()); return; }
        (function next() { renderSeats(turns.shift()); leadTimer = window.setTimeout(turns.length ? next : function () { renderSeats(leader()); }, 850); })();
    }

    /* The piece turns to its next picture by itself, and a brass lens shows its details. */
    var turnPhotos = [], turnAt = 0, turnPause = 0, turning = false, lens = $('room-lens'), frame = $('room-frame');
    function turnTo(index) {
        var main = $('room-photo'), source = turnPhotos[index];
        if (turning || index === turnAt || !source) return;
        turnAt = index;
        $('room-thumbs').querySelectorAll('button').forEach(function (other, place) { other.setAttribute('aria-current', String(place === index)); });
        if (calm || !frame.animate) { main.src = source; return; }
        turning = true; lens.classList.remove('is-on');
        var ready = new Image(); ready.src = source;
        ready.decode().catch(function () {}).then(function () {
            return frame.animate([{ transform: 'perspective(1500px) rotateY(0)', filter: 'brightness(1)' }, { transform: 'perspective(1500px) rotateY(90deg)', filter: 'brightness(.55)' }], { duration: 620, easing: 'cubic-bezier(.5, 0, .9, .6)' }).finished;
        }).then(function () {
            main.src = source;
            return frame.animate([{ transform: 'perspective(1500px) rotateY(-90deg)', filter: 'brightness(.55)' }, { transform: 'perspective(1500px) rotateY(0)', filter: 'brightness(1)' }], { duration: 760, easing: 'cubic-bezier(.1, .5, .3, 1)' }).finished;
        }).catch(function () {}).then(function () { turning = false; });
    }
    function startTurning(photos) {
        turnPhotos = photos; turnPause = Date.now() + 7000;
        if (calm) return;
        window.setInterval(function () {
            // It stands still while someone is looking closely, and in the last half minute.
            if (document.hidden || Date.now() < turnPause || room.dataset.call || !$('room-finale').hidden) return;
            turnPause = Date.now() + 7000; turnTo((turnAt + 1) % turnPhotos.length);
        }, 1000);
    }
    if (window.matchMedia('(hover: hover)').matches) {
        frame.addEventListener('pointermove', function (event) {
            var main = $('room-photo'), box = main.getBoundingClientRect(), x = event.clientX - box.left, y = event.clientY - box.top, inside = x > 0 && y > 0 && x < box.width && y < box.height;
            lens.classList.toggle('is-on', inside && !turning && main.naturalWidth > 0);
            if (!inside || turning) return;
            turnPause = Date.now() + 5000;
            var cover = Math.max(box.width / main.naturalWidth, box.height / main.naturalHeight), zoom = 2.3, w = main.naturalWidth * cover, h = main.naturalHeight * cover, half = lens.clientWidth / 2;
            var outer = frame.getBoundingClientRect(), glass = lens.firstElementChild;
            lens.style.left = event.clientX - outer.left + 'px'; lens.style.top = event.clientY - outer.top + 'px';
            var picture = 'url("' + main.src.replace(/"/g, '%22') + '")';
            if (glass.style.backgroundImage !== picture) glass.style.backgroundImage = picture;
            glass.style.backgroundSize = w * zoom + 'px ' + h * zoom + 'px';
            glass.style.backgroundPosition = half - (x + (w - box.width) / 2) * zoom + 'px ' + (half - (y + (h - box.height) / 2) * zoom) + 'px';
        });
        frame.addEventListener('pointerleave', function () { lens.classList.remove('is-on'); });
    }

    function relight() {
        delete room.dataset.call;
        room.classList.remove('is-relit'); void room.offsetWidth; room.classList.add('is-relit');
    }

    function countTo(from, to) {
        var node = $('room-price'), box = node.closest('.room-price'), start = performance.now(), target = to;
        box.classList.remove('is-bumped'); void box.offsetWidth; box.classList.add('is-bumped');
        window.setTimeout(function () { if (auction.currentBid === target) node.textContent = money(target); }, 750);
        if (calm) return;
        requestAnimationFrame(function step(stamp) {
            var part = Math.min(1, (stamp - start) / 650);
            if (auction.currentBid !== target) return;
            node.textContent = part < 1 ? String(Math.round(from + (to - from) * part)) : money(target);
            if (part < 1) requestAnimationFrame(step);
        });
    }

    function renderState() {
        var state = phase(), live = state === 'live', ended = state === 'ended', user = currentUser(), admin = window.NostalgiaAuth && window.NostalgiaAuth.isAdmin(user);
        room.dataset.state = state;
        $('room-live').hidden = !live;
        $('room-viewers').hidden = ended || viewers < 1; $('room-viewers').querySelector('b').textContent = String(viewers);
        $('room-bid-count').textContent = String(auction.bidCount); $('room-people').textContent = String(auction.participantCount);
        setText($('room-bids-word'), auction.bidCount === 1 ? 'bid' : 'bids'); setText($('room-people-word'), auction.participantCount === 1 ? 'bidder' : 'bidders');
        $('room-ends').textContent = window.NostalgiaTime.dateTime(auction.endsAt);
        setText($('room-price-label'), ended && auction.bidCount ? 'Final price' : auction.bidCount ? 'Current bid' : 'Starting bid');

        var standing = $('room-standing'), tone = '', text = '';
        if (auction.isOwner && !ended) text = 'This is your auction. Enjoy the show.';
        else if (admin && !ended) text = 'You are watching as the administrator.';
        else if (live && auction.userWinning) { tone = 'lead'; text = 'You are in the lead'; }
        else if (live && auction.currentUserBid) { tone = 'behind'; text = 'Someone passed you. Bid again?'; }
        standing.hidden = !text; if (standing.dataset.tone !== tone) standing.dataset.tone = tone; setText(standing, text);
        room.dataset.side = tone;
        $('room-answer').hidden = tone !== 'behind'; $('room-answer-amount').textContent = money(auction.currentBid + auction.minimumIncrement);

        $('room-bidding').hidden = !live || auction.isOwner || admin;
        if (live) {
            var step = auction.minimumIncrement, minimum = auction.currentBid + step, quick = $('room-quick');
            if (quick.dataset.price !== String(auction.currentBid)) {
                quick.dataset.price = String(auction.currentBid);
                quick.replaceChildren.apply(quick, [1, 2, 4].map(function (times) {
                    var button = document.createElement('button'), plus = document.createElement('b'), total = document.createElement('span');
                    button.type = 'button'; button.dataset.amount = String(auction.currentBid + step * times);
                    plus.textContent = '+' + money(step * times); total.textContent = money(auction.currentBid + step * times) + ' JD';
                    button.append(plus, total); return button;
                }));
            }
            $('room-amount').min = minimum; $('room-amount').placeholder = money(minimum);
            var maximum = auction.autoBidMaximum;
            $('room-auto').classList.toggle('is-on', maximum != null); $('room-auto-stop').hidden = maximum == null;
            setText($('room-auto-title'), maximum == null ? 'Automatic bid' : 'Bidding for you up to ' + money(maximum) + ' JD');
        }

        $('room-reminder').hidden = state !== 'upcoming' || auction.isOwner || admin;
        setText($('room-reminder'), auction.isWatching ? 'Reminder Set' : 'Remind Me');

        $('room-result').hidden = !ended;
        if (ended) {
            setText($('room-result-text'), auction.currentUserWon ? 'You won this piece. It is almost yours.' : !auction.bidCount ? 'The gavel rested. No bids this time.' : auction.winnerName ? 'Sold to ' + auction.winnerName + '.' : 'This auction has ended.');
            $('room-replay').hidden = !auction.winnerName;
            $('room-checkout').hidden = !auction.canCheckout; $('room-checkout').href = '../checkout-order-summary/checkout-order-summary.html?auction=' + encodeURIComponent(id);
            $('room-certificate').hidden = !auction.currentUserWon;
            if (auction.currentUserWon) drawCertificate();
        }
        if (!shownLead) renderSeats(leader());
        tick();
    }

    function tick() {
        if (!auction) return;
        var state = phase(), pad = function (value) { return String(value).padStart(2, '0'); };
        if (state !== room.dataset.state) { renderState(); return; }
        var target = state === 'upcoming' ? time(auction.startsAt) : time(auction.endsAt);
        var left = state === 'ended' ? 0 : Math.max(0, Math.ceil((target - now()) / 1000));
        var days = Math.floor(left / 86400), hours = Math.floor(left % 86400 / 3600), minutes = Math.floor(left % 3600 / 60), seconds = left % 60;
        setText($('room-time'), (days || hours ? pad(hours) + ':' : '') + pad(minutes) + ':' + pad(seconds));
        setText($('room-clock-days'), days ? days + (days === 1 ? ' day' : ' days') : '');
        setText($('room-clock-label'), state === 'ended' ? 'Auction ended' : state === 'upcoming' ? 'Opens in' : 'Time left');
        // The ring empties over the whole auction, then over the last hour, then over the last two minutes.
        var span = state === 'upcoming' ? 86400 : left <= 120 ? 120 : left <= 3600 ? 3600 : (time(auction.endsAt) - time(auction.startsAt)) / 1000;
        $('room-ring').style.strokeDashoffset = String(100 - 100 * Math.min(1, left / span));
        room.dataset.heat = state !== 'live' ? '' : left <= 120 ? 'hot' : left <= 3600 ? 'warm' : '';
        if (state === 'live' && left <= 10 && left !== lastTickSound) { lastTickSound = left; tone(1200, .05, .22, 'square'); }
        // The hall grows quiet: the lights go down in three steps until only the piece and the leading paddle are lit.
        var stage = state === 'closing' ? 'twice' : state !== 'live' || left > 30 ? '' : left <= 10 ? 'twice' : left <= 20 ? 'once' : 'hush';
        if ((room.dataset.call || '') !== stage) { if (stage) room.dataset.call = stage; else delete room.dataset.call; if (state === 'live' && (stage === 'once' || stage === 'twice')) tap(); }
        var announcement = state === 'closing' ? 'The gavel is rising…' : state === 'live' && left <= 10 ? 'Going twice…' : state === 'live' && left <= 20 ? 'Going once…' : '';
        if (announcement !== lastCall) { lastCall = announcement; if (announcement) call(announcement, 9); }
        if (state === 'closing' && !closingPoll) closingPoll = window.setInterval(load, 1500);
    }

    async function send(action, amount) {
        showError(null);
        var buttons = $('room-bidding').querySelectorAll('button');
        buttons.forEach(function (button) { button.disabled = true; });
        try {
            var result = await action();
            await load();
            if (amount && result && !result.userWinning) call('Someone answered right away', 3);
            return true;
        } catch (error) { showError(error); if (error.status !== 401) load(); return false; }
        finally { $('room-bidding').querySelectorAll('button').forEach(function (button) { button.disabled = false; }); }
    }
    async function bid(amount) {
        var minimum = auction.currentBid + auction.minimumIncrement;
        if (!Number.isFinite(amount) || amount < minimum) { showError({ message: 'Your bid must be at least ' + money(minimum) + ' JD.' }); return; }
        if (!currentUser()) { window.NostalgiaAuth.promptLogin('Sign in to place a bid or save an auction reminder.'); return; }
        if (!await window.NostalgiaDialogs.confirm('You’re about to place a bid of ' + money(amount) + ' JOD on “' + auction.title + '”. Please check the amount before you continue.', { eyebrow: 'Live auction', title: 'Confirm your bid', confirmText: 'Place bid', cancelText: 'Review amount', tone: 'confirm' })) return;
        if (await send(function () { return window.NostalgiaAPI.auctions.bid(id, amount); }, amount)) $('room-amount').value = '';
    }
    $('room-answer').addEventListener('click', function () { bid(auction.currentBid + auction.minimumIncrement); });
    $('room-quick').addEventListener('click', function (event) { var button = event.target.closest('button'); if (button) bid(Number(button.dataset.amount)); });
    $('room-custom').addEventListener('submit', function (event) { event.preventDefault(); bid($('room-amount').value === '' ? NaN : Number($('room-amount').value)); });
    $('room-auto-form').addEventListener('submit', async function (event) {
        event.preventDefault();
        var field = $('room-auto-amount'), maximum = Number(field.value);
        if (!field.value || !Number.isFinite(maximum)) { showError({ message: 'Enter the most you would pay.' }); field.focus(); return; }
        if (!currentUser()) { window.NostalgiaAuth.promptLogin('Sign in to place a bid or save an auction reminder.'); return; }
        if (!await window.NostalgiaDialogs.confirm('We will bid for you up to ' + money(maximum) + ' JOD. If you win, you agree to buy the item.', { eyebrow: 'Automatic bid', title: 'Start automatic bidding?', confirmText: 'Start', cancelText: 'Cancel', tone: 'confirm' })) return;
        if (await send(function () { return window.NostalgiaAPI.auctions.setAutoBid(id, maximum); }, maximum)) { field.value = ''; $('room-auto').open = false; }
    });
    $('room-auto-stop').addEventListener('click', function () { send(function () { return window.NostalgiaAPI.auctions.stopAutoBid(id); }); });
    $('room-reminder').addEventListener('click', async function () {
        this.disabled = true;
        try { await window.NostalgiaAPI.auctions.setReminder(id, !auction.isWatching); await load(); } catch (_) {}
        this.disabled = false;
    });

    /* The gavel falls */
    var returnFocus = null;
    function finale() {
        finaleShown = true;
        $('room-call').classList.remove('is-on');
        var box = $('room-finale'), sold = Boolean(auction.winnerName), mine = auction.currentUserWon;
        box.classList.toggle('is-quiet', !sold);
        $('room-finale-title').textContent = sold ? 'SOLD!' : 'No bids this time';
        $('room-finale-item').textContent = auction.title;
        $('room-finale-price').parentElement.hidden = !sold; $('room-finale-price').textContent = money(auction.currentBid);
        $('room-finale-who').textContent = mine ? 'Congratulations, it is yours!' : sold ? 'Sold to ' + auction.winnerName + '.' : 'This piece will wait for its next story.';
        $('room-finale-close').textContent = mine ? 'See my certificate' : 'Continue';
        returnFocus = document.activeElement;
        box.hidden = false; document.body.style.overflow = 'hidden'; $('room-finale-close').focus({ preventScroll: true });
        prepareStrike();
        swing(sold && !calm);
        if (sold) { ringing = strike(calm ? 0 : HIT); if (!calm) window.setTimeout(function () { if (!box.hidden) confetti(mine ? 190 : 80); }, HIT * 1000); }
    }
    /* The gavel is a row of rendered pictures, from resting on its block to fully raised. */
    var HIT = 1.42, FRAMES = 24, ringing = null, swingRun = 0, gavelSheet = new Image();
    gavelSheet.src = 'gavel.webp';
    function gavelFrame(time) {
        if (time < .15 || time > HIT + .26) return 0;
        if (time < 1) { var up = (time - .15) / .85; return (FRAMES - 1) * up * up * (3 - 2 * up); }
        if (time < HIT - .19) return FRAMES - 1;
        if (time < HIT) { var down = (time - HIT + .19) / .19; return (FRAMES - 1) * (1 - down * down); }
        var bounce = time - HIT;
        return bounce < .165 ? 2.6 * Math.sin(Math.PI * bounce / .165) : .9 * Math.sin(Math.PI * (bounce - .165) / .095);
    }
    function drawGavel(time) {
        var paint = $('room-gavel').getContext('2d'), blur = time > HIT - .19 && time < HIT ? 5 : 1;
        paint.clearRect(0, 0, 560, 420); paint.globalCompositeOperation = 'lighter'; paint.globalAlpha = 1 / blur;
        for (var step = 0; step < blur; step++) {
            var frame = Math.round(Math.max(0, gavelFrame(time - step * .0045)));
            paint.drawImage(gavelSheet, frame % 6 * 560, Math.floor(frame / 6) * 420, 560, 420, 0, 0, 560, 420);
        }
        paint.globalAlpha = 1;
    }
    function swing(moving) {
        var run = ++swingRun, began = performance.now();
        function step(now) {
            if (run !== swingRun || $('room-finale').hidden) return;
            var time = moving ? (now - began) / 1000 : 9;
            if (gavelSheet.complete && gavelSheet.naturalWidth) { drawGavel(time); if (time > HIT + .3) return; }
            else if (time > 12) return;
            requestAnimationFrame(step);
        }
        if (!moving && !gavelSheet.complete) gavelSheet.addEventListener('load', function () { drawGavel(9); }, { once: true });
        requestAnimationFrame(step);
    }
    function closeFinale() {
        if (ringing) { try { ringing.stop(); } catch (error) { /* already finished */ } ringing = null; }
        $('room-finale').hidden = true; document.body.style.overflow = '';
        if (auction.currentUserWon) $('room-certificate').scrollIntoView({ block: 'center', behavior: calm ? 'auto' : 'smooth' });
        else if (returnFocus && document.contains(returnFocus)) returnFocus.focus();
    }
    $('room-finale-close').addEventListener('click', closeFinale);
    $('room-replay').addEventListener('click', finale);
    document.addEventListener('keydown', function (event) {
        if ($('room-finale').hidden) return;
        if (event.key === 'Escape') closeFinale();
        if (event.key === 'Tab') { event.preventDefault(); $('room-finale-close').focus(); }
    });
    function confetti(count) {
        var canvas = $('room-confetti'), paint = canvas.getContext('2d'), width = canvas.width = canvas.offsetWidth, height = canvas.height = canvas.offsetHeight, colours = ['#f7e3b0', '#cfa557', '#fff6dc', '#9a3b2f', '#e5c9c4'], start = performance.now();
        var pieces = Array.from({ length: count }, function () {
            var angle = Math.random() * Math.PI * 2, speed = 4 + Math.random() * 13;
            return { x: width / 2, y: height * .42, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 7, size: 5 + Math.random() * 8, turn: Math.random() * 6, spin: Math.random() * .3 - .15, colour: colours[Math.floor(Math.random() * colours.length)] };
        });
        requestAnimationFrame(function frame(stamp) {
            var age = (stamp - start) / 1000;
            paint.clearRect(0, 0, width, height);
            if (age > 5.5 || $('room-finale').hidden) return;
            paint.globalAlpha = Math.max(0, Math.min(1, 5.5 - age));
            pieces.forEach(function (p) {
                p.vy += .19; p.vx *= .985; p.vy *= .985; p.x += p.vx; p.y += p.vy; p.turn += p.spin;
                paint.save(); paint.translate(p.x, p.y); paint.rotate(p.turn); paint.scale(1, Math.cos(p.turn * 2)); paint.fillStyle = p.colour; paint.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * .66); paint.restore();
            });
            requestAnimationFrame(frame);
        });
    }

    /* The certificate is a picture, so its words are written here in both languages. */
    var drawnFor = '';
    async function drawCertificate() {
        var ar = arabic(), user = currentUser(), name = user && user.name || auction.winnerName || '';
        if (drawnFor === ar + name) return;
        drawnFor = ar + name;
        var canvas = $('room-certificate-canvas'), p = canvas.getContext('2d'), W = canvas.width, H = canvas.height, key = drawnFor;
        var serif = ar ? '"Segoe UI", Tahoma, Arial, sans-serif' : '"Cormorant Garamond", Georgia, serif', body = ar ? serif : 'Inter, Arial, sans-serif';
        try { await Promise.all([document.fonts.load('80px "My Soul"', 'N'), document.fonts.load('600 60px "Cormorant Garamond"', 'ostalgia')]); } catch (_) {}
        var photo = new Image(); photo.crossOrigin = 'anonymous';
        await new Promise(function (done) { photo.onload = done; photo.onerror = done; photo.src = photoUrl((auction.images || [])[0] || auction.image); window.setTimeout(done, 4000); });
        if (key !== drawnFor) return;
        var paper = p.createLinearGradient(0, 0, W, H); paper.addColorStop(0, '#fffaf0'); paper.addColorStop(1, '#f3e6d2');
        var gold = p.createLinearGradient(0, 0, W, H); [[0, '#d9b566'], [.3, '#94692a'], [.55, '#efd595'], [1, '#94692a']].forEach(function (stop) { gold.addColorStop(stop[0], stop[1]); });
        p.direction = 'ltr'; p.fillStyle = paper; p.fillRect(0, 0, W, H);
        p.strokeStyle = gold; p.lineWidth = 16; p.strokeRect(34, 34, W - 68, H - 68); p.lineWidth = 3; p.strokeRect(62, 62, W - 124, H - 124);
        [[62, 62], [W - 62, 62], [62, H - 62], [W - 62, H - 62]].forEach(function (corner) { p.save(); p.translate(corner[0], corner[1]); p.rotate(Math.PI / 4); p.fillStyle = gold; p.fillRect(-17, -17, 34, 34); p.restore(); });
        // Photo in a gold frame, on the side where reading ends.
        var px = ar ? 120 : W - 640, py = 300, size = 520;
        p.fillStyle = gold; p.fillRect(px - 14, py - 14, size + 28, size + 28); p.fillStyle = '#38201b'; p.fillRect(px, py, size, size);
        if (photo.naturalWidth) { var crop = Math.min(photo.naturalWidth, photo.naturalHeight); p.drawImage(photo, (photo.naturalWidth - crop) / 2, (photo.naturalHeight - crop) / 2, crop, crop, px, py, size, size); }
        // Logo: always the same Latin wordmark.
        p.textAlign = 'left'; p.fillStyle = '#b3853c'; p.font = '96px "My Soul", cursive'; var letter = p.measureText('N').width; p.font = '600 70px "Cormorant Garamond", Georgia, serif'; var rest = p.measureText('ostalgia').width, x0 = (W - letter - rest) / 2;
        p.font = '96px "My Soul", cursive'; p.fillText('N', x0, 172); p.fillStyle = '#432421'; p.font = '600 70px "Cormorant Garamond", Georgia, serif'; p.fillText('ostalgia', x0 + letter, 166);
        p.direction = ar ? 'rtl' : 'ltr'; p.textAlign = 'start';
        var x = ar ? W - 120 : 120, room = 780;
        function line(text, y, font, size, colour, lines) {
            do { p.font = font.replace('$', size); size -= 2; } while (size > 24 && p.measureText(text).width > room * (lines || 1) * .92);
            p.fillStyle = colour; var words = text.split(' '), row = '', height = size * 1.25, used = 0;
            words.forEach(function (word) { if (row && p.measureText(row + ' ' + word).width > room && used < (lines || 1) - 1) { p.fillText(row, x, y); y += height; row = word; used++; } else row = row ? row + ' ' + word : word; });
            p.fillText(row, x, y, room); return y;
        }
        line(ar ? 'شهادة فوز بالمزاد' : 'Certificate of Winning', 345, '600 $px ' + serif, ar ? 66 : 76, '#432421');
        line(ar ? 'تشهد نوستالجيا أن هذه القطعة صارت من نصيب' : 'Nostalgia certifies that this piece now belongs to', 425, '400 $px ' + body, 29, '#6a5d59');
        line(name, 520, '600 $px ' + serif, 74, '#94692a');
        p.fillStyle = gold; p.fillRect(ar ? x - 420 : x, 552, 420, 3);
        var y = line(auction.title, 625, '600 $px ' + serif, 46, '#432421', 2);
        var closed = window.NostalgiaTime.date(auction.closedAt || auction.endsAt, { month: 'long' });
        line((ar ? 'السعر النهائي: ' : 'Final price: ') + money(auction.currentBid) + (ar ? ' دينار' : ' JD'), y + 70, '600 $px ' + body, 32, '#432421');
        line((ar ? 'التاريخ: ' : 'Date: ') + closed, y + 118, '400 $px ' + body, 28, '#6a5d59');
        line((ar ? 'رقم المزاد: ' : 'Auction number: ') + auction.auctionId, y + 162, '400 $px ' + body, 28, '#6a5d59');
        var points = climbPoints(700, 96, 12);
        if (points.length > 1) {
            // The line of the contest, as it climbed to the winning bid.
            p.save(); p.direction = 'ltr'; p.translate(ar ? x - 700 : x, y + 182); p.strokeStyle = gold; p.lineWidth = 5; p.lineCap = 'round'; p.stroke(new Path2D(climbPath(points)));
            points.forEach(function (point, index) { var end = index === points.length - 1; p.beginPath(); p.arc(point.x, point.y, end ? 10 : 6, 0, Math.PI * 2); p.fillStyle = end ? '#7d2329' : '#b3853c'; p.fill(); });
            p.restore();
        }
        p.textAlign = 'center'; p.font = (ar ? '400 30px ' : 'italic 500 36px ') + serif; p.fillStyle = '#8a6424'; p.fillText(ar ? 'حكاية قديمة، وفصل جديد معك.' : 'An old story, and a new chapter with you.', W / 2, H - 125);
        // Wax seal
        p.save(); p.translate(ar ? px + size - 12 : px + 12, py + size - 6); p.beginPath();
        for (var a = 0; a <= 72; a++) { var r = 84 + (a % 2 ? 7 : -3), t = a / 72 * Math.PI * 2; p.lineTo(Math.cos(t) * r, Math.sin(t) * r); }
        p.shadowColor = 'rgba(0,0,0,.4)'; p.shadowBlur = 18; p.shadowOffsetY = 7; p.fillStyle = '#7d2329'; p.fill(); p.shadowColor = 'transparent';
        p.beginPath(); p.arc(0, 0, 65, 0, Math.PI * 2); p.lineWidth = 4; p.strokeStyle = '#b4565a'; p.stroke(); p.direction = 'ltr'; p.font = '92px "My Soul", cursive'; p.fillStyle = '#f3d9a4'; p.textBaseline = 'middle'; p.fillText('N', 0, 4); p.restore();
        canvas.setAttribute('aria-label', (ar ? 'شهادة فوز باسم ' : 'Winning certificate for ') + name + ', ' + auction.title);
    }
    $('room-certificate-save').addEventListener('click', function () {
        try {
            $('room-certificate-canvas').toBlob(function (blob) {
                var link = document.createElement('a'); link.href = URL.createObjectURL(blob); link.download = 'nostalgia-certificate-' + id + '.png'; link.click();
                window.setTimeout(function () { URL.revokeObjectURL(link.href); }, 5000);
            }, 'image/png');
        } catch (_) { window.NostalgiaDialogs.alert('The picture could not be saved.', { title: 'Certificate', tone: 'error' }); }
    });

    if (!/^\d+$/.test(id || '')) { room.dataset.state = 'closed'; $('room-message').textContent = 'Choose an auction to enter its room.'; return; }
    Promise.resolve(window.NostalgiaAuth.ready).then(load).then(function () {
        window.NostalgiaAPI.auctions.live(id, load, function (count) { viewers = count; if (auction) renderState(); });
    });
    window.setInterval(tick, 500);
    window.setInterval(function () { if (!document.hidden && phase() !== 'ended') load(); }, 30000);
    window.addEventListener('nostalgia-auth-updated', function () { if (auction) load(); });
    new MutationObserver(function () { if (auction) { seenBids = null; renderBids(); renderState(); renderSeats(shownLead); } }).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
});
