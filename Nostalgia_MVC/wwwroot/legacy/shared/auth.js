/* Server session identity shared by protected pages and account navigation. */
(function () {
    'use strict';
    if (window.NostalgiaAuth) return;
    var user = null;
    var ready;
    var loginDialog = null;

    function signInUrl(mode) {
        var url = new URL('../login/login.html', window.location.href);
        if (mode === 'register') url.searchParams.set('mode', 'register');
        url.searchParams.set('returnUrl', window.location.pathname + window.location.search + window.location.hash);
        return url.href;
    }

    function promptLogin(message) {
        if (!loginDialog) {
            var style = document.createElement('style');
            style.textContent = '.nostalgia-auth-prompt{width:min(440px,calc(100% - 32px));padding:30px;border:1px solid #e6ddd7;border-radius:22px;background:#fcf8f4;color:#292322;box-shadow:0 24px 80px rgba(41,35,34,.24);font-family:Arial,sans-serif}.nostalgia-auth-prompt::backdrop{background:rgba(41,35,34,.52);backdrop-filter:blur(3px)}.nauth-head{display:flex;justify-content:space-between;align-items:center}.nauth-mark{display:grid;place-items:center;width:48px;height:48px;border-radius:16px;background:#f0e5d2;color:#8a6424;font-size:23px}.nauth-close{border:0;background:transparent;color:#817471;font-size:26px;cursor:pointer}.nauth-eyebrow{margin:22px 0 6px;color:#8e3b46;font-size:10px;font-weight:700;letter-spacing:.16em}.nostalgia-auth-prompt h2{margin:0;font-family:Georgia,serif;font-size:27px;font-weight:500;line-height:1.2}.nauth-message{margin:10px 0 22px;color:#716661;font-size:14px;line-height:1.65}.nauth-actions{display:grid;gap:10px}.nauth-actions a{display:flex;min-height:46px;justify-content:center;align-items:center;border-radius:999px;font-size:14px;font-weight:700;text-decoration:none}.nauth-signin{background:#432421;color:#fff}.nauth-register{border:1px solid #d9c8b8;color:#432421}.nauth-later{display:block;margin:14px auto 0;padding:8px 12px;border:0;background:transparent;color:#817471;font-size:13px;cursor:pointer}.nauth-actions a:focus-visible,.nauth-later:focus-visible,.nauth-close:focus-visible{outline:3px solid #d3ad67;outline-offset:3px}';
            document.head.appendChild(style);
            loginDialog = document.createElement('dialog');
            loginDialog.className = 'nostalgia-auth-prompt';
            loginDialog.setAttribute('aria-labelledby', 'nauth-title');
            loginDialog.innerHTML = '<div class="nauth-head"><span class="nauth-mark" aria-hidden="true">♡</span><button class="nauth-close" type="button" aria-label="Close">×</button></div><p class="nauth-eyebrow">YOUR NOSTALGIA ACCOUNT</p><h2 id="nauth-title">Sign in to continue</h2><p class="nauth-message"></p><div class="nauth-actions"><a class="nauth-signin">Sign in</a><a class="nauth-register">Create an account</a></div><button class="nauth-later" type="button">Maybe later</button>';
            document.body.appendChild(loginDialog);
            loginDialog.querySelector('.nauth-close').addEventListener('click', dismissLoginPrompt);
            loginDialog.querySelector('.nauth-later').addEventListener('click', dismissLoginPrompt);
            loginDialog.addEventListener('cancel', function (event) { event.preventDefault(); dismissLoginPrompt(); });
        }
        loginDialog.querySelector('.nauth-message').textContent = message || 'Sign in or create an account to continue with this action.';
        loginDialog.querySelector('.nauth-signin').href = signInUrl('login');
        loginDialog.querySelector('.nauth-register').href = signInUrl('register');
        if (!loginDialog.open) loginDialog.showModal();
        return loginDialog;
    }

    function dismissLoginPrompt() {
        if (loginDialog && loginDialog.open) loginDialog.close();
        if (document.body && document.body.dataset.requireAuth === 'true') {
            window.location.replace(new URL('../home/home.html', window.location.href).href);
        }
    }

    function normalize(value) {
        if (!value || !value.email) return null;
        var roles = Array.isArray(value.roles) ? value.roles : [];
        return Object.assign({}, value, {
            id: value.id,
            name: [value.firstName, value.lastName].filter(Boolean).join(' ').trim(),
            phone: value.phone || value.phoneNumber || '',
            photo: value.photo || value.profilePhoto || '',
            role: roles.some(function (role) { return String(role).toUpperCase() === 'ADMIN'; }) ? 'ADMIN'
                : roles.some(function (role) { return String(role).toUpperCase() === 'COURIER'; }) ? 'COURIER' : (roles[0] || 'USER')
        });
    }

    function refresh() {
        ready = fetch('/api/auth/me', { credentials: 'include', cache: 'no-store', headers: { Accept: 'application/json' } })
            .then(function (response) { return response.ok ? response.json() : null; })
            .then(function (record) { user = normalize(record); window.dispatchEvent(new Event('nostalgia-auth-updated')); return user; })
            .catch(function () { user = null; window.dispatchEvent(new Event('nostalgia-auth-updated')); return null; });
        return ready;
    }

    function enforcePageAuthentication() {
        (ready || refresh()).then(function (currentUser) {
            if (currentUser && String(currentUser.role).toUpperCase() === 'COURIER'
                && !window.location.pathname.toLowerCase().includes('/legacy/courier/')) {
                window.location.replace('/legacy/courier/dashboard');
                return;
            }
            if (document.body && document.body.dataset.requireAuth === 'true' && !currentUser)
                promptLogin('Sign in to view this page and continue with your account.');
        });
    }

    function isAdmin(value) {
        value = value || user;
        return Boolean(value && String(value.role || '').toUpperCase() === 'ADMIN');
    }

    function isCourier(value) {
        value = value || user;
        return Boolean(value && String(value.role || '').toUpperCase() === 'COURIER');
    }

    window.NostalgiaAuth = { getUser: function () { return user; }, isAdmin: isAdmin, isCourier: isCourier, refresh: refresh, requireUser: enforcePageAuthentication, promptLogin: promptLogin, get ready() { return ready; } };
    refresh();
    window.addEventListener('nostalgia-auth-changed', refresh);
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', enforcePageAuthentication);
    else enforcePageAuthentication();
})();
