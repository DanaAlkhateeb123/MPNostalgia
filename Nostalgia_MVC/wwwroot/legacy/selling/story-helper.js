/* The story of an antique: arranges the seller's own words and guesses the age from the photo. The seller checks and changes everything before sending. */
document.addEventListener('DOMContentLoaded', function () {
    function $(id) { return document.getElementById(id); }
    var box = $('story-helper'), category = $('category'), upload = $('photo-upload');
    var notes = { origin: $('story-origin'), owner: $('story-owner'), memory: $('story-memory') };
    var button = $('story-write'), status = $('story-status'), result = $('story-result');
    var text = $('story-text'), period = $('story-period'), chips = $('story-signs');
    var editId = new URLSearchParams(window.location.search).get('edit');
    var kind = 'other', signs = [], guessed = '', busy = false, savedPhoto = '', loaded = !editId;

    window.NostalgiaStory.periods.forEach(function (key) {
        var option = document.createElement('option');
        option.value = key; option.textContent = window.NostalgiaStory.range(key).label;
        period.appendChild(option);
    });

    function isAntique() { return category.value === 'antiques'; }
    function hasStory() { return !result.hidden && !!(text.value.trim() || period.value); }
    function sync() {
        $('story-card').hidden = !isAntique();
        if (!isAntique() && box.open) box.close();
        $('story-open').textContent = hasStory() ? 'Read or change the story' : 'Add a story';
        $('story-card-text').textContent = hasStory() ? 'Your story is ready and will be sent with the listing.' : 'Optional. A short story helps buyers feel close to an antique.';
        $('story-photo').hidden = !!(upload.files.length || savedPhoto);
        $('story-done').hidden = !hasStory();
    }
    function show() { sync(); if (!box.open) { box.showModal(); box.scrollTop = 0; } }
    function say(message, tone) { status.textContent = message; status.dataset.tone = tone || ''; }

    function drawSigns() {
        chips.replaceChildren();
        $('story-signs-row').hidden = !signs.length || period.value !== guessed;
        signs.forEach(function (key) {
            var chip = document.createElement('button'), name = document.createElement('span'), cross = document.createElement('span');
            chip.type = 'button'; chip.title = 'Remove this detail';
            name.textContent = window.NostalgiaStory.signs[key]; cross.textContent = '×'; cross.setAttribute('aria-hidden', 'true');
            chip.append(name, cross);
            chip.addEventListener('click', function () { signs = signs.filter(function (other) { return other !== key; }); drawSigns(); });
            chips.appendChild(chip);
        });
    }

    async function photo() {
        if (upload.files[0]) return window.NostalgiaPhoto.small(upload.files[0]);
        if (!savedPhoto) return null;
        var response = await fetch(savedPhoto);
        return window.NostalgiaPhoto.small(await response.blob());
    }

    async function estimate() {
        var picture = await photo();
        if (!picture) return false;
        var body = new FormData();
        body.append('photo', picture, 'photo.jpg');
        var answer = await window.NostalgiaAPI.request('/listings/antique-estimate', { method: 'POST', body: body });
        kind = answer.kind;
        // An age the seller chose stays.
        if (period.value === guessed) { guessed = answer.period === 'unknown' ? '' : answer.period; period.value = guessed; signs = answer.signs; }
        return true;
    }

    async function write() {
        var answers = { title: $('item-title').value.trim(), origin: notes.origin.value.trim(), owner: notes.owner.value.trim(), memory: notes.memory.value.trim() };
        if (!answers.origin && !answers.owner && !answers.memory) return false;
        text.value = (await window.NostalgiaAPI.request('/listings/antique-story', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(answers) })).story;
        return true;
    }

    button.addEventListener('click', async function () {
        if (busy) return;
        var hasNotes = Object.keys(notes).some(function (key) { return notes[key].value.trim(); });
        if (!hasNotes && !upload.files.length && !savedPhoto) { say('Answer a question or add a photo first.', 'bad'); return; }
        if (hasNotes && text.value.trim() && !await window.NostalgiaDialogs.confirm('The story you have now will be replaced.', { title: 'Write it again?', confirmText: 'Write again' })) return;
        busy = true; button.disabled = true;
        say('Working on it. This takes a few seconds…');
        // One after the other, because the model answers one question at a time. A problem with one does not stop the other.
        var problem = '', wrote = false, aged = false;
        try { wrote = await write(); } catch (error) { problem = error.message; }
        try { aged = await estimate(); } catch (error) { problem = problem || error.message; }
        result.hidden = false;
        drawSigns();
        if (problem) say(problem, 'bad');
        else if (wrote && aged) say('Done. Read the story and check the age. Change anything you like.', 'good');
        else if (wrote) say('Done. Read the story and change anything you like. Add a photo to get an estimated age.', 'good');
        else say('Here is an estimated age. Answer a question above to get a story too.', 'good');
        busy = false; button.disabled = false;
        sync();
        if (box.open) box.scrollTo({ top: button.offsetTop - $('story-close').parentNode.offsetHeight, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    });

    period.addEventListener('change', function () { drawSigns(); sync(); });
    text.addEventListener('input', sync);
    $('story-remove').addEventListener('click', function () {
        text.value = ''; period.value = ''; guessed = ''; signs = []; kind = 'other';
        result.hidden = true; say('The story was removed.'); sync();
    });
    // The story is optional: it is offered once the seller picks Antiques, and the card on the page opens it again.
    category.addEventListener('change', function () { sync(); if (isAntique() && !hasStory()) show(); });
    $('story-open').addEventListener('click', show);
    ['story-close', 'story-done'].forEach(function (id) { $(id).addEventListener('click', function () { box.close(); }); });
    box.addEventListener('click', function (event) { if (event.target === box) box.close(); });
    box.addEventListener('close', sync);
    $('story-photo-button').addEventListener('click', function () { upload.click(); });
    upload.addEventListener('change', function () { sync(); if (box.open && upload.files.length) say('Photo added.', 'good'); });
    // Removing a photo from its preview does not raise "change".
    document.addEventListener('click', function () { setTimeout(sync, 0); });
    // Raised when the form is filled in by the photo helper or with a saved listing.
    document.addEventListener('nostalgia:listing-filled', function (event) {
        sync();
        if (event.detail && event.detail.image) savedPhoto = event.detail.image;
        if (!event.detail || !event.detail.edit) return;
        window.NostalgiaAPI.request('/listings/' + encodeURIComponent(editId) + '/story').then(function (story) {
            loaded = true;
            if (!story) return;
            text.value = story.text || ''; kind = story.kind; signs = story.signs;
            period.value = story.period === 'unknown' ? '' : story.period;
            guessed = story.periodBySeller ? '' : period.value;
            result.hidden = false; drawSigns(); sync();
        }).catch(function () { say('The saved story could not be loaded. It will stay as it is.', 'bad'); });
    });

    window.NostalgiaStoryForm = {
        // null leaves the saved story as it is; an empty text removes it.
        value: function () {
            if (!loaded && !text.value.trim() && !period.value) return null;
            if (!isAntique() || result.hidden || (!text.value.trim() && !period.value)) return '';
            var bySeller = !!period.value && period.value !== guessed;
            return { text: text.value.trim(), period: period.value || 'unknown', periodBySeller: bySeller, kind: kind, signs: bySeller ? [] : signs };
        }
    };
    sync();
});
