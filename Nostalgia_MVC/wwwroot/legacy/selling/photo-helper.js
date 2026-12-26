/* "Start with a photo": suggests the listing details from the first photo. The seller reviews everything before sending. */
document.addEventListener('DOMContentLoaded', function () {
    var box = document.getElementById('photo-helper');
    // An edited listing already has its details.
    if (!box || new URLSearchParams(window.location.search).get('edit')) return;
    box.hidden = false;
    var upload = document.getElementById('photo-upload');
    var button = document.getElementById('photo-helper-button');
    var label = button.querySelector('span');
    var status = document.getElementById('photo-helper-status');
    var fields = {
        title: document.getElementById('item-title'), categoryKey: document.getElementById('category'),
        conditionKey: document.getElementById('condition'), material: document.getElementById('material'), description: document.getElementById('item-description')
    };
    var note = document.getElementById('condition-note');
    var suggested = {}, waiting = false, busy = false;

    function say(text, tone) { status.textContent = text; status.dataset.tone = tone || ''; }
    function buttonText() { label.textContent = upload.files.length ? 'Fill in from my photo' : 'Choose a photo'; }

    function clearMark(field) { var holder = field.closest('.sell-field'); if (holder) holder.classList.remove('is-suggested'); }

    // Only empty fields, or our own earlier suggestion, are filled. What the seller wrote stays.
    function fill(result) {
        var count = 0;
        Object.keys(fields).forEach(function (key) {
            var field = fields[key], value = result[key];
            if (!value || (field.value.trim() && field.value !== suggested[key])) return;
            field.value = value;
            if (field.value !== value) { field.value = ''; return; }
            suggested[key] = value;
            field.closest('.sell-field').classList.add('is-suggested');
            count++;
        });
        document.dispatchEvent(new CustomEvent('nostalgia:listing-filled'));
        return count;
    }

    async function read() {
        var file = upload.files[0];
        if (busy || !file) return;
        busy = true;
        button.disabled = true;
        box.classList.add('is-reading');
        say('Looking at your photo. This takes a few seconds…');
        try {
            var body = new FormData();
            body.append('photo', await window.NostalgiaPhoto.small(file), 'photo.jpg');
            body.append('language', document.documentElement.lang === 'ar' ? 'ar' : 'en');
            var result = await window.NostalgiaAPI.request('/listings/photo-suggestion', { method: 'POST', body: body });
            // The seller may have removed or changed the photo meanwhile.
            if (upload.files[0] !== file) { say('The photo changed. Press the button to read the new one.'); return; }
            var filled = fill(result);
            note.hidden = !(result.checkCondition && fields.conditionKey.value === result.conditionKey);
            if (filled) say('Done. Check the marked fields, especially the condition, then add any flaws, the price and the location.', 'good');
            else say('Your details are already filled in, so nothing was changed.');
        } catch (error) {
            say(error.message || 'The photo helper is not available right now. You can fill in the details yourself.', 'bad');
        } finally {
            busy = false;
            button.disabled = false;
            box.classList.remove('is-reading');
        }
    }

    button.addEventListener('click', function () {
        if (upload.files.length) { read(); return; }
        waiting = true;
        upload.click();
    });
    upload.addEventListener('cancel', function () { waiting = false; });
    upload.addEventListener('change', function () {
        buttonText();
        if (waiting && upload.files.length) read();
        waiting = false;
    });
    // Removing a photo from its preview does not raise "change".
    document.addEventListener('click', function () { setTimeout(buttonText, 0); });
    fields.conditionKey.addEventListener('change', function () { note.hidden = true; });
    Object.keys(fields).forEach(function (key) {
        ['input', 'change'].forEach(function (name) { fields[key].addEventListener(name, function () { clearMark(fields[key]); }); });
    });
});
