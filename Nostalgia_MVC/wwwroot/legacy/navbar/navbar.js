(function installNostalgiaTime() {
    if (window.NostalgiaTime) return;
    var zone = 'Asia/Amman';
    var formatter = new Intl.DateTimeFormat('en-GB-u-nu-latn', {
        timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit',
        hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23'
    });
    function parse(value) {
        if (value == null || value === '') return NaN;
        if (typeof value === 'string' && /^\d{4}-\d\d-\d\dT/.test(value) && !/(?:Z|[+-]\d{2}:?\d{2})$/i.test(value)) value += 'Z';
        return new Date(value).getTime();
    }
    function pad(value) { return String(value).padStart(2, '0'); }
    function partsAt(value) {
        var parts = formatter.formatToParts(new Date(value)), result = {};
        parts.forEach(function (part) { if (part.type !== 'literal') result[part.type] = Number(part.value); });
        return result;
    }
    function toInput(value) {
        var stamp = typeof value === 'number' ? value : parse(value);
        if (!Number.isFinite(stamp)) return '';
        var p = partsAt(stamp);
        return p.year + '-' + pad(p.month) + '-' + pad(p.day) + 'T' + pad(p.hour) + ':' + pad(p.minute);
    }
    function fromInput(value) {
        var match = /^(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d)$/.exec(String(value || ''));
        if (!match) return null;
        var desired = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]), Number(match[4]), Number(match[5]));
        var instant = desired;
        for (var i = 0; i < 3; i++) {
            var p = partsAt(instant);
            var displayed = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute);
            instant += desired - displayed;
        }
        var check = partsAt(instant);
        if (check.year !== Number(match[1]) || check.month !== Number(match[2]) || check.day !== Number(match[3]) || check.hour !== Number(match[4]) || check.minute !== Number(match[5])) return null;
        return new Date(instant).toISOString();
    }
    function format(value, options) {
        var stamp = typeof value === 'number' ? value : parse(value);
        if (!Number.isFinite(stamp)) return '';
        return new Intl.DateTimeFormat((window.NostalgiaLanguage && window.NostalgiaLanguage.get() === 'ar' ? 'ar-JO' : 'en-GB'), Object.assign({ timeZone: zone }, options || {})).format(new Date(stamp));
    }
    window.NostalgiaTime = {
        zone: zone,
        parse: parse,
        format: format,
        date: function (value, options) { return format(value, Object.assign({ day: '2-digit', month: 'short', year: 'numeric' }, options || {})); },
        dateTime: function (value, options) { return format(value, Object.assign({ day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }, options || {})); },
        time: function (value, options) { return format(value, Object.assign({ hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }, options || {})); },
        toInput: toInput,
        fromInput: fromInput,
        nowInput: function () { return toInput(Date.now()); }
    };
})();

(function installNostalgiaDialogs() {
    if (window.NostalgiaDialogs) return;

    var stylesheet = document.createElement('link');
    stylesheet.rel = 'stylesheet';
    stylesheet.href = '/legacy/shared/dialogs.css?v=2';
    document.head.appendChild(stylesheet);

    var titles = { success: 'All done', error: 'We couldn’t complete that', warning: 'Please check this', info: 'A quick note', confirm: 'Please confirm', danger: 'Are you sure?' };

    function open(options) {
        options = options || {};
        var type = options.type || 'alert';
        var tone = options.tone || (type === 'confirm' || type === 'prompt' ? 'confirm' : 'error');
        var dialog = document.createElement('dialog');
        dialog.className = 'nostalgia-message-dialog nostalgia-message-dialog--' + tone;
        dialog.setAttribute('aria-labelledby', 'nostalgia-message-title');

        var frame = document.createElement('div'); frame.className = 'nmd-frame';
        var top = document.createElement('div'); top.className = 'nmd-top';
        var close = document.createElement('button'); close.type = 'button'; close.className = 'nmd-close'; close.setAttribute('aria-label', 'Close message'); close.textContent = '×';
        var eyebrow = document.createElement('p'); eyebrow.className = 'nmd-eyebrow'; eyebrow.textContent = options.eyebrow || 'NOSTALGIA';
        top.append(eyebrow, close);
        var heading = document.createElement('h2'); heading.className = 'nmd-title'; heading.id = 'nostalgia-message-title'; heading.textContent = options.title || titles[tone] || 'Nostalgia';
        var body = document.createElement('p'); body.className = 'nmd-copy'; body.textContent = options.message || '';
        frame.append(top, heading, body);

        var field = null;
        var fieldError = null;
        if (type === 'prompt') {
            field = document.createElement('textarea'); field.className = 'nmd-input'; field.rows = 3;
            field.maxLength = options.maxLength || 500; field.placeholder = options.placeholder || 'Write a short reason…';
            field.setAttribute('aria-label', options.inputLabel || 'Your response');
            fieldError = document.createElement('p'); fieldError.className = 'nmd-field-error'; fieldError.hidden = true;
            fieldError.textContent = options.requiredMessage || 'Please enter a reason to continue.';
            frame.append(field, fieldError);
        }

        var actions = document.createElement('div'); actions.className = 'nmd-actions';
        var cancel = document.createElement('button'); cancel.type = 'button'; cancel.className = 'nmd-button nmd-button--quiet';
        cancel.textContent = options.cancelText || (type === 'alert' ? 'Got it' : 'Cancel');
        var accept = document.createElement('button'); accept.type = 'button'; accept.className = 'nmd-button nmd-button--primary';
        accept.textContent = options.confirmText || (type === 'confirm' ? 'Confirm' : type === 'prompt' ? 'Continue' : 'Close');
        if (type === 'alert') actions.appendChild(accept);
        else actions.append(cancel, accept);
        frame.appendChild(actions); dialog.appendChild(frame); document.body.appendChild(dialog);

        return new Promise(function (resolve) {
            var settled = false;
            function finish(value) {
                if (settled) return;
                settled = true;
                if (dialog.open) dialog.close();
                dialog.remove();
                resolve(value);
            }
            accept.addEventListener('click', function () {
                if (type === 'prompt') {
                    var value = field.value.trim();
                    if (options.required !== false && !value) {
                        fieldError.hidden = false;
                        field.classList.add('nmd-input--invalid');
                        field.focus();
                        return;
                    }
                    finish(value);
                } else finish(type === 'confirm' ? true : undefined);
            });
            cancel.addEventListener('click', function () { finish(type === 'prompt' ? null : false); });
            if (field) field.addEventListener('input', function () { fieldError.hidden = true; field.classList.remove('nmd-input--invalid'); });
            close.addEventListener('click', function () { finish(type === 'prompt' ? null : type === 'confirm' ? false : undefined); });
            dialog.addEventListener('cancel', function (event) { event.preventDefault(); finish(type === 'prompt' ? null : type === 'confirm' ? false : undefined); });
            dialog.showModal();
            if (field) field.focus(); else accept.focus();
        });
    }

    window.NostalgiaDialogs = {
        alert: function (message, options) { return open(Object.assign({}, options, { type: 'alert', message: message })); },
        confirm: function (message, options) { return open(Object.assign({}, options, { type: 'confirm', message: message })); },
        prompt: function (message, options) { return open(Object.assign({}, options, { type: 'prompt', message: message })); }
    };
})();

(async () => {
    const mount = document.getElementById("site-header");
    if (!mount) return;

    try {
        if (!window.NostalgiaAuth) {
            await new Promise((resolve, reject) => {
                const script = document.createElement('script');
                script.src = '/legacy/shared/auth.js';
                script.onload = resolve;
                script.onerror = () => reject(new Error('Could not load account session.'));
                document.head.appendChild(script);
            });
        }
        const signedInUser = await (window.NostalgiaAuth && window.NostalgiaAuth.ready || Promise.resolve(null));
        const isAdmin = Boolean(window.NostalgiaAuth && window.NostalgiaAuth.isAdmin(signedInUser));
        const sidebarPath = isAdmin ? "../admin-sidebar/admin-sidebar.html" : "../account-sidebar/account-sidebar.html";
        const sidebarCssPath = isAdmin ? "../admin-sidebar/admin-sidebar.css" : "../account-sidebar/account-sidebar.css";
        const sidebarScriptPath = isAdmin ? "../admin-sidebar/admin-sidebar.js" : "../account-sidebar/account-sidebar.js";

        const sidebarStyles = document.createElement("link");
        sidebarStyles.rel = "stylesheet";
        const sidebarCssUrl = new URL(sidebarCssPath, document.baseURI);
        sidebarCssUrl.searchParams.set("v", "10");
        sidebarStyles.href = sidebarCssUrl.href;
        document.head.appendChild(sidebarStyles);

        const navbarUrl = new URL("../navbar/navbar.html", document.baseURI);
        navbarUrl.searchParams.set("v", "5");
        const response = await fetch(navbarUrl, { cache: "no-store" });
        if (!response.ok) throw new Error(`Navbar request failed: ${response.status}`);
        mount.innerHTML = await response.text();

        // Keep the notifications entry available even when an older cached
        // navbar template is returned by the browser or live server.
        const navActions = mount.querySelector(".nav-actions");
        if (navActions && !navActions.querySelector(".nav-notifications")) {
            const notificationLink = document.createElement("a");
            notificationLink.className = "nav-notifications";
            notificationLink.href = new URL("../notifications/notifications.html", document.baseURI).href;
            notificationLink.dataset.page = "notifications";
            notificationLink.setAttribute("aria-label", "Notifications");
            notificationLink.title = "Notifications";
            notificationLink.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9Z"/><path d="M10 21h4"/></svg>';
            navActions.appendChild(notificationLink);
        }

        const renderNotificationCount = async () => {
            let unreadCount = 0;
            try {
                const response = await fetch('/api/users/me/notifications?unreadOnly=true', { credentials: 'include', cache: 'no-store', headers: { Accept: 'application/json' } });
                if (response.ok) {
                    const payload = await response.json();
                    const items = Array.isArray(payload) ? payload : payload.items || [];
                    unreadCount = items.filter((item) => !item.isRead && item.category !== 'messages').length;
                }
            } catch (_) { /* The badge remains hidden until the API is reachable. */ }
            mount.querySelectorAll(".nav-notifications").forEach((link) => {
                let badge = link.querySelector(".nav-notifications-count");
                if (!badge) {
                    badge = document.createElement("span");
                    badge.className = "nav-notifications-count";
                    badge.setAttribute("aria-hidden", "true");
                    link.appendChild(badge);
                }
                badge.textContent = unreadCount > 99 ? "99+" : String(unreadCount);
                badge.hidden = unreadCount === 0;
                const label = unreadCount ? `Notifications, ${unreadCount} unread` : "Notifications";
                link.setAttribute("aria-label", label);
                link.title = label;
            });
        };
        renderNotificationCount();
        window.setInterval(() => { if (!document.hidden) renderNotificationCount(); }, 30000);
        window.addEventListener("nostalgia-notifications-changed", renderNotificationCount);
        window.addEventListener("nostalgia-auth-changed", renderNotificationCount);

        // Render the signed-in state as soon as the shared navbar is mounted.
        // This keeps the account identity visible even while the drawer loads.
        const renderNavUser = () => {
            const user = window.NostalgiaAuth && window.NostalgiaAuth.getUser();

            const signIn = mount.querySelector(".nav-sign-in");
            const trigger = mount.querySelector("#nav-user-trigger");
            const name = mount.querySelector("#nav-user-name");
            const image = mount.querySelector("#nav-user-avatar-image");
            const initials = mount.querySelector("#nav-user-avatar-initials");
            const displayName = user && (user.name || [user.firstName, user.lastName].filter(Boolean).join(" "));
            const isSignedIn = Boolean(user && (displayName || user.email));

            if (signIn) signIn.hidden = isSignedIn;
            if (trigger) trigger.hidden = !isSignedIn;
            if (trigger) trigger.setAttribute("aria-controls", isAdmin ? "admin-sidebar" : "account-sidebar");
            if (!isSignedIn) return;

            const safeName = displayName || user.email.split("@")[0];
            if (name) name.textContent = safeName.trim().split(/\s+/)[0];
            if (initials) {
                initials.textContent = safeName.trim().split(/\s+/).slice(0, 2)
                    .map((part) => part.charAt(0)).join("").toUpperCase() || "N";
                initials.hidden = Boolean(user.photo);
            }
            if (image) {
                if (user.photo) {
                    image.src = user.photo;
                    image.hidden = false;
                    image.onerror = () => {
                        image.hidden = true;
                        if (initials) initials.hidden = false;
                    };
                } else {
                    image.hidden = true;
                    image.removeAttribute("src");
                }
            }
        };
        const applyMotionPreference = async () => {
            try {
                const response = await fetch('/api/users/me/settings', { credentials: 'include', cache: 'no-store', headers: { Accept: 'application/json' } });
                if (!response.ok) throw new Error('Settings unavailable');
                const preferences = await response.json();
                document.documentElement.classList.toggle("reduce-motion", Boolean(preferences && preferences.reduceMotion));
            } catch (_) { document.documentElement.classList.remove("reduce-motion"); }
        };
        applyMotionPreference();
        window.addEventListener("nostalgia-auth-changed", applyMotionPreference);
        renderNavUser();
        if (signedInUser && !document.querySelector('script[data-nostalgia-assistant]')) {
            const assistantScript = document.createElement('script');
            assistantScript.src = '/legacy/assistant/assistant.js?v=6';
            assistantScript.dataset.nostalgiaAssistant = 'true';
            document.body.appendChild(assistantScript);
        }
        window.addEventListener("nostalgia-auth-updated", renderNavUser);
        window.addEventListener("nostalgia-auth-changed", renderNavUser);

        const currentPage = window.location.pathname.split("/").filter(Boolean).pop()?.replace(/\.html$/i, "") || "home";
        mount.querySelectorAll("[data-page]").forEach((link) => {
            if (link.dataset.page === currentPage) {
                link.classList.add("active");
                link.setAttribute("aria-current", "page");
            }
        });
        mount.querySelectorAll(".nav-notifications").forEach((link) => {
            link.addEventListener("click", () => link.classList.add("active"));
        });

        const query = new URLSearchParams(window.location.search).get("search");
        const searchInput = mount.querySelector("#site-search");
        if (query && searchInput) searchInput.value = query;

        const toggle = mount.querySelector(".nav-toggle");
        const links = mount.querySelector(".nav-links");
        toggle?.addEventListener("click", () => {
            const isOpen = links.classList.toggle("is-open");
            toggle.setAttribute("aria-expanded", String(isOpen));
            toggle.textContent = isOpen ? "×" : "☰";
        });

        const sidebarResponse = await fetch(new URL(sidebarPath, document.baseURI), { cache: "no-store" });
        if (!sidebarResponse.ok) throw new Error(`Account sidebar request failed: ${sidebarResponse.status}`);
        const sidebarDocument = new DOMParser().parseFromString(await sidebarResponse.text(), "text/html");
        sidebarDocument.querySelectorAll("script").forEach((script) => {
            if (script.textContent.includes("Code injected by live-server")) script.remove();
        });
        document.body.insertAdjacentHTML("beforeend", sidebarDocument.body.innerHTML);
        const sidebarScript = document.createElement("script");
        const sidebarScriptUrl = new URL(sidebarScriptPath, document.baseURI);
        sidebarScriptUrl.searchParams.set("v", "6");
        sidebarScript.src = sidebarScriptUrl.href;
        sidebarScript.onload = () => isAdmin ? window.initAdminSidebar?.() : window.initAccountSidebar?.();
        document.body.appendChild(sidebarScript);
    } catch (error) {
        console.error("Could not load the site header.", error);
    }
})();

