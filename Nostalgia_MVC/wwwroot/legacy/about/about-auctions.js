document.addEventListener('DOMContentLoaded', function () {
    var gallery = document.querySelector('.about-auctions-gallery');
    if (!gallery) return;

    gallery.addEventListener('click', function (event) {
        var selected = event.target.closest('[data-stack-card]');
        if (!selected) return;

        var cards = Array.from(gallery.querySelectorAll('[data-stack-card]'));
        var order = cards.slice().sort(function (a, b) {
            return Number(a.dataset.stackPosition) - Number(b.dataset.stackPosition);
        });
        var nextOrder = [selected].concat(order.filter(function (card) { return card !== selected; }));
        nextOrder.forEach(function (card, index) {
            card.dataset.stackPosition = String(index);
            card.classList.remove('about-auctions-image-main', 'about-auctions-image-side', 'about-auctions-image-back');
            card.classList.add(['about-auctions-image-main', 'about-auctions-image-side', 'about-auctions-image-back'][index]);
            card.setAttribute('aria-pressed', String(index === 0));
        });
    });
});
