(function () {
    const api = window.NostalgiaAPI;
    const list = document.getElementById('couriers-list');
    const notice = document.getElementById('courier-admin-toast');
    const form = document.getElementById('create-courier');
    const password = document.getElementById('courier-password');
    const phone = document.getElementById('courier-phone');
    const passwordModal = document.getElementById('courier-password-modal');
    const passwordRules = {
        length: value => value.length >= 10,
        unique: value => new Set(value.split('')).size >= 3,
        digit: value => /\d/.test(value),
        uppercase: value => /[A-Z]/.test(value),
        lowercase: value => /[a-z]/.test(value)
    };
    let timer;

    function esc(value) {
        return String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
    }
    function toast(message) {
        notice.textContent = message;
        notice.classList.add('show');
        clearTimeout(timer);
        timer = setTimeout(() => notice.classList.remove('show'), 3500);
    }
    function validatePassword(input, box) {
        const value = input.value;
        Object.entries(passwordRules).forEach(([rule, passes]) => {
            const item = box.querySelector(`[data-rule="${rule}"]`);
            const valid = passes(value);
            item.classList.toggle('valid', valid);
            item.classList.toggle('missing', value.length > 0 && !valid);
            item.setAttribute('aria-label', `${valid ? 'Met' : 'Missing'}: ${item.textContent.trim()}`);
        });
        input.setCustomValidity(Object.values(passwordRules).every(check => check(value)) ? '' : 'Complete all password requirements shown below.');
    }
    function normalizedPhone(value) {
        return value.trim().replace(/[\s().-]/g, '');
    }
    function validatePhone() {
        const compact = normalizedPhone(phone.value);
        const valid = /^(?:07[789]\d{7}|(?:\+962|00962|962)7[789]\d{7})$/.test(compact);
        const help = document.getElementById('courier-phone-help');
        const prefixValid = /^(?:07[789]|(?:\+962|00962|962)7[789])/.test(compact);
        help.classList.toggle('valid', valid);
        help.classList.toggle('invalid', compact.length > 0 && !valid);
        if (!compact) help.textContent = 'Use 077, 078, or 079, or an international format such as +962 79 123 4567.';
        else if (valid) help.textContent = 'Valid Jordanian mobile number.';
        else if (!prefixValid) help.textContent = 'The number must start with 077, 078, or 079 (or the equivalent +962 format).';
        else help.textContent = 'The prefix is correct; add the remaining digits to complete the number.';
        phone.setCustomValidity(valid ? '' : 'Enter a valid Jordanian mobile number, e.g. 079 123 4567 or +962 79 123 4567.');
        return valid;
    }
    const search = document.getElementById('courier-search');
    const filter = document.getElementById('courier-filter');
    const count = document.getElementById('courier-count');
    function filterAccounts() {
        const query = search.value.trim().toLowerCase();
        let visible = 0;
        const cards = [...list.querySelectorAll('[data-id]')];
        cards.forEach(card => {
            const status = card.dataset.active === 'true' ? 'active' : 'inactive';
            const match = (filter.value === 'all' || filter.value === status) &&
                (!query || (card.textContent + ' ' + [...card.querySelectorAll('input')].map(input => input.value).join(' ')).toLowerCase().includes(query));
            card.hidden = !match;
            if (match) visible++;
        });
        count.textContent = visible + ' of ' + cards.length + ' accounts';
        let empty = document.getElementById('courier-filter-empty');
        if (!empty) { empty = document.createElement('p'); empty.id = 'courier-filter-empty'; empty.textContent = 'No accounts match your filters.'; list.after(empty); }
        empty.hidden = visible > 0 || cards.length === 0;
    }
    search.addEventListener('input', filterAccounts);
    filter.addEventListener('change', filterAccounts);
    async function load() {
        try {
            const rows = (await api.admin.couriers.list()).slice().sort((a, b) => (Date.parse(b.createdAt) || 0) - (Date.parse(a.createdAt) || 0) || b.id - a.id);
            list.innerHTML = rows.length ? rows.map(c => `<article class="courier-row courier-account-card" data-id="${c.id}" data-active="${c.isActive}"><div class="courier-account-top"><div><span class="courier-account-label">COURIER ACCOUNT</span><h3>${esc(c.firstName)} ${esc(c.lastName)}</h3></div><span class="account-state ${c.isActive ? 'is-active' : 'is-disabled'}"><i></i>${c.isActive ? 'Account active' : 'Account deactivated'}</span></div><div class="courier-account-fields"><label>First name<input data-first placeholder="First name" value="${esc(c.firstName)}"></label><label>Last name<input data-last placeholder="Last name" value="${esc(c.lastName)}"></label><label>Mobile number<input data-phone placeholder="Jordanian mobile number" value="${esc(c.phone || '')}"></label></div><div class="courier-account-meta"><span class="account-email"><small>Email</small><strong>${esc(c.email)}</strong></span><span class="account-metric"><small>Active deliveries</small><strong>${c.activeDeliveries}</strong></span><span class="account-metric"><small>Completed deliveries</small><strong>${c.completedDeliveries}</strong></span></div><div class="courier-account-actions"><button class="btn-admin btn-save-courier" data-save="${c.id}">Save changes</button><button class="btn-account-toggle ${c.isActive ? 'deactivate' : 'activate'}" data-toggle="${c.id}" data-next="${!c.isActive}">${c.isActive ? 'Deactivate account' : 'Activate account'}</button><button class="btn-reset-password" data-reset-open="${c.id}" data-name="${esc(c.firstName)} ${esc(c.lastName)}">Reset password</button></div></article>`).join('') : '<div class="courier-empty"><span>✦</span><strong>No Courier accounts yet</strong><p>Create the first delivery team account using the form above.</p></div>';
            filterAccounts();
        } catch (error) {
            list.textContent = error.message || 'Could not load couriers.';
        }
    }

    password.addEventListener('input', () => validatePassword(password, document.getElementById('courier-password-requirements')));
    phone.addEventListener('input', validatePhone);
    form.addEventListener('submit', async event => {
        event.preventDefault();
        validatePassword(password, document.getElementById('courier-password-requirements'));
        validatePhone();
        if (!form.reportValidity()) return;
        const values = new FormData(form);
        try {
            await api.admin.couriers.create({ firstName: values.get('firstName'), lastName: values.get('lastName'), email: values.get('courierEmail'), phone: values.get('phone'), password: values.get('courierPassword') });
            form.reset();
            validatePassword(password, document.getElementById('courier-password-requirements'));
            validatePhone();
            toast('Courier account created.');
            load();
        } catch (error) {
            toast(error.message || 'Could not create the account.');
        }
    });
    list.addEventListener('click', async event => {
        const openReset = event.target.closest('[data-reset-open]');
        if (openReset) {
            passwordModal.innerHTML = `<div class="courier-modal-backdrop"><section class="courier-modal-card" role="dialog" aria-modal="true" aria-labelledby="reset-modal-title"><button type="button" class="courier-modal-close" data-modal-close aria-label="Close">×</button><span class="courier-modal-icon" aria-hidden="true">✦</span><p class="courier-create-kicker">ACCOUNT SECURITY</p><h2 id="reset-modal-title">Reset Courier password</h2><p class="courier-modal-description">Set a new temporary password for <strong>${esc(openReset.dataset.name)}</strong>. The Courier’s current password cannot be viewed.</p><form class="courier-reset-form" data-reset-form="${openReset.dataset.resetOpen}" autocomplete="off"><label class="courier-field"><span>New temporary password</span><input type="text" name="newPassword" data-reset-password autocomplete="new-password" autocapitalize="off" spellcheck="false" placeholder="Enter a new password" minlength="10" required></label><div class="password-requirements" data-reset-requirements aria-live="polite"><p>Password requirements</p><ul><li data-rule="length">At least 10 characters</li><li data-rule="unique">At least 3 different characters</li><li data-rule="digit">At least 1 number</li><li data-rule="uppercase">At least 1 uppercase letter</li><li data-rule="lowercase">At least 1 lowercase letter</li></ul><small>No symbol is required.</small></div><div class="reset-modal-success" hidden role="status"></div><div class="courier-reset-actions"><button type="button" class="btn-modal-secondary" data-modal-close>Cancel</button><button type="submit" class="btn-modal-primary">Set new password</button></div></form></section></div>`;
            passwordModal.classList.add('open');
            passwordModal.setAttribute('aria-hidden', 'false');
            const resetInput = passwordModal.querySelector('[data-reset-password]');
            resetInput.focus();
            return;
        }
        if (event.target.closest('[data-modal-close]')) {
            closePasswordModal();
            return;
        }
        const button = event.target.closest('[data-save], [data-toggle]');
        if (!button) return;
        const row = button.closest('[data-id]');
        const isToggle = button.hasAttribute('data-toggle');
        const isActive = isToggle ? button.dataset.next === 'true' : row.dataset.active === 'true';
        button.disabled = true;
        try {
            await api.admin.couriers.update(Number(row.dataset.id), {
                firstName: row.querySelector('[data-first]').value,
                lastName: row.querySelector('[data-last]').value,
                phone: row.querySelector('[data-phone]').value,
                isActive
            });
            toast(isToggle ? `Courier account ${isActive ? 'activated' : 'deactivated'}.` : 'Courier details saved.');
            load();
        } catch (error) {
            button.disabled = false;
            toast(error.message || 'Could not update the account.');
        }
    });
    function closePasswordModal() {
        passwordModal.classList.remove('open');
        passwordModal.setAttribute('aria-hidden', 'true');
        passwordModal.innerHTML = '';
    }
    passwordModal.addEventListener('click', async event => {
        if (event.target.closest('[data-modal-close]') || event.target.matches('.courier-modal-backdrop')) { closePasswordModal(); return; }
        if (event.target.closest('[data-copy-reset]')) {
            const input = passwordModal.querySelector('[data-reset-password]');
            try { await navigator.clipboard.writeText(input.value); toast('Temporary password copied. Share it with the Courier securely.'); }
            catch { input.select(); toast('Password selected. Copy it and share it with the Courier securely.'); }
        }
    });
    document.addEventListener('keydown', event => { if (event.key === 'Escape' && passwordModal.classList.contains('open')) closePasswordModal(); });
    passwordModal.addEventListener('input', event => { if (event.target.matches('[data-reset-password]')) validatePassword(event.target, passwordModal.querySelector('[data-reset-requirements]')); });
    passwordModal.addEventListener('submit', async event => {
        const resetForm = event.target.closest('[data-reset-form]');
        if (!resetForm) return;
        event.preventDefault();
        const input = resetForm.querySelector('[data-reset-password]');
        validatePassword(input, resetForm.querySelector('[data-reset-requirements]'));
        if (!resetForm.reportValidity()) return;
        const submit = resetForm.querySelector('[type="submit"]');
        submit.disabled = true;
        try {
            await api.admin.couriers.resetPassword(Number(resetForm.dataset.resetForm), input.value);
            submit.hidden = true;
            resetForm.querySelector('[data-modal-close].btn-modal-secondary').textContent = 'Close';
            const success = resetForm.querySelector('.reset-modal-success');
            success.hidden = false;
            success.innerHTML = `<strong>Password updated successfully.</strong><span>Share the temporary password with the Courier through a private channel.</span><button type="button" class="btn-copy-reset" data-copy-reset>Copy password</button>`;
            toast('Courier password reset successfully.');
        } catch (error) {
            submit.disabled = false;
            toast(error.message || 'Could not reset the Courier password.');
        }
    });
    validatePassword(password, document.getElementById('courier-password-requirements'));
    validatePhone();
    load();
})();
