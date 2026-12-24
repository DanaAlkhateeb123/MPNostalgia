(function () {
    'use strict';
    var auth = window.NostalgiaAuth;
    if (!auth) return;
    document.addEventListener('DOMContentLoaded', function () {
        auth.ready.then(function (user) {
        if (!user) { window.location.href = '../login/login.html'; return; }
        var passwordForm = document.getElementById('password-form');
        var passwordFeedback = document.getElementById('password-feedback');
        var preferenceForm = document.getElementById('preferences-form');
        var preferenceFeedback = document.getElementById('preferences-feedback');
        document.querySelectorAll('.settings-password-toggle').forEach(function (button) {
            button.addEventListener('click', function () {
                var input = button.closest('.settings-password-wrap').querySelector('input');
                var show = input.type === 'password';
                input.type = show ? 'text' : 'password';
                button.setAttribute('aria-pressed', String(show));
                button.setAttribute('aria-label', (show ? 'Hide ' : 'Show ') + (input.name === 'currentPassword' ? 'current password' : input.name === 'newPassword' ? 'new password' : 'confirmation password'));
            });
        });
        window.NostalgiaAPI.users.settings().then(function (prefs) {
            Object.keys(prefs || {}).forEach(function (key) { if (preferenceForm.elements[key]) preferenceForm.elements[key].checked = Boolean(prefs[key]); });
        }).catch(function (error) {
            preferenceFeedback.className = 'settings-feedback is-error';
            preferenceFeedback.textContent = error.message || 'Could not load your preferences.';
        });
        passwordForm.addEventListener('submit', async function (event) {
            event.preventDefault(); passwordFeedback.className = 'settings-feedback'; passwordFeedback.textContent = '';
            var current = passwordForm.elements.currentPassword.value, next = passwordForm.elements.newPassword.value, confirm = passwordForm.elements.confirmPassword.value;
            if (next.length < 10) { passwordFeedback.textContent = 'Your new password must be at least 10 characters.'; passwordFeedback.classList.add('is-error'); return; }
            if (next !== confirm) { passwordFeedback.textContent = 'The new passwords do not match.'; passwordFeedback.classList.add('is-error'); return; }
            if (current === next) { passwordFeedback.textContent = 'Choose a new password different from your current one.'; passwordFeedback.classList.add('is-error'); return; }
            try {
                await window.NostalgiaAPI.users.changePassword({ currentPassword: current, newPassword: next });
                passwordForm.reset();
                passwordFeedback.textContent = 'Your password has been updated.'; passwordFeedback.classList.add('is-success');
            } catch (error) { passwordFeedback.textContent = error.message || 'Could not update your password. Please try again.'; passwordFeedback.classList.add('is-error'); }
        });
        preferenceForm.addEventListener('submit', async function (event) {
            event.preventDefault();
            var nextPrefs = {};
            ['orderUpdates', 'listingUpdates', 'auctionUpdates', 'newsUpdates'].forEach(function (key) { nextPrefs[key] = preferenceForm.elements[key].checked; });
            try { await window.NostalgiaAPI.users.saveSettings(nextPrefs); preferenceFeedback.className = 'settings-feedback is-success'; preferenceFeedback.textContent = 'Your notification preferences have been saved.'; }
            catch (error) { preferenceFeedback.className = 'settings-feedback is-error'; preferenceFeedback.textContent = error.message || 'Could not save your preferences.'; }
        });
        });
    });
})();
