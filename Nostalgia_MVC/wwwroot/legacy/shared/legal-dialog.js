/* Opens the terms and the privacy policy in a window over the current page. The text itself lives in the two pages. */
(function () {
    'use strict';
    if (window.NostalgiaLegal || document.querySelector('.legal-page')) return;
    window.NostalgiaLegal = true;
    var paths = { terms: '/legacy/terms/terms.html', privacy: '/legacy/privacy/privacy.html' }, loaded = {}, dialog = null, current = '';

    if (!document.querySelector('link[href$="shared/legal.css"]')) {
        var style = document.createElement('link'); style.rel = 'stylesheet'; style.href = '/legacy/shared/legal.css'; document.head.append(style);
    }
    function load(kind) {
        return loaded[kind] = loaded[kind] || fetch(paths[kind]).then(function (response) {
            if (!response.ok) throw new Error('unavailable');
            return response.text();
        }).then(function (html) {
            var article = new DOMParser().parseFromString(html, 'text/html').querySelector('.legal-page article');
            if (!article) throw new Error('unavailable');
            return article;
        }).catch(function (error) { delete loaded[kind]; throw error; });
    }
    function build() {
        dialog = document.createElement('dialog');
        dialog.className = 'legal-dialog'; dialog.setAttribute('aria-labelledby', 'legal-dialog-title');
        dialog.innerHTML = '<header class="legal-dialog-head"><h2 id="legal-dialog-title"></h2><p></p><button class="legal-dialog-close" type="button" aria-label="Close">&times;</button>'
            + '<div class="legal-dialog-tabs"><button type="button" data-legal="terms">Terms of Use</button><button type="button" data-legal="privacy">Privacy Policy</button></div></header>'
            + '<div class="legal-dialog-body" tabindex="0"></div><footer class="legal-dialog-foot"><button class="btn-primary btn--pill" type="button">Got it</button></footer>';
        dialog.addEventListener('click', function (event) {
            var tab = event.target.closest('[data-legal]');
            if (tab) show(tab.dataset.legal);
            else if (event.target === dialog || event.target.closest('.legal-dialog-close, .legal-dialog-foot button')) dialog.close();
        });
        dialog.addEventListener('close', function () { document.documentElement.style.overflow = ''; });
        document.body.append(dialog);
    }
    function show(kind) {
        return load(kind).then(function (article) {
            if (!dialog) build();
            current = kind;
            dialog.querySelector('h2').textContent = article.querySelector('h1').textContent;
            dialog.querySelector('.legal-dialog-head p').textContent = article.querySelector('.legal-intro').textContent;
            var body = dialog.querySelector('.legal-dialog-body');
            body.replaceChildren.apply(body, Array.from(article.querySelectorAll('section')).map(function (section) { return document.importNode(section, true); }));
            body.scrollTop = 0;
            dialog.querySelectorAll('[data-legal]').forEach(function (tab) { tab.setAttribute('aria-pressed', String(tab.dataset.legal === current)); });
            if (!dialog.open) { document.documentElement.style.overflow = 'hidden'; dialog.showModal(); body.focus({ preventScroll: true }); }
        });
    }
    document.addEventListener('click', function (event) {
        var link = event.target.closest && event.target.closest('a[href]');
        if (!link || event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.defaultPrevented) return;
        var kind = Object.keys(paths).find(function (key) { return new URL(link.href, location.href).pathname === paths[key]; });
        if (!kind) return;
        event.preventDefault();
        show(kind).catch(function () { location.href = paths[kind]; });
    });
}());
