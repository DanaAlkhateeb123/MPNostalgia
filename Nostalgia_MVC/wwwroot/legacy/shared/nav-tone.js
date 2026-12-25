/*
 * Gives the top bar the colour of the page beneath it, so the two read as one.
 * The colour melts into the next section's while that section comes up to the bar.
 * Over a picture that starts behind the bar, the bar is clear and fills in as the page moves.
 */
(function () {
    'use strict';
    var PICTURES = '.home > .nh, .stage-hero, .antiques-hero';
    var REACH = 200;      // how far below the bar the next section starts to show in its colour
    var STEPS = 10;
    var header = null, waiting = false, last = '';
    var known = new WeakMap();
    var paper = { r: 251, g: 248, b: 243 };

    // Browsers report rgb(251 248 243) for a plain colour and color(srgb .98 .97 .95) for a mixed one.
    var COLOUR = /(?:rgba?|color)\([^)]*\)/g;
    function parse(text) {
        var mixed = /^color\(srgb /.test(text), top = mixed ? 255 : 1;
        if (!mixed && !/^rgba?\(/.test(text)) return null;
        var n = (text.replace('srgb', '').match(/-?[\d.]+(?:e-?\d+)?/g) || []).map(Number);
        return n.length < 3 ? null : { r: n[0] * top, g: n[1] * top, b: n[2] * top, a: n.length > 3 ? n[3] : 1 };
    }

    // The solid colour an element paints: the first solid stop of its gradient, or its background colour.
    function paint(element) {
        if (known.has(element)) return known.get(element);
        var style = getComputedStyle(element), result = null;
        var stops = style.backgroundImage.indexOf('gradient') < 0 ? [] : style.backgroundImage.match(COLOUR) || [];
        for (var i = 0; i < stops.length && !result; i++) {
            var stop = parse(stops[i]);
            if (stop && stop.a > .95) result = stop;
        }
        if (!result) {
            var colour = parse(style.backgroundColor);
            if (colour && colour.a > .95) result = colour;
        }
        known.set(element, result);
        return result;
    }

    function pictureColour(picture) {
        // The auction curtain is dark until it opens on its light stage.
        if (picture.matches('.stage-hero')) return picture.classList.contains('is-open') ? { r: 243, g: 236, b: 227 } : { r: 74, g: 20, b: 22 };
        if (picture.matches('.antiques-hero')) return { r: 247, g: 236, b: 225 };
        return { r: 52, g: 31, b: 24 };
    }

    function at(y) {
        var under = document.elementsFromPoint(innerWidth / 2, Math.min(innerHeight - 1, y));
        for (var i = 0; i < under.length; i++) {
            var element = under[i];
            if (header.contains(element) || element.closest('#site-header, dialog, [role="dialog"], .intro')) continue;
            var picture = element.closest(PICTURES);
            if (picture) return pictureColour(picture);
            // Cards, buttons and thin ribbons passing by do not count, only the sections of the page.
            var box = element.getBoundingClientRect();
            if (box.width < document.documentElement.clientWidth * .97 || box.height < 120) continue;
            var colour = paint(element);
            if (colour) return colour;
        }
        return paper;
    }

    function update() {
        waiting = false;
        if (!header || !header.isConnected) header = document.querySelector('.site-header');
        if (!header) return;
        var bar = header.getBoundingClientRect();
        if (!bar.height) return;
        // With the phone menu open the bar covers the page, so it keeps its colour.
        if (header.querySelector('.nav-links.is-open')) return;

        var opening = document.querySelector(PICTURES);
        var behind = opening && opening.getBoundingClientRect().top + scrollY < bar.height - 4;
        var solid = behind ? Math.min(1, Math.max(0, scrollY - 8) / 170) : 1;
        var sum = { r: 0, g: 0, b: 0 };
        if (solid === 0) sum = pictureColour(opening);
        else {
            for (var i = 0; i < STEPS; i++) {
                var c = at(bar.bottom + 2 + REACH * i / STEPS);
                sum.r += c.r / STEPS; sum.g += c.g / STEPS; sum.b += c.b / STEPS;
            }
        }
        var rgb = [sum.r, sum.g, sum.b].map(Math.round).join(' ');
        var shade = sum.r * .299 + sum.g * .587 + sum.b * .114;
        var light = shade > 131;
        var key = rgb + light + solid.toFixed(2);
        if (key === last) return;
        var first = !last;
        last = key;
        header.style.setProperty('--bar', 'rgb(' + rgb + ')');
        header.style.setProperty('--bar-fill', 'rgb(' + rgb + ' / ' + solid.toFixed(2) + ')');
        header.classList.toggle('is-light', light);
        header.classList.toggle('is-between', shade > 75 && shade < 205);
        if (first) requestAnimationFrame(function () { requestAnimationFrame(function () { header.classList.add('is-toned'); }); });
    }

    function queue() {
        if (waiting) return;
        waiting = true;
        requestAnimationFrame(update);
    }

    addEventListener('scroll', queue, { passive: true });
    addEventListener('resize', function () { known = new WeakMap(); queue(); });
    addEventListener('load', function () { known = new WeakMap(); queue(); });
    // Sections that arrive or change size later move what is beneath the bar.
    if ('ResizeObserver' in window) new ResizeObserver(queue).observe(document.body);
    var stage = document.querySelector('.stage-hero');
    if (stage) new MutationObserver(queue).observe(stage, { attributes: true, attributeFilter: ['class'] });
    update();
})();
