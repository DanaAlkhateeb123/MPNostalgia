(function () {
    var currentProfile = null;
    function readProfile() { return currentProfile || { firstName: '', lastName: '', name: '', email: '', phone: '', gender: '', city: '', photo: '' }; }

    function initials(profile) {
        var name = profile.name || [profile.firstName, profile.lastName].filter(Boolean).join(' ') || 'Nostalgia';
        return name.trim().split(/\s+/).slice(0, 2).map(function (part) { return part.charAt(0); }).join('').toUpperCase();
    }

    function setAvatar(image, fallback, photo, letters) {
        fallback.textContent = letters;
        if (!photo) {
            image.hidden = true;
            image.removeAttribute('src');
            fallback.hidden = false;
            return;
        }
        image.src = photo;
        image.hidden = false;
        fallback.hidden = true;
        image.onerror = function () { image.hidden = true; fallback.hidden = false; };
    }

    function renderProfile(profile) {
        profile = profile || readProfile();
        var fullName = [profile.firstName, profile.lastName].filter(Boolean).join(' ') || profile.name || 'Nostalgia member';
        var letter = initials(Object.assign({}, profile, { name: fullName }));
        document.getElementById('profile-name').textContent = fullName;
        document.getElementById('detail-name').textContent = fullName;
        document.getElementById('detail-email').textContent = profile.email || 'Not added yet';
        document.getElementById('detail-phone').textContent = profile.phone || 'Not added yet';
        document.getElementById('detail-gender').textContent = profile.gender || 'Not added yet';
        document.getElementById('detail-city').textContent = profile.city ? profile.city + ', Jordan' : 'Not added yet';
        var joined = profile.createdAt || profile.memberSince;
        document.getElementById('profile-member-since').textContent = 'Member since ' + (joined && Number.isFinite(window.NostalgiaTime.parse(joined)) ? window.NostalgiaTime.date(joined, { month: 'long', year: 'numeric' }) : '—');
        var verified = document.getElementById('profile-verified');
        if (verified) verified.hidden = !Boolean(profile.isVerified);
        setAvatar(document.getElementById('profile-avatar'), document.getElementById('profile-initials'), profile.photo, letter);
    }

    function compressPhoto(file) {
        return new Promise(function (resolve) {
            var url = URL.createObjectURL(file);
            var image = new Image();
            image.onload = function () {
                var scale = Math.min(1, 420 / Math.max(image.naturalWidth, image.naturalHeight));
                var canvas = document.createElement('canvas');
                canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
                canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
                canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
                URL.revokeObjectURL(url);
                canvas.toBlob(function (blob) {
                    if (!blob) { resolve(null); return; }
                    resolve(blob);
                }, 'image/jpeg', .82);
            };
            image.onerror = function () { URL.revokeObjectURL(url); resolve(null); };
            image.src = url;
        });
    }

    document.addEventListener('DOMContentLoaded', function () {
        var dialog = document.getElementById('profile-edit-dialog');
        var form = document.getElementById('edit-profile-form');
        var photoInput = document.getElementById('edit-photo');
        var phoneInput = document.getElementById('edit-phone');
        var phoneError = document.getElementById('edit-phone-error');
        var editPhoto = document.getElementById('edit-avatar');
        var editInitials = document.getElementById('edit-initials');
        var selectedPhoto = null;

        function fillEditForm(profile) {
            document.getElementById('edit-first-name').value = profile.firstName || '';
            document.getElementById('edit-last-name').value = profile.lastName || '';
            document.getElementById('edit-email').value = profile.email || '';
            document.getElementById('edit-phone').value = profile.phone || '';
            document.getElementById('edit-gender').value = profile.gender || '';
            document.getElementById('edit-city').value = profile.city || '';
            setAvatar(editPhoto, editInitials, profile.photo, initials(profile));
            phoneInput.removeAttribute('aria-invalid');
            phoneError.textContent = '';
        }

        function validateJordanPhone() {
            var value = phoneInput.value.trim();
            var valid = window.NostalgiaJordanPhone && window.NostalgiaJordanPhone.isValid(value);
            phoneInput.setAttribute('aria-invalid', valid ? 'false' : 'true');
            phoneError.textContent = valid ? '' : 'Enter a valid Jordanian mobile number, e.g. 079 123 4567 or +962 79 123 4567.';
            return valid;
        }
        phoneInput.addEventListener('blur', validateJordanPhone);
        phoneInput.addEventListener('input', function () {
            if (phoneInput.getAttribute('aria-invalid') === 'true' || !phoneInput.value.trim()) validateJordanPhone();
        });

        function openEditor() {
            fillEditForm(readProfile());
            selectedPhoto = null;
            photoInput.value = '';
            dialog.showModal();
        }
        document.getElementById('edit-profile').addEventListener('click', openEditor);
        document.querySelectorAll('[data-edit-profile]').forEach(function (button) { button.addEventListener('click', openEditor); });
        document.querySelectorAll('[data-photo-edit]').forEach(function (button) { button.addEventListener('click', function () { openEditor(); window.setTimeout(function () { photoInput.click(); }, 80); }); });
        document.getElementById('banner-photo-edit').addEventListener('click', function (event) { event.stopPropagation(); openEditor(); window.setTimeout(function () { photoInput.click(); }, 80); });
        document.getElementById('cancel-edit').addEventListener('click', function () { dialog.close(); });
        dialog.addEventListener('click', function (event) {
            if (event.target === dialog) dialog.close();
        });
        photoInput.addEventListener('change', function () {
            var file = photoInput.files && photoInput.files[0];
            if (!file) return;
            selectedPhoto = file;
            var previewUrl = URL.createObjectURL(file);
            setAvatar(editPhoto, editInitials, previewUrl, initials(readProfile()));
        });

        form.addEventListener('submit', async function (event) {
            event.preventDefault();
            if (!validateJordanPhone()) { phoneInput.focus(); return; }
            var photoFile = selectedPhoto ? await compressPhoto(selectedPhoto) : null;
            var nextProfile = {
                firstName: document.getElementById('edit-first-name').value.trim(),
                lastName: document.getElementById('edit-last-name').value.trim(),
                phone: document.getElementById('edit-phone').value.trim(),
                gender: document.getElementById('edit-gender').value,
                city: document.getElementById('edit-city').value
            };

            try {
                var savedProfile = await window.NostalgiaAPI.users.updateProfile(nextProfile, photoFile);
                currentProfile = Object.assign({}, savedProfile || nextProfile, { photo: savedProfile && (savedProfile.photoUrl || savedProfile.photo) || (photoFile ? URL.createObjectURL(photoFile) : readProfile().photo) });
            } catch (error) {
                await window.NostalgiaDialogs.alert(error.message || 'Your changes could not be saved. Please try again.', { title: 'Profile not updated', tone: 'error' });
                return;
            }

            renderProfile(currentProfile);
            window.dispatchEvent(new Event('nostalgia-auth-changed'));
            dialog.close();
        });

        window.NostalgiaAPI.users.me().then(function (profile) {
            currentProfile = Object.assign({}, profile || {}, { photo: profile && (profile.photoUrl || profile.photo) || '' });
            renderProfile(currentProfile);
        }).catch(async function (error) {
            renderProfile();
            await window.NostalgiaDialogs.alert(error.message || 'We couldn’t load your profile. Please refresh and try again.', { title: 'Profile unavailable', tone: 'error' });
        });
    });
})();
