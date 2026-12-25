/* Members' reviews as a pile of postcards: they drop on the table one by one, and the top one can be sent to the back. */
(function () {
    'use strict';
    var desk = document.getElementById('member-reviews');
    if (!desk || !window.NostalgiaAPI) return;
    var turn = document.querySelector('.letters-turn'), count = turn.querySelector('span');
    var calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    var pile = [], total = 0, busy = false;

    function make(tag, name, text) {
        var node = document.createElement(tag);
        if (name) node.className = name;
        if (text) node.textContent = text;
        return node;
    }
    // A person's own words stay in their language and direction.
    function own(node) {
        node.setAttribute('data-no-translate', '');
        node.dir = 'auto';
        node.lang = /[\u0600-\u06ff]/.test(node.textContent) ? 'ar' : 'en';
        return node;
    }

    // Every word is a piece of its own, so the pen can go over them in order.
    function pen(node) {
        var parts = node.textContent.split(/(\s+)/);
        node.replaceChildren.apply(node, parts.filter(Boolean).map(function (part) {
            return /^\s+$/.test(part) ? document.createTextNode(' ') : make('span', 'pen', part);
        }));
        return node;
    }
    // Writes the top letter in front of the reader: the words, then the name, then the stars.
    function write(card, wait) {
        if (calm || !card) return;
        card.classList.remove('is-blank');
        (card.strokes || []).forEach(function (stroke) { stroke.cancel(); });
        var marks = Array.from(card.querySelectorAll('.pen')), at = wait || 0;
        var letters = marks.reduce(function (sum, mark) { return sum + mark.textContent.length; }, 0);
        var pace = Math.min(34, 5200 / Math.max(1, letters));
        card.strokes = marks.map(function (mark) {
            var arabic = /[\u0600-\u06ff]/.test(mark.textContent), time = Math.max(70, mark.textContent.length * pace);
            if (mark.closest('.letter-from') && !mark.previousSibling) at += 260;
            var stroke = mark.animate([{ clipPath: arabic ? 'inset(-40% -10% -40% 110%)' : 'inset(-40% 110% -40% -10%)' }, { clipPath: 'inset(-40% -10% -40% -10%)' }],
                { duration: time, delay: at, easing: 'linear', fill: 'backwards' });
            // A short rest after a full stop, as a hand would take
            at += time + (/[.!?؟،,]$/.test(mark.textContent) ? 150 : 24);
            return stroke;
        });
        var stars = card.querySelector('.letter-stars');
        if (stars) card.strokes.push(stars.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 400, delay: at + 120, fill: 'backwards' }));
    }

    function postmark(date) {
        var month = date.toLocaleDateString('en-GB', { month: 'short' }).toUpperCase();
        var box = make('span');
        box.innerHTML = '<svg class="letter-mark" viewBox="0 0 104 78" aria-hidden="true" data-no-translate><filter id="letter-ink" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency=".55" numOctaves="2" seed="4" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="1.6" result="d"/><feTurbulence type="fractalNoise" baseFrequency=".09" numOctaves="3" seed="9"/><feColorMatrix values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 3 0 0 -.55"/><feComposite in="d" operator="in"/></filter><g filter="url(#letter-ink)"><g fill="none" stroke="currentColor"><circle cx="38" cy="39" r="35" stroke-width="1.6"/><circle cx="38" cy="39" r="30.5" stroke-width=".8"/><path stroke-width="1.3" d="M75 25q7-5 14 0t14 0M77 34q7-5 14 0t14 0M77 43q7-5 14 0t14 0M75 52q7-5 14 0t14 0"/></g><g fill="currentColor"><text x="38" y="26" font-size="9.5" letter-spacing=".5">NOSTALGIA</text><text x="38" y="46" font-size="20">' + date.getDate() + ' ' + month + '</text><text x="38" y="59" font-size="11" letter-spacing="1">' + date.getFullYear() + '</text></g></g></svg>';
        return box.firstChild;
    }

    function letter(review) {
        var card = make('figure', 'letter'), words = make('div', 'letter-words'), side = make('figcaption', 'letter-side');
        var quote = make('blockquote', '', review.text);
        words.append(review.author ? pen(own(quote)) : quote);
        var stamp = make('span', 'letter-stamp');
        stamp.setAttribute('aria-hidden', 'true');
        stamp.setAttribute('data-no-translate', '');
        var print = make('img');
        print.src = '/legacy/home/assets/stamp.jpg?v=1';
        print.alt = '';
        print.draggable = false;
        stamp.append(print);
        var gum = make('span', 'letter-gum'); // carries the shadow, which the cut edge would clip
        gum.append(stamp);
        // The stamp is laid out on its own, so the lines below it stay plain rows.
        var corner = make('div');
        corner.append(gum);
        var date = new Date(review.createdAt || NaN);
        if (!isNaN(date)) corner.append(postmark(date));
        side.append(corner);
        if (review.author) {
            side.append(pen(own(make('span', 'letter-from', review.author))));
            var rating = Math.max(0, Math.min(5, Math.round(Number(review.rating) || 0)));
            var stars = make('span', 'letter-stars', '★'.repeat(rating) + '☆'.repeat(5 - rating));
            stars.setAttribute('role', 'img');
            stars.setAttribute('aria-label', rating + ' / 5');
            side.append(stars);
        }
        card.append(words, side);
        return card;
    }

    function place() {
        pile.forEach(function (card, i) {
            card.dataset.depth = Math.min(i, 3);
            card.setAttribute('aria-hidden', String(i > 0));
            // Only the letter on top is written; the ones below wait for their turn.
            if (i > 0 && !calm) card.classList.add('is-blank');
        });
        if (pile.length) count.textContent = (pile[0].number + 1) + ' / ' + total;
    }

    // The top letter slides off to one side and goes under the pile.
    function send(side) {
        if (busy || pile.length < 2) return;
        var card = pile[0], from = getComputedStyle(card);
        var start = { translate: from.translate === 'none' ? '0 0' : from.translate, rotate: from.rotate };
        function under() { pile.push(pile.shift()); card.style.translate = card.style.rotate = ''; place(); write(pile[0], 120); }
        if (calm) { under(); return; }
        busy = true;
        var away = { translate: side * 74 + '% -4%', rotate: side * 11 + 'deg' };
        card.animate([start, away], { duration: 330, easing: 'cubic-bezier(.3, 0, .6, 1)' }).finished.catch(function () {}).then(function () {
            under();
            card.animate([away, {}], { duration: 420, easing: 'cubic-bezier(.2, .8, .2, 1)' });
            busy = false;
        });
    }
    // Back: the last letter comes out from under the pile and lies on top.
    function bring() {
        if (busy || pile.length < 2) return;
        var card = pile[pile.length - 1], away = { translate: '-74% -4%', rotate: '-11deg' };
        function over() { pile.unshift(pile.pop()); place(); write(pile[0], 380); }
        if (calm) { over(); return; }
        busy = true;
        card.animate([{}, away], { duration: 330, easing: 'cubic-bezier(.3, 0, .6, 1)' }).finished.catch(function () {}).then(function () {
            over();
            card.animate([away, {}], { duration: 420, easing: 'cubic-bezier(.2, .8, .2, 1)' });
            busy = false;
        });
    }

    function hold() {
        var startX = 0, moved = 0, card = null, pointer = null;
        desk.addEventListener('pointerdown', function (event) {
            if (event.button || busy || pile.length < 2 || !event.target.closest('.letter')) return;
            card = pile[0]; startX = event.clientX; moved = 0; pointer = event.pointerId;
        });
        desk.addEventListener('pointermove', function (event) {
            if (!card || event.pointerId !== pointer) return;
            moved = event.clientX - startX;
            if (Math.abs(moved) < 6) return;
            if (!card.classList.contains('is-held')) { card.classList.add('is-held'); desk.setPointerCapture(pointer); }
            card.style.translate = moved + 'px 0';
            card.style.rotate = -1.6 + moved / 34 + 'deg';
        });
        function release(event) {
            if (!card || event.pointerId !== pointer) return;
            var held = card;
            card = null;
            held.classList.remove('is-held');
            // A tap or a clear pull sends it under; anything less and it falls back in place.
            if (event.type === 'pointerup' && (Math.abs(moved) < 6 || Math.abs(moved) > 70)) send(moved < 0 ? -1 : 1);
            else held.style.translate = held.style.rotate = '';
        }
        desk.addEventListener('pointerup', release);
        desk.addEventListener('pointercancel', release);
    }

    // The letters fly in as the page is scrolled: one from each side, the top one last. They never fly back out.
    function drop() {
        if (calm) return;
        var last = Math.min(pile.length, 3) - 1, gap = 420, time = 900, whole = last * gap + time;
        var from = [
            { translate: '10% -95%', rotate: '-24deg', scale: 1.35, opacity: 0 },
            { translate: '95% -30%', rotate: '38deg', scale: 1.2, opacity: 0 },
            { translate: '-95% -10%', rotate: '-42deg', scale: 1.2, opacity: 0 }
        ];
        var falls = pile.slice(0, last + 1).map(function (card, i) {
            var fall = card.animate([from[i], { opacity: 1, offset: .35 }, { scale: 1 }],
                { duration: time, delay: (last - i) * gap, easing: 'cubic-bezier(.25, .7, .3, 1)', fill: 'backwards' });
            fall.pause();
            return fall;
        });
        var now = 0, running = false, landed = false, before = 0;
        busy = true;
        pile[0].classList.add('is-blank');
        function reach() {
            var box = desk.getBoundingClientRect(), high = window.innerHeight;
            // From the first sight of the table until the pile is well in view
            return Math.max(0, Math.min(1, (high * .92 - box.top) / Math.min(high * .5, box.height)));
        }
        function step(stamp) {
            var passed = Math.min(48, stamp - before), goal = reach() * whole;
            before = stamp;
            // Follows the scroll, but a quick jump still shows the flight.
            now = Math.max(now, Math.min(goal, now + passed * 1.25));
            falls.forEach(function (fall) { fall.currentTime = now; });
            if (now >= whole) {
                landed = true;
                busy = false;
                falls.forEach(function (fall) { fall.cancel(); });
                window.removeEventListener('scroll', wake);
                window.removeEventListener('resize', wake);
                write(pile[0], 60);
            } else if (goal > now) requestAnimationFrame(step);
            else running = false;
        }
        function wake() {
            if (running || landed || reach() * whole <= now) return;
            running = true;
            before = performance.now();
            requestAnimationFrame(step);
        }
        window.addEventListener('scroll', wake, { passive: true });
        window.addEventListener('resize', wake);
        wake();
    }

    function show(reviews) {
        var real = reviews.filter(function (review) { return review && review.text && String(review.text).trim() && review.author; });
        if (!real.length) {
            document.querySelector('.letters .fb-summary').hidden = true;
            real = [{ text: 'This letter is still blank. Yours could be the first.' }];
        }
        pile = real.map(letter);
        total = pile.length;
        pile.forEach(function (card, i) { card.number = i; });
        place();
        // The first letter comes first for screen readers too.
        desk.replaceChildren.apply(desk, pile);
        turn.hidden = total < 2;
        if (total < 2) pile[0].style.cursor = 'default';
        hold();
        drop();
    }

    turn.querySelector('.letters-next').addEventListener('click', function () { send(document.documentElement.dir === 'rtl' ? -1 : 1); });
    turn.querySelector('.letters-back').addEventListener('click', bring);
    window.NostalgiaAPI.reviews.list({ featured: true, limit: 8 }).then(function (response) {
        show(Array.isArray(response) ? response : response && response.items || []);
    }).catch(function () { show([]); });
})();
