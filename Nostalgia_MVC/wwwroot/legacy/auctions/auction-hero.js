/* The opening of the auctions page: the curtain gathers and the film behind it begins. */
document.addEventListener('DOMContentLoaded', function () {
    'use strict';
    var hero = document.querySelector('.stage-hero');
    if (!hero) return;
    var still = window.matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('reduce-motion');
    var film = hero.querySelector('.stage-video');
    function play() { if (film && !still) film.play().catch(function () { /* The first picture stays. */ }); }
    if (still) hero.classList.add('stage-still');
    requestAnimationFrame(function () { requestAnimationFrame(function () { hero.classList.add('is-open'); play(); }); });
    // Nothing plays while the stage is out of sight.
    if (film && window.IntersectionObserver) new IntersectionObserver(function (entries) { if (entries[0].isIntersecting) play(); else film.pause(); }).observe(hero);
});
