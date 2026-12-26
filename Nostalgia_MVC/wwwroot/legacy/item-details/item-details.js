document.addEventListener('DOMContentLoaded', async function () {
    var antiqueItems = {};
    var requestedItem = new URLSearchParams(window.location.search).get('item');
    var page = document.querySelector('main.item-main');
    page.hidden = true;
    var initialNode = document.getElementById('initial-listing');
    var initialListing = null;
    try { initialListing = initialNode ? JSON.parse(initialNode.textContent || 'null') : null; } catch (_) { initialListing = null; }
    if (!requestedItem) {
        page.hidden = false;
        page.textContent = 'Choose an item from the collection to see its details.';
        return;
    }
    try {
        var remote = initialListing;
        if (!remote) remote = await window.NostalgiaAPI.listings.get(requestedItem);
        if (remote && (remote.id || remote.listingId)) {
            var sellerName = remote.sellerName || remote.seller && remote.seller.name || 'Nostalgia seller';
            var categoryName = remote.categoryName || remote.category || 'Marketplace';
            var money = Number(remote.price) || 0;
            antiqueItems[requestedItem] = {
                title: remote.title || 'Marketplace item',
                price: money + ' JD',
                condition: String(remote.itemCondition || remote.condition || 'Used').replace(/-/g, ' ').replace(/\b[a-z]/g, function (letter) { return letter.toUpperCase(); }), material: remote.material || 'See item description',
                location: remote.itemLocation || remote.location || 'Jordan', seller: sellerName,
                initials: sellerName.split(/\s+/).map(function (part) { return part.charAt(0); }).join('').slice(0, 2).toUpperCase(),
                category: categoryName, categoryKey: remote.categoryKey || 'all', breadcrumbCategory: categoryName,
                rating: remote.sellerRating != null ? String(remote.sellerRating) + '/5' : '—', reviewCount: Number(remote.sellerRatingCount) || 0, image: String(remote.imageUrl || remote.image || '').replace(/^[\w-]+\.\w+$/, '/legacy/assets/images/$&'),
                avatarUrl: remote.sellerAvatarUrl || remote.seller && remote.seller.avatarUrl || '', verified: !!(remote.sellerVerified || remote.seller && remote.seller.isVerified),
                memberSince: remote.sellerMemberSince || '', sellerCity: remote.sellerCity || '',
                description: remote.description || '', listingType: remote.listingType || 'Fixed Price', auctionId: remote.auctionId || '',
                isOwner: Boolean(remote.isOwner), isOrdered: Boolean(remote.isOrdered)
            };
        } else throw new Error('This listing is no longer available.');
    } catch (error) {
        page.hidden = false;
        page.textContent = error.message || 'This item is unavailable. Return to the collection to explore other pieces.';
        return;
    }
    var antique = antiqueItems[requestedItem];
    if (antique) {
        page.hidden = false;
        document.title = antique.title + ' | Nostalgia';
        if (antique.categoryKey === 'antiques') window.NostalgiaStory.load(document.getElementById('item-story'), requestedItem);
        document.querySelector('.breadcrumb a:nth-of-type(2)').href = '../categories/categories.html?category=' + encodeURIComponent(antique.categoryKey || 'antiques');
        document.querySelector('.breadcrumb a:nth-of-type(2)').textContent = antique.breadcrumbCategory || 'Antiques';
        document.querySelector('.breadcrumb .current').textContent = antique.title;
        var galleryImage = document.querySelector('.gallery-frame img');
        if (antique.image) {
            galleryImage.src = antique.image; galleryImage.hidden = false;
            // The same photo, blurred, fills the space beside a photo that is not as wide as its frame.
            galleryImage.parentElement.style.setProperty('--photo', 'url(' + JSON.stringify(antique.image) + ')');
        } else galleryImage.hidden = true;
        galleryImage.alt = antique.title;
        document.getElementById('item-category').textContent = antique.category;
        document.getElementById('item-title').textContent = antique.title;
        document.getElementById('item-price').textContent = antique.price;
        document.getElementById('item-condition').textContent = antique.condition;
        document.getElementById('detail-category').textContent = antique.category;
        document.getElementById('detail-material').textContent = antique.material.charAt(0).toUpperCase() + antique.material.slice(1);
        document.getElementById('detail-material').classList.remove('detail-unprovided');
        document.getElementById('detail-location').textContent = antique.location;
        var saleType = /^fixed$/i.test(antique.listingType) ? 'Fixed Price' : /^auction$/i.test(antique.listingType) ? 'Auction' : antique.listingType;
        // The facts a buyer looks for first, in one line. What the seller did not tell is left out.
        var glance = document.getElementById('item-glance');
        [remote.material, antique.location, saleType].filter(Boolean).forEach(function (fact) {
            var part = document.createElement('span'); part.textContent = fact.charAt(0).toUpperCase() + fact.slice(1); glance.appendChild(part);
        });
        document.getElementById('seller-profile-trigger').textContent = antique.seller;
        document.getElementById('seller-avatar-fallback').textContent = antique.initials;
        document.querySelector('.item-description > p').textContent = antique.description;
        document.querySelector('.item-description').hidden = !antique.description.trim();
        var purchaseButton = document.querySelector('.item-buy');
        if (/auction|offer/i.test(antique.listingType)) {
            purchaseButton.textContent = 'View Auction';
            purchaseButton.href = antique.auctionId ? '../auction-room/auction-room.html?auction=' + encodeURIComponent(antique.auctionId) : '../auctions/auctions.html';
        } else {
            var couponPanel = document.querySelector('.coupon-panel');
            var couponId = requestedItem;
            var couponBinding = window.NostalgiaCoupons.bind(couponPanel, couponId, function (code) {
                return window.NostalgiaAPI.checkout.quote({ listingId: Number(couponId), couponCode: code || null });
            });
            var savedCode = window.NostalgiaCoupons.read(couponId);
            if (savedCode) {
                couponPanel.open = true;
                window.NostalgiaAPI.checkout.quote({ listingId: Number(couponId), couponCode: savedCode })
                    .then(function (q) { couponBinding.show(q.couponCode, q.discountAmount); })
                    .catch(function () { window.NostalgiaCoupons.save(couponId, ''); });
            }
            purchaseButton.textContent = 'Purchase Now';
            purchaseButton.href = '../checkout-order-summary/checkout-order-summary.html?item=' + encodeURIComponent(requestedItem);
            if (antique.isOwner || antique.isOrdered) {
                purchaseButton.textContent = antique.isOwner ? 'This is your listing' : 'Already ordered';
                purchaseButton.removeAttribute('href');
                purchaseButton.setAttribute('aria-disabled', 'true');
                couponPanel.hidden = true;
            }
        }
    }


    var seller = antique;
    var parsedSellerRating = Number(String(seller.rating || '').split('/')[0]);
    var hasSellerRating = seller.reviewCount > 0 && Number.isFinite(parsedSellerRating) && parsedSellerRating > 0;
    var sellerRating = hasSellerRating ? parsedSellerRating : 0;
    var roundedRating = Math.max(0, Math.min(5, Math.round(sellerRating)));
    var sellerDialog = document.getElementById('seller-profile');
    document.getElementById('seller-profile-trigger').textContent = seller.seller;
    var cardAvatarFallback = document.getElementById('seller-avatar-fallback');
    var cardAvatarImage = document.getElementById('seller-avatar-image');
    var profileAvatarFallback = document.getElementById('seller-profile-avatar-fallback');
    cardAvatarFallback.textContent = seller.initials || 'ZO';
    profileAvatarFallback.textContent = seller.initials || 'ZO';
    var sellerAvatar = document.getElementById('seller-profile-avatar');
    function bindAvatar(image, fallback) {
        image.addEventListener('load', function () { image.hidden = false; fallback.hidden = true; });
        image.addEventListener('error', function () { image.hidden = true; fallback.hidden = false; });
    }
    bindAvatar(cardAvatarImage, cardAvatarFallback);
    bindAvatar(sellerAvatar, profileAvatarFallback);
    if (seller.avatarUrl) {
        cardAvatarImage.src = seller.avatarUrl;
        sellerAvatar.src = seller.avatarUrl;
    }
    sellerAvatar.alt = seller.seller;
    document.getElementById('seller-profile-name').textContent = seller.seller;
    var verificationLabel = document.getElementById('seller-verification-label');
    // The badge appears only when it is true; a green tick beside "Not verified" says two opposite things.
    if (verificationLabel) {
        verificationLabel.textContent = 'Verified seller';
        verificationLabel.closest('.verified-label').hidden = !seller.verified;
    }
    document.getElementById('seller-profile-rating').textContent = hasSellerRating ? sellerRating.toFixed(1) + '/5' : '—';
    document.getElementById('seller-profile-stars').textContent = hasSellerRating ? '★'.repeat(roundedRating) + '☆'.repeat(5 - roundedRating) : '';
    document.getElementById('seller-profile-stars').setAttribute('aria-label', hasSellerRating ? sellerRating + ' out of 5 stars' : 'Seller rating unavailable');
    var ratingLabel = seller.reviewCount === 1 ? '1 completed-order review' : seller.reviewCount + ' completed-order reviews';
    document.getElementById('seller-profile-rating-caption').textContent = hasSellerRating ? 'Average · ' + ratingLabel : 'No ratings yet';
    document.getElementById('seller-rating-caption').textContent = hasSellerRating ? ratingLabel : 'No ratings yet';
    document.querySelector('.rating-value').textContent = hasSellerRating ? sellerRating.toFixed(1) : '';
    document.querySelector('.rating-stars').textContent = hasSellerRating ? '★'.repeat(roundedRating) + '☆'.repeat(5 - roundedRating) : '';
    document.querySelector('.detail-rating').setAttribute('aria-label', hasSellerRating ? 'Average seller rating: ' + sellerRating.toFixed(1) + ' out of 5 from ' + seller.reviewCount + ' completed orders' : 'No completed-order ratings yet');
    document.getElementById('seller-member-since').textContent = seller.memberSince && Number.isFinite(window.NostalgiaTime.parse(seller.memberSince)) ? window.NostalgiaTime.date(seller.memberSince) : '—';
    // Where the seller lives, from their profile. The item's own location is in its details.
    document.getElementById('seller-location').textContent = seller.sellerCity ? seller.sellerCity + ', Jordan' : '—';
    ['seller-profile-trigger', 'seller-view'].forEach(function (id) {
        document.getElementById(id).addEventListener('click', function () { sellerDialog.showModal(); });
    });
    document.getElementById('seller-dialog-close').addEventListener('click', function () {
        sellerDialog.close();
    });
    sellerDialog.addEventListener('click', function (event) {
        if (event.target === sellerDialog) sellerDialog.close();
    });

    var heart = document.getElementById('wishlist-button');
    heart.setAttribute('aria-pressed', 'false');
    window.NostalgiaAPI.favorites.list().then(function (rows) {
        var ids = (Array.isArray(rows) ? rows : rows && rows.items || []).map(function (row) { return String(row.listingId || row.id || row.listing && row.listing.id); });
        heart.setAttribute('aria-pressed', String(ids.indexOf(requestedItem) !== -1));
    }).catch(function () {});

    heart.addEventListener('click', async function () {
        var on = heart.getAttribute('aria-pressed') === 'true';
        heart.disabled = true;
        try {
            if (on) await window.NostalgiaAPI.favorites.remove(requestedItem);
            else await window.NostalgiaAPI.favorites.add(requestedItem, remote);
            heart.setAttribute('aria-pressed', String(!on));
        } catch (error) { if (!error || error.status !== 401) window.NostalgiaDialogs.alert(error.message || 'This item could not be updated in your favorites.', { title: 'Favorite not updated', tone: 'error' }); }
        finally { heart.disabled = false; }
    });
});
