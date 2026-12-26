/* The story card of an antique: what the seller tells, a rough age and a fact about its kind.
   The server saves only keys for the kind, details and period; the words are here, so they are right in both languages. */
window.NostalgiaStory = window.NostalgiaStory || (function () {
    var signs = {
        flowers: 'Flower decoration', numerals: 'Roman numerals', gold: 'Gold-coloured trim', engraving: 'Engraved metal', carving: 'Carved wood', stem: 'Slender turned stem',
        'blue-white': 'Blue and white pattern', handles: 'Curved handles', brass: 'Warm brass colour', scrolls: 'Scrollwork', glass: 'Glass parts', leather: 'Leather parts',
        weaving: 'Woven or stitched pattern', neck: 'Round body with a narrow neck', keys: 'Round keys', metal: 'Metal body', 'wooden-case': 'Wooden case', simple: 'Plain, simple shape'
    };
    // General facts about a kind of object, never a claim about this one.
    var facts = {
        clock: 'Many older clocks had to be wound by hand, often once a week.',
        'pocket-watch': 'People carried pocket watches on a chain before wristwatches became common.',
        'tea-set': 'A tea set was often kept for guests and brought out on special days.',
        'coffee-pot': 'In many Arab homes, offering coffee to a guest is a long-standing sign of welcome.',
        vase: 'Vases have long been made to be admired on their own, not only to hold flowers.',
        candlesticks: 'Before electric light, people carried candlesticks from room to room.',
        frame: 'Old frames were often gilded so they would catch the light in a dim room.',
        typewriter: 'The order of the letters on an English keyboard today comes from typewriters.',
        telephone: 'Early phone calls were connected by hand by an operator at a switchboard.',
        radio: 'Families used to gather around the radio to hear the news and music together.',
        'record-player': 'Early gramophones needed no electricity. They were wound by hand.',
        camera: 'A roll of film held only a small number of pictures, so people chose each one carefully.',
        lamp: 'Oil lamps lit homes at night before electricity arrived.',
        mirror: 'Old mirrors often show dark spots where the silver behind the glass has aged.',
        box: 'Small decorated boxes kept jewellery, letters and keepsakes safe.',
        textile: 'Quilts and woven pieces were often made at home and handed down in the family.',
        plate: 'Decorated plates were often hung on the wall instead of being used at the table.',
        statue: 'Small statues were a popular way to bring art into the home.',
        furniture: 'Furniture made by hand is never exactly alike, even when it comes from the same workshop.',
        trunk: 'Travellers packed their belongings in strong trunks for long journeys by ship or train.',
        'sewing-machine': 'Many families kept one sewing machine for years and handed it down.',
        scale: 'Shopkeepers weighed goods by balancing them against metal weights.',
        coin: 'Coins often carry the ruler or the symbols of the place that made them.',
        other: 'An old object often passes through several homes, and each one adds to its story.'
    };
    var periods = ['before-1850', '1850-1900', '1900-1930', '1930-1950', '1950-1970', '1970-1990', 'after-1990'];
    var START = 1800;
    // Well-known dates only, spread out so their years never touch on a phone.
    var moments = [
        [1839, 'Photography was presented to the world.'],
        [1876, 'The telephone was patented.'],
        [1908, 'The Hejaz Railway, which crosses Jordan, reached Medina.'],
        [1946, 'Jordan became independent.'],
        [1969, 'People walked on the Moon for the first time.'],
        [2007, 'Petra became one of the New Seven Wonders of the World.']
    ];

    function range(period) {
        var now = new Date().getFullYear();
        if (periods.indexOf(period) < 0) return null;
        if (period === 'before-1850') return { from: START, to: 1850, label: 'Before 1850', age: 'More than ' + Math.floor((now - 1850) / 10) * 10 + ' years old' };
        if (period === 'after-1990') return { from: 1990, to: now, label: 'After 1990', age: 'Less than ' + Math.ceil((now - 1990) / 10) * 10 + ' years old' };
        var years = period.split('-').map(Number);
        return { from: years[0], to: years[1], label: 'Between ' + years[0] + ' and ' + years[1], age: 'About ' + Math.round((now - years[1]) / 10) * 10 + ' to ' + Math.round((now - years[0]) / 10) * 10 + ' years old' };
    }

    function add(parent, tag, className, text) {
        var node = document.createElement(tag);
        if (className) node.className = className;
        if (text) node.textContent = text;
        parent.appendChild(node);
        return node;
    }

    /** The years from 1800 to today: when the piece was made, the time it has lived through, and moments to press on. */
    function timeline(parent, when) {
        var now = new Date().getFullYear(), at = function (year) { return (year - START) / (now - START) * 100 + '%'; };
        var calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches, touched = false;
        var box = add(parent, 'div', 'antique-time'), track = add(box, 'div', 'antique-time-track');
        var life = add(track, 'i', 'antique-time-life'), made = add(track, 'i', 'antique-time-made');
        life.style.insetInlineStart = made.style.insetInlineStart = at(when.from);
        life.style.setProperty('--life', 'calc(100% - ' + at(when.from) + ')');
        made.style.inlineSize = (when.to - when.from) / (now - START) * 100 + '%';
        var ends = add(box, 'div', 'antique-story-ends');
        ends.setAttribute('aria-hidden', 'true');
        add(ends, 'span', '', String(START)); add(ends, 'span', '', 'Today');
        var card = add(box, 'div', 'antique-time-card'), what = add(card, 'p', 'antique-time-what'), then = add(card, 'p', 'antique-time-then');
        var dots = moments.map(function (moment) {
            var dot = add(track, 'button', 'antique-time-dot' + (moment[0] > when.to ? ' is-lived' : moment[0] >= when.from ? ' is-made' : ''), String(moment[0]));
            dot.type = 'button';
            dot.style.insetInlineStart = at(moment[0]);
            // The light passes the dots one after the other while the line grows.
            dot.style.setProperty('--wait', Math.max(0, (moment[0] - when.from) / (now - when.from)) * 1.8 + 's');
            dot.addEventListener('click', function () { touched = true; card.setAttribute('aria-live', 'polite'); show(moment); });
            return dot;
        });
        function show(moment) {
            dots.forEach(function (dot, i) { dot.setAttribute('aria-pressed', String(moments[i] === moment)); });
            what.replaceChildren(); add(what, 'strong', '', String(moment[0])); what.append(' '); add(what, 'span', '', moment[1]);
            then.textContent = moment[0] > when.to ? 'This piece was probably already around.' : moment[0] >= when.from ? 'Around the time this piece was made.' : 'Before this piece was made.';
            if (!calm && card.animate) card.animate([{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration: 380, easing: 'ease-out' });
        }
        var lived = moments.filter(function (moment) { return moment[0] >= when.from; });
        show(lived[0] || moments[moments.length - 1]);
        if (calm || !('IntersectionObserver' in window)) { box.classList.add('is-seen'); return; }
        // One pass through the moments when the card comes into view; it stops for good once someone presses a year.
        var watch = new IntersectionObserver(function (entries) {
            if (!entries.some(function (entry) { return entry.isIntersecting; })) return;
            watch.disconnect();
            box.classList.add('is-seen');
            lived.slice(1).forEach(function (moment, i) { setTimeout(function () { if (!touched && box.isConnected) show(moment); }, 3200 * (i + 1)); });
        }, { threshold: .6 });
        watch.observe(box);
    }

    /** Fills the host and shows it; without a story the host stays hidden. */
    function render(host, story, level) {
        host.replaceChildren();
        var when = story && range(story.period);
        host.hidden = !(story && (story.text || when));
        if (host.hidden) return;
        host.classList.add('antique-story');
        var body = add(host, 'div', 'antique-story-body'), told = add(body, 'div', 'antique-story-told'), dated = when && add(body, 'div', 'antique-story-dated');
        add(told, level || 'h2', 'antique-story-title', 'The story of this piece');
        if (story.text) {
            var quote = add(told, 'blockquote', 'antique-story-text', story.text);
            quote.dir = 'auto';
            quote.lang = /[\u0621-\u064A]/.test(story.text) ? 'ar' : 'en';
            quote.setAttribute('data-no-translate', '');
        }
        if (when) {
            var age = add(dated, 'div', 'antique-story-age');
            add(age, 'p', 'antique-story-label', story.periodBySeller ? 'Age, according to the seller' : 'Estimated age');
            add(age, 'p', 'antique-story-years', when.label);
            add(age, 'p', 'antique-story-old', when.age);
            timeline(age, when);
        }
        var seen = (story.signs || []).filter(function (key) { return signs[key]; });
        if (when && seen.length && !story.periodBySeller) {
            var why = add(dated, 'div', 'antique-story-why');
            add(why, 'p', 'antique-story-label', 'Why this guess?');
            var list = add(why, 'ul', 'antique-story-signs');
            seen.forEach(function (key) { add(list, 'li', '', signs[key]); });
        }
        var fact = add(told, 'p', 'antique-story-fact');
        add(fact, 'strong', '', 'Did you know?'); fact.append(' ');
        add(fact, 'span', '', facts[story.kind] || facts.other);
        if (when && !story.periodBySeller) add(dated, 'p', 'antique-story-note', 'The age is an AI guess from the photo, not an expert appraisal.');
    }

    /** Asks for the saved story of a listing and shows it. A missing story is normal, so problems stay quiet. */
    async function load(host, listingId) {
        host.hidden = true;
        host.dataset.listing = String(listingId);
        try {
            var story = await window.NostalgiaAPI.request('/listings/' + encodeURIComponent(listingId) + '/story');
            if (host.dataset.listing === String(listingId)) render(host, story);
        } catch (_) {}
    }

    return { signs: signs, periods: periods, range: range, render: render, load: load };
})();
