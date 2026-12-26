document.addEventListener('DOMContentLoaded', function () {
    var pills = document.querySelectorAll('.type-pill');
    var upload = document.getElementById('photo-upload');
    var hint = document.getElementById('upload-hint');
    var uploadPreviews = document.getElementById('upload-previews');
    var form = document.getElementById('listing-form');
    var editId = new URLSearchParams(window.location.search).get('edit');
    var savedAuctionStart = '';
    var existingImages = [];
    var submitting = false, submissionId = null;
    var preview = document.getElementById('listing-preview');
    var schedule = document.getElementById('auction-schedule');
    var auctionStart = document.getElementById('auction-start');
    var auctionEnd = document.getElementById('auction-end');
    var locations = {
        category: document.getElementById('category'),
        condition: document.getElementById('condition'),
        title: document.getElementById('item-title'),
        price: document.getElementById('price'),
        material: document.getElementById('material'),
        description: document.getElementById('item-description'),
        location: document.getElementById('location')
    };

    function selectedListingType() {
        var active = document.querySelector('.type-pill.is-active');
        return active && active.dataset.listingType === 'auction' ? 'Auction' : 'Fixed Price (Direct Buy)';
    }

    async function loadCategories() {
        var rows = await window.NostalgiaAPI.categories.list();
        var placeholder = document.createElement('option');
        placeholder.value = '';
        placeholder.textContent = 'Choose a category';
        placeholder.disabled = true;
        placeholder.selected = true;
        locations.category.replaceChildren(placeholder);
        (Array.isArray(rows) ? rows : []).forEach(function (category) {
            var option = document.createElement('option');
            option.value = category.categoryKey;
            option.textContent = category.categoryName;
            locations.category.appendChild(option);
        });
    }

    async function loadListingForEdit() {
        if (!editId) return;
        var item = await window.NostalgiaAPI.listings.get(editId);
        locations.title.value = item.title || '';
        locations.category.value = item.categoryKey || '';
        locations.condition.value = item.itemCondition || '';
        locations.price.value = item.auction && item.auction.startingPrice != null ? item.auction.startingPrice : item.price || '';
        locations.material.value = item.material || '';
        locations.description.value = item.description || '';
        locations.location.value = item.itemLocation || '';
        existingImages = (item.images || []).map(function (image) { return image.imageSource; }).filter(Boolean);
        var isAuction = String(item.listingType || '').toLowerCase() === 'auction';
        pills.forEach(function (pill) {
            pill.classList.toggle('is-active', (pill.dataset.listingType === 'auction') === isAuction);
            pill.disabled = true;
            pill.title = 'A listing type cannot be changed after submission.';
        });
        if (isAuction && item.auction) {
            auctionStart.value = item.auction.startsAt ? window.NostalgiaTime.toInput(item.auction.startsAt) : '';
            savedAuctionStart = auctionStart.value;
            auctionEnd.value = item.auction.endsAt ? window.NostalgiaTime.toInput(item.auction.endsAt) : '';
        }
        upload.required = false;
        hint.textContent = existingImages.length ? existingImages.length + ' saved photo(s). Choose new photos only if you want to replace them.' : 'Add at least one photo';
        document.querySelector('#sell-details-title').innerHTML = 'Edit <span class="heading-accent">Listing</span>';
        document.querySelector('.sell-intro h1').innerHTML = 'Edit Your <span class="heading-accent">Listing</span>';
        document.querySelector('.sell-sub').textContent = 'Your changes will be reviewed by an admin before they appear publicly.';
        syncListingType();
        renderUploadPreviews();
        document.dispatchEvent(new CustomEvent('nostalgia:listing-filled', { detail: { edit: true, image: existingImages[0] || '' } }));
    }

    function syncListingType() {
        var auction = selectedListingType() === 'Auction';
        schedule.hidden = !auction;
        auctionStart.required = auction;
        auctionEnd.required = auction;
        var priceField = document.getElementById('price').closest('.sell-field');
        if (priceField) {
            priceField.querySelector('label').textContent = auction ? 'Starting bid (JOD)' : 'Price (JOD)';
            priceField.querySelector('.input-prefix span').textContent = 'JD';
        }
        var publishButton = document.querySelector('.publish-button');
        if (publishButton) publishButton.firstChild.textContent = auction ? 'Submit Auction for Review ' : 'Submit Listing for Review ';
        if (auction) {
            var nowInput = window.NostalgiaTime.nowInput();
            auctionStart.min = savedAuctionStart && savedAuctionStart < nowInput ? savedAuctionStart : nowInput;
            auctionEnd.min = auctionStart.value > nowInput ? auctionStart.value : nowInput;
        } else {
            auctionStart.value = '';
            auctionEnd.value = '';
        }
    }

    function removeSelectedPhoto(index) {
        var transfer = new DataTransfer();
        Array.from(upload.files).forEach(function (file, fileIndex) {
            if (fileIndex !== index) transfer.items.add(file);
        });
        upload.files = transfer.files;
        renderUploadPreviews();
        if (preview.open) updatePreview();
    }

    function addRemoveButton(parent, index, label) {
        var remove = document.createElement('button');
        remove.className = 'photo-remove';
        remove.type = 'button';
        remove.setAttribute('aria-label', 'Remove ' + label);
        remove.textContent = '\u00D7';
        remove.addEventListener('click', function (event) {
            event.preventDefault();
            event.stopPropagation();
            removeSelectedPhoto(index);
        });
        parent.appendChild(remove);
    }

    function updatePreview() {
        document.getElementById('preview-item-title').textContent = locations.title.value.trim() || 'Untitled listing';
        document.getElementById('preview-price').textContent = locations.price.value ? (selectedListingType() === 'Auction' ? 'Starting bid: ' : '') + Number(locations.price.value).toFixed(2) + ' JD' : 'Price not set';
        document.getElementById('preview-description').textContent = locations.description.value.trim() || 'No description provided.';
        document.getElementById('preview-location').textContent = locations.location.value.trim() ? 'Location: ' + locations.location.value.trim() : 'Location not set';

        var facts = document.getElementById('preview-facts');
        facts.replaceChildren();
        [
            ['Category', locations.category.selectedOptions[0].textContent],
            ['Condition', locations.condition.selectedOptions[0].textContent],
            ['Material', locations.material.value.trim() || 'Not provided'],
            ['Listing type', selectedListingType()]
        ].forEach(function (fact) {
            var row = document.createElement('div');
            var label = document.createElement('dt');
            var value = document.createElement('dd');
            label.textContent = fact[0];
            value.textContent = fact[1];
            row.append(label, value);
            facts.appendChild(row);
        });
        if (selectedListingType() === 'Auction') {
            [['Auction starts · Jordan time', auctionStart.value ? window.NostalgiaTime.dateTime(window.NostalgiaTime.fromInput(auctionStart.value)) : 'Not set'], ['Auction ends · Jordan time', auctionEnd.value ? window.NostalgiaTime.dateTime(window.NostalgiaTime.fromInput(auctionEnd.value)) : 'Not set']].forEach(function (fact) {
                var row = document.createElement('div'), label = document.createElement('dt'), value = document.createElement('dd');
                label.textContent = fact[0]; value.textContent = fact[1]; row.append(label, value); facts.appendChild(row);
            });
        }

        window.NostalgiaStory.render(document.getElementById('preview-story'), window.NostalgiaStoryForm.value() || null, 'h4');

        var photo = document.getElementById('preview-photo');
        photo.replaceChildren();
        if (upload.files.length) {
            Array.from(upload.files).forEach(function (file, index) {
                if (!file.type.startsWith('image/')) return;
                var card = document.createElement('span');
                card.className = 'preview-photo-card';
                var image = document.createElement('img');
                image.src = URL.createObjectURL(file);
                image.alt = file.name;
                card.appendChild(image);
                addRemoveButton(card, index, file.name);
                photo.appendChild(card);
            });
        } else if (existingImages.length) {
            existingImages.forEach(function (source) { var image = document.createElement('img'); image.src = source; image.alt = 'Saved listing photo'; photo.appendChild(image); });
        } else {
            var empty = document.createElement('span');
            empty.textContent = 'No photo selected';
            photo.appendChild(empty);
        }
    }

    document.getElementById('preview-button').addEventListener('click', function () {
        if (!form.reportValidity()) return;
        updatePreview();
        preview.showModal();
    });
    document.querySelector('.preview-close').addEventListener('click', function () { preview.close(); });
    document.querySelector('.preview-back').addEventListener('click', function () { preview.close(); });
    document.getElementById('preview-publish').addEventListener('click', function () {
        if (!form.reportValidity()) return;
        form.requestSubmit();
    });

    // Fixed price / Auction toggle
    pills.forEach(function (pill) {
        pill.addEventListener('click', function () {
            pills.forEach(function (p) { p.classList.toggle('is-active', p === pill); });
            syncListingType();
        });
    });
    auctionStart.addEventListener('change', function () { auctionEnd.min = auctionStart.value; });
    syncListingType();

    // Tell the user how many photos they picked (max 10)
    function renderUploadPreviews() {
        var files = Array.from(upload.files);
        var n = files.length;
        if (n > 10) {
            hint.textContent = 'Maximum 10 photos. Please choose fewer.';
            upload.value = '';
            uploadPreviews.replaceChildren();
            return;
        }
        hint.textContent = n ? n + (n === 1 ? ' photo selected' : ' photos selected') + (editId ? ' · these will replace saved photos' : '') : editId && existingImages.length ? existingImages.length + ' saved photo(s). Choose new photos to replace them.' : 'Click to browse or drag & drop';
        uploadPreviews.replaceChildren();
        files.forEach(function (file, index) {
            if (!file.type.startsWith('image/')) return;
            var card = document.createElement('span');
            card.className = 'upload-preview';
            var image = document.createElement('img');
            image.src = URL.createObjectURL(file);
            image.alt = file.name;
            var name = document.createElement('span');
            name.className = 'upload-preview-name';
            name.textContent = file.name;
            card.append(image, name);
            addRemoveButton(card, index, file.name);
            uploadPreviews.appendChild(card);
        });
    }

    upload.addEventListener('change', renderUploadPreviews);

    form.addEventListener('submit', async function (e) {
        e.preventDefault();
        if (submitting) return;
        if (selectedListingType() === 'Auction') {
            var startsAtUtc = window.NostalgiaTime.fromInput(auctionStart.value), endsAtUtc = window.NostalgiaTime.fromInput(auctionEnd.value);
            var startsAt = window.NostalgiaTime.parse(startsAtUtc), endsAt = window.NostalgiaTime.parse(endsAtUtc);
            if (!startsAtUtc || !endsAtUtc || !Number.isFinite(startsAt) || !Number.isFinite(endsAt) || (startsAt <= Date.now() && auctionStart.value !== savedAuctionStart) || endsAt <= Date.now() || endsAt <= startsAt) {
                await window.NostalgiaDialogs.alert('Choose a start time in the future and an end time after it. The end time must also be in the future.', { title: 'Check auction dates', tone: 'warning' });
                return;
            }
        }
        var imageFiles = Array.from(upload.files).filter(function (file) { return file.type.startsWith('image/'); }).slice(0, 10);
        if (!editId && imageFiles.length === 0) { await window.NostalgiaDialogs.alert('Add at least one photo so buyers can see your item.', { title: 'A photo is required', tone: 'warning' }); return; }
        var isAuction = selectedListingType() === 'Auction';
        var price = Number(locations.price.value || 0);
        var listing = {
            categoryKey: locations.category.value,
            title: locations.title.value.trim(),
            itemCondition: locations.condition.value,
            price: price,
            currencyCode: 'JOD',
            startingPrice: isAuction ? price : null,
            material: locations.material.value.trim(),
            description: locations.description.value.trim(),
            itemLocation: locations.location.value.trim(),
            listingType: isAuction ? 'Auction' : 'FixedPrice',
            startsAt: isAuction ? startsAtUtc : null,
            endsAt: isAuction ? endsAtUtc : null,
            story: window.NostalgiaStoryForm.value()
        };
        var button = document.getElementById('preview-publish');
        submitting = true;
        button.disabled = true;
        try {
            if (editId) {
                await window.NostalgiaAPI.listings.updateWithImages(editId, Object.assign({}, listing, { status: 'Pending' }), imageFiles);
                preview.close();
                await window.NostalgiaDialogs.alert('Your updated listing has been sent to the admin for review.', { title: 'Changes submitted', tone: 'success' });
                window.location.href = '../user-listings/user-listings.html';
                return;
            }
            if (!submissionId) submissionId = crypto.randomUUID();
            listing.submissionId = submissionId;
            var created = await window.NostalgiaAPI.listings.createWithImages(listing, imageFiles);
            var createdId = String(created && (created.id || created.listingId) || '');
            if (!createdId) throw new Error('The server did not confirm that it saved this listing. Please check My Listings before trying again.');
            var savedListings = await window.NostalgiaAPI.listings.mine();
            if (!Array.isArray(savedListings) || !savedListings.some(function (row) { return String(row.id || row.listingId) === createdId; })) {
                throw new Error('The listing was submitted, but it could not be confirmed in your saved listings yet. Check My Listings before trying again.');
            }
            preview.close();
            await window.NostalgiaDialogs.alert(isAuction ? 'Your auction has been sent to the admin for review.' : 'Your listing has been sent to the admin for review.', { title: 'Listing submitted', tone: 'success' });
            window.location.href = '../user-listings/user-listings.html';
        } catch (error) {
            await window.NostalgiaDialogs.alert(error.message || 'We couldn’t submit your listing. Please review it and try again.', { title: 'Listing not submitted', tone: 'error' });
        } finally {
            submitting = false;
            button.disabled = false;
        }
    });

    loadCategories().then(loadListingForEdit).catch(function (error) {
        window.NostalgiaDialogs.alert(error.message || 'The listing form could not load its categories or saved listing.', { title: 'Listing form unavailable', tone: 'error' });
        if (editId) window.location.href = '../user-listings/user-listings.html';
    });
});


