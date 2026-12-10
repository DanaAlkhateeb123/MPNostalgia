window.initCompleteProfileForm = function (root, options) {
    root = root || document;
    options = options || {};

    var input = root.querySelector('#photo');
    var preview = root.querySelector('#photo-preview');
    var empty = root.querySelector('#photo-empty');
    var form = root.querySelector('#profile-form');
    var email = root.querySelector('#email');
    var firstName = root.querySelector('#firstName');
    var lastName = root.querySelector('#lastName');
    var gender = root.querySelector('#gender');
    var phone = root.querySelector('#phone');
    var phoneError = root.querySelector('#phone-error');
    var city = root.querySelector('#citySelect');
    if (!form || form.dataset.initialized === 'true') return;
    form.dataset.initialized = 'true';

    var selectedPhoto = null;
    var previewUrl = null;
    var account = null;

    account = window.NostalgiaAuth && window.NostalgiaAuth.getUser() || {};
    function fillProfile(profile) {
        account = Object.assign({}, account, profile || {});
        if (account.email) email.value = account.email;
        if (account.firstName) firstName.value = account.firstName;
        if (account.lastName) lastName.value = account.lastName;
        if (account.gender) gender.value = account.gender;
        if (account.phone && phone) phone.value = account.phone;
        if (account.city && city) city.value = account.city;
        if (account.photo) {
            preview.src = account.photo;
            preview.hidden = false;
            empty.hidden = true;
        }
    }
    fillProfile(account);
    if (window.NostalgiaAPI) window.NostalgiaAPI.users.me().then(fillProfile).catch(function () {});

    function validateJordanPhone() {
        var valid = window.NostalgiaJordanPhone && window.NostalgiaJordanPhone.isValid(phone.value);
        phone.setAttribute('aria-invalid', valid ? 'false' : 'true');
        phoneError.textContent = valid ? '' : 'Enter a valid Jordanian mobile number, e.g. 079 123 4567 or +962 79 123 4567.';
        return valid;
    }
    phone.addEventListener('blur', validateJordanPhone);
    phone.addEventListener('input', function () {
        if (phone.getAttribute('aria-invalid') === 'true') validateJordanPhone();
    });

    input.addEventListener('change', function () {
        var file = input.files && input.files[0];
        if (!file) return;
        selectedPhoto = file;
        if (previewUrl) URL.revokeObjectURL(previewUrl);
        previewUrl = URL.createObjectURL(file);
        preview.src = previewUrl;
        preview.hidden = false;
        empty.hidden = true;
    });

    function compressPhoto(file) {
        return new Promise(function (resolve) {
            var sourceUrl = URL.createObjectURL(file);
            var image = new Image();
            image.onload = function () {
                var scale = Math.min(1, 320 / Math.max(image.naturalWidth, image.naturalHeight));
                var canvas = document.createElement('canvas');
                canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
                canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
                canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
                URL.revokeObjectURL(sourceUrl);
                canvas.toBlob(function (blob) { resolve(blob || null); }, 'image/jpeg', .82);
            };
            image.onerror = function () { URL.revokeObjectURL(sourceUrl); resolve(''); };
            image.src = sourceUrl;
        });
    }

    form.addEventListener('submit', async function (event) {
        event.preventDefault();
        if (!validateJordanPhone()) { phone.focus(); return; }
        var photo = selectedPhoto ? await compressPhoto(selectedPhoto) : null;
        var profile = {
            firstName: firstName.value.trim(),
            lastName: lastName.value.trim(),
            gender: gender.value,
            email: email.value.trim(),
            phone: phone ? phone.value.trim() : '',
            city: city ? city.value : ''
        };
        try { await window.NostalgiaAPI.users.updateProfile(profile, photo); }
        catch (error) { await window.NostalgiaDialogs.alert(error.message || 'Your profile could not be saved. Please check your details and try again.', { title: 'Profile not saved', tone: 'error' }); return; }

        window.dispatchEvent(new Event('nostalgia-auth-changed'));
        if (options.modal) {
            var dialog = root.closest('dialog');
            if (dialog && dialog.open) dialog.close();
            return;
        }
        window.location.href = '../home/home.html';
    });
};

document.addEventListener('DOMContentLoaded', function () {
    window.initCompleteProfileForm(document, { modal: false });
});
