/* Reveal paragraph copy one word at a time when it enters the viewport. */
(function () {
    'use strict';
    var motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (motionPreference.matches || document.documentElement.classList.contains('reduce-motion') ||
        !('IntersectionObserver' in window) || !Element.prototype.animate) return;

    // Translation works on whole sentences, so Arabic text must not be split into words.
    if (window.NostalgiaLanguage && window.NostalgiaLanguage.get() === 'ar') return;

    var splitTexts = [];
    var revealTargets = document.querySelectorAll('main p:not(.eyebrow), main [data-text-reveal]');
    var animationsByTarget = new Map();
    revealTargets.forEach(function (target) {
        if (!target.textContent.trim() || target.dataset.textRevealReady === 'true') return;
        target.dataset.textRevealReady = 'true';
        target.setAttribute('aria-label', target.textContent.trim());
        var wordIndex = 0;
        var animations = [];

        function wrapWords(parent) {
            Array.from(parent.childNodes).forEach(function (node) {
                if (node.nodeType === Node.TEXT_NODE) {
                    var fragment = document.createDocumentFragment();
                    node.textContent.split(/(\s+)/).forEach(function (part) {
                        if (!part.trim()) {
                            fragment.appendChild(document.createTextNode(part));
                            return;
                        }
                        var word = document.createElement('span');
                        word.className = 'text-reveal-word';
                        word.textContent = part;
                        word.setAttribute('aria-hidden', 'true');
                        fragment.appendChild(word);
                        var animation = word.animate([
                            { opacity: 0, transform: 'translateY(7px)' },
                            { opacity: 1, transform: 'translateY(0)' }
                        ], {
                            duration: 420,
                            delay: 300 + wordIndex * 65,
                            easing: 'cubic-bezier(.16, 1, .3, 1)',
                            fill: 'both'
                        });
                        animation.pause();
                        animations.push(animation);
                        wordIndex += 1;
                    });
                    splitTexts.push({ original: node, parts: Array.from(fragment.childNodes) });
                    node.replaceWith(fragment);
                    return;
                }
                if (node.nodeType === Node.ELEMENT_NODE && (node.tagName === 'SPAN' || node.tagName === 'EM')) wrapWords(node);
            });
        }

        wrapWords(target);
        animationsByTarget.set(target, animations);
    });

    var observer = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
            if (!entry.isIntersecting) return;
            observer.unobserve(entry.target);
            (animationsByTarget.get(entry.target) || []).forEach(function (animation) { animation.play(); });
            animationsByTarget.delete(entry.target);
        });
    }, { threshold: 0.12, rootMargin: '0px 0px -5% 0px' });
    revealTargets.forEach(function (target) {
        if (animationsByTarget.has(target)) observer.observe(target);
    });
    window.addEventListener('nostalgia-language-changed', function () {
        observer.disconnect();
        splitTexts.splice(0).forEach(function (entry) {
            entry.parts[0].before(entry.original);
            entry.parts.forEach(function (part) { part.remove(); });
        });
        revealTargets.forEach(function (target) { if (target.dataset.textRevealReady === 'true') target.removeAttribute('aria-label'); });
    });
})();
