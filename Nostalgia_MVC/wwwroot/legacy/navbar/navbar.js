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

/* One line from the administrator above the bar. The last one is drawn at once, so the page does not jump on every visit. */
(function installAnnouncement() {
    const mount = document.getElementById('site-header'), last = 'nostalgia-announcement', closed = 'nostalgia-announcement-closed';
    if (!mount || /\/legacy\/(admin-|courier)/.test(location.pathname)) return;
    let current = null, bar = null;
    function draw() {
        const text = current && (document.documentElement.lang === 'ar' ? current.arabic : current.english), id = current && current.english + '|' + current.arabic;
        if (!text || localStorage.getItem(closed) === id) { if (bar) bar.remove(); bar = null; return; }
        if (!bar) {
            bar = document.createElement('div');
            bar.className = 'site-announcement';
            bar.innerHTML = '<p data-no-translate dir="auto"></p><button type="button" aria-label="Close announcement">&times;</button>';
            bar.lastElementChild.addEventListener('click', function () { localStorage.setItem(closed, current.english + '|' + current.arabic); draw(); });
            mount.before(bar);
        }
        bar.firstElementChild.textContent = text;
    }
    try { current = JSON.parse(sessionStorage.getItem(last)); draw(); } catch (_) { current = null; }
    fetch('/api/public/announcement', { cache: 'no-store' }).then(function (answer) { return answer.ok ? answer.json() : null; }).then(function (found) {
        if (!found) return;
        current = found; sessionStorage.setItem(last, JSON.stringify(found)); draw();
    }).catch(function () { /* the page works without it */ });
    window.addEventListener('nostalgia-language-changed', draw);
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
        const sidebarScriptPath = isAdmin ? "../admin-sidebar/admin-sidebar.js" : "../account-sidebar/account-sidebar.js";

        const sidebarStyles = document.createElement("link");
        sidebarStyles.rel = "stylesheet";
        const sidebarCssUrl = new URL("../shared/sidebar.css", document.baseURI);
        sidebarCssUrl.searchParams.set("v", "22");
        sidebarStyles.href = sidebarCssUrl.href;
        document.head.appendChild(sidebarStyles);

        const navbarUrl = new URL("../navbar/navbar.html", document.baseURI);
        navbarUrl.searchParams.set("v", "9");
        const response = await fetch(navbarUrl, { cache: "no-store" });
        if (!response.ok) throw new Error(`Navbar request failed: ${response.status}`);
        mount.innerHTML = await response.text();
        const tone = document.createElement("script"); // the bar takes the colour of the section beneath it
        tone.src = new URL("../shared/nav-tone.js?v=2", document.baseURI).href;
        tone.onerror = () => mount.querySelector(".site-header").classList.add("is-toned"); // stays burgundy
        document.head.appendChild(tone);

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

        // The bell opens a compact preview. The full page retains pickup and other actions.
        const oldBell = mount.querySelector('.nav-notifications');
        if (oldBell) {
            const bell = document.createElement('button');
            bell.type = 'button';
            bell.className = 'nav-notifications';
            bell.innerHTML = oldBell.innerHTML;
            bell.setAttribute('aria-label', 'Notifications');
            bell.setAttribute('aria-expanded', 'false');
            bell.setAttribute('aria-controls', 'nav-notification-panel');
            oldBell.replaceWith(bell);

            const panel = document.createElement('section');
            panel.id = 'nav-notification-panel';
            panel.className = 'nav-notification-panel';
            panel.setAttribute('aria-label', 'Notifications');
            panel.hidden = true;
            panel.innerHTML = '<div class="nav-notification-head"><div><strong>Notifications</strong><small class="nav-notification-summary"></small></div><button type="button" class="nav-notification-close" aria-label="Close notifications">×</button></div><div class="nav-notification-list" aria-live="polite"></div><a class="nav-notification-all" href="/legacy/notifications/notifications.html">View all notifications →</a>';
            document.body.appendChild(panel);
            const list = panel.querySelector('.nav-notification-list');
            const position = () => {
                const rect = bell.getBoundingClientRect();
                const width = Math.min(390, window.innerWidth - 24);
                panel.style.width = width + 'px';
                panel.style.left = Math.max(12, Math.min(rect.right - width, window.innerWidth - width - 12)) + 'px';
                const top = Math.max(12, Math.min(rect.bottom + 10, window.innerHeight - 150));
                panel.style.top = top + 'px';
                panel.style.maxHeight = Math.max(100, Math.min(480, window.innerHeight - top - 12)) + 'px';
            };
            const close = (restoreFocus) => {
                panel.hidden = true;
                bell.setAttribute('aria-expanded', 'false');
                if (restoreFocus) bell.focus();
            };
            const destination = (n) => n.needs === 'pickup'
                ? '/legacy/notifications/notifications.html?pickup=' + encodeURIComponent(n.id)
                : n.link || '/legacy/notifications/notifications.html';
            const nextStep = { pickup: 'Add pickup address', pay: 'Continue to payment', confirm: 'Confirm received', review: 'Review listing' };
            const symbols = {
                orders: '<path d="m3 7 9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10"/>',
                selling: '<path d="M4 9h16l-2 12H6zM8 9V6a4 4 0 0 1 8 0v3"/>',
                auctions: '<path d="m5 15 8-8 4 4-8 8zM11 5l2-2 8 8-2 2zM3 21h13"/>',
                listings: '<path d="M3 4h9l9 9-8 8-10-9z"/><circle cx="8" cy="8" r="1.5"/>',
                payments: '<rect x="3" y="6" width="18" height="13" rx="3"/><path d="M3 10h18M7 15h4"/>'
            };
            let previewLoadedAt = 0;
            let previewRequest = null;
            const load = () => {
                if (previewLoadedAt && Date.now() - previewLoadedAt < 30000) return Promise.resolve();
                if (previewRequest) return previewRequest;
                previewRequest = fetchPreview().finally(() => { previewRequest = null; });
                return previewRequest;
            };
            const fetchPreview = async () => {
                if (!previewLoadedAt) list.textContent = 'Loading notifications…';
                try {
                    if (!(window.NostalgiaAuth && window.NostalgiaAuth.getUser())) {
                        list.textContent = 'Sign in to view your notifications.';
                        return;
                    }
                    const response = await fetch('/api/users/me/notifications/preview', { credentials: 'include', cache: 'no-store', headers: { Accept: 'application/json' } });
                    if (!response.ok) throw new Error('Could not load notifications.');
                    const payload = await response.json();
                    // Many bids on one auction are one row, and the newest comes first.
                    const stacks = {};
                    const rows = (Array.isArray(payload) ? payload : payload.items || []).filter(n => {
                        n.members = [n];
                        const first = n.stackKey && stacks[n.stackKey];
                        if (first) { first.members.push(n); if (!n.isRead) first.isRead = false; return false; }
                        if (n.stackKey) stacks[n.stackKey] = n;
                        return true;
                    });
                    const time = n => window.NostalgiaTime.parse(n.createdAt) || 0;
                    const items = rows.slice().sort((a, b) => time(b) - time(a) || Number(b.id) - Number(a.id));
                    panel.querySelector('.nav-notification-summary').textContent = items.filter(n => !n.isRead).length + ' unread';
                    previewLoadedAt = Date.now();
                    list.replaceChildren();
                    if (!items.length) { list.textContent = 'No notifications yet.'; return; }
                    items.forEach(n => {
                        const row = document.createElement('button');
                        row.type = 'button';
                        row.className = 'nav-notification-row' + (n.isRead ? '' : ' is-unread');
                        const dot = document.createElement('span');
                        dot.className = 'nav-notification-icon';
                        dot.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">' + (symbols[n.group] || symbols.orders) + '</svg>';
                        if (n.item && n.item.image) {
                            const photo = document.createElement('img');
                            photo.alt = ''; photo.loading = 'lazy'; photo.src = n.item.image;
                            photo.addEventListener('error', () => photo.remove(), { once: true });
                            dot.append(photo);
                        }
                        dot.setAttribute('aria-hidden', 'true');
                        const copy = document.createElement('span');
                        const title = document.createElement('strong'); title.textContent = n.title || 'Notification';
                        const body = document.createElement('span'); body.textContent = n.body || '';
                        copy.append(title);
                        if (n.item) {
                            const item = document.createElement('span'); item.className = 'nav-notification-item';
                            const name = document.createElement('b'); name.textContent = n.item.title; name.dir = 'auto'; name.setAttribute('data-no-translate', '');
                            item.append(name);
                            if (n.item.price != null) { const price = document.createElement('i'); price.textContent = Number(n.item.price).toFixed(2).replace(/\.00$/, '') + ' JD'; item.append(price); }
                            copy.append(item);
                        }
                        copy.append(body);
                        if (nextStep[n.needs]) { const step = document.createElement('em'); step.textContent = nextStep[n.needs]; copy.append(step); }
                        if (n.createdAt) {
                            const stamp = document.createElement('time');
                            const date = new Date(window.NostalgiaTime.parse(n.createdAt));
                            if (!Number.isNaN(date.getTime())) {
                                stamp.dateTime = date.toISOString();
                                stamp.textContent = window.NostalgiaTime.dateTime(n.createdAt);
                                copy.append(stamp);
                            }
                        }
                        const arrow = document.createElement('span');
                        arrow.className = 'nav-notification-arrow'; arrow.textContent = '›'; arrow.setAttribute('aria-hidden', 'true');
                        row.append(dot, copy, arrow);
                        row.addEventListener('click', async () => {
                            if (!n.isRead) {
                                try {
                                    const tokenResponse = await fetch('/api/auth/csrf', { credentials: 'include', cache: 'no-store' });
                                    if (tokenResponse.ok) {
                                        const token = await tokenResponse.json();
                                        await Promise.all(n.members.map(m => fetch('/api/users/me/notifications/' + encodeURIComponent(m.id) + '/read', { method: 'PATCH', credentials: 'include', keepalive: true, headers: { RequestVerificationToken: token.requestToken } })));
                                    }
                                } catch (_) { /* The full page remains available. */ }
                            }
                            window.location.href = destination(n);
                        });
                        list.appendChild(row);
                    });
                } catch (_) { if (!previewLoadedAt) list.textContent = 'Could not load notifications. Please try again.'; }
            };
            window.addEventListener('nostalgia-auth-changed', () => { previewLoadedAt = 0; list.replaceChildren(); });
            window.addEventListener('nostalgia-notifications-changed', () => { previewLoadedAt = 0; });
            if (window.NostalgiaAuth && window.NostalgiaAuth.getUser()) load();
            bell.addEventListener('click', () => {
                if (!panel.hidden) { close(false); return; }
                panel.hidden = false;
                bell.setAttribute('aria-expanded', 'true');
                position(); load();
            });
            panel.querySelector('.nav-notification-close').addEventListener('click', () => close(true));
            document.addEventListener('click', e => { if (!panel.hidden && !panel.contains(e.target) && !bell.contains(e.target)) close(false); });
            document.addEventListener('keydown', e => { if (e.key === 'Escape' && !panel.hidden) close(true); });
            window.addEventListener('resize', () => { if (!panel.hidden) position(); });
            window.addEventListener('scroll', () => { if (!panel.hidden) position(); }, { passive: true });
        }

        const renderNotificationCount = async () => {
            let unreadCount = 0;
            try {
                const response = await fetch('/api/users/me/notifications/unread-count', { credentials: 'include', cache: 'no-store', headers: { Accept: 'application/json' } });
                if (response.ok) {
                    const payload = await response.json();
                    unreadCount = Number(payload.count) || 0;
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
            assistantScript.src = '/legacy/assistant/assistant.js?v=11';
            assistantScript.dataset.nostalgiaAssistant = 'true';
            document.body.appendChild(assistantScript);
        }
        window.addEventListener("nostalgia-auth-updated", renderNavUser);
        window.addEventListener("nostalgia-auth-changed", renderNavUser);

        const currentPage = window.location.pathname.split("/").filter(Boolean).pop()?.replace(/\.html$/i, "") || "home";
        mount.querySelectorAll("[data-page]").forEach((link) => {
            if (link.dataset.page === currentPage || (link.dataset.page === "auctions" && currentPage === "auction-room")) {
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

        // On wide screens the search is an icon; opened, it takes the place of the links.
        const bar = mount.querySelector(".nav-container");
        const searchForm = mount.querySelector(".nav-search");
        const searchButton = searchForm.querySelector('button[type="submit"]');
        const wide = window.matchMedia("(min-width: 1001px)");
        const openSearch = () => {
            if (!wide.matches || bar.classList.contains("search-open")) return;
            bar.classList.add("search-open");
            searchButton.setAttribute("aria-expanded", "true");
        };
        const closeSearch = () => {
            bar.classList.remove("search-open");
            if (wide.matches) searchButton.setAttribute("aria-expanded", "false"); else searchButton.removeAttribute("aria-expanded");
        };
        closeSearch();
        wide.addEventListener("change", closeSearch);
        window.addEventListener("resize", () => { if (wide.matches && document.activeElement !== searchInput) closeSearch(); });
        searchButton.addEventListener("click", (event) => {
            if (!wide.matches || bar.classList.contains("search-open")) return;
            event.preventDefault();
            openSearch();
            searchInput.focus({ preventScroll: true });
            searchInput.select();
        });
        searchForm.querySelector(".nav-search-close").addEventListener("click", () => { closeSearch(); searchButton.focus({ preventScroll: true }); });
        searchForm.addEventListener("keydown", (event) => { if (event.key === "Escape" && bar.classList.contains("search-open")) { closeSearch(); searchButton.focus({ preventScroll: true }); } });
        document.addEventListener("pointerdown", (event) => { if (!event.target.closest(".nav-search, .search-tip")) closeSearch(); });
        document.addEventListener("nostalgia:open-search", openSearch);

        // Search by photo: the small photo is carried to the results page inside this tab only.
        const photoButton = mount.querySelector(".nav-photo");
        const photoInput = mount.querySelector(".nav-photo-input");
        photoButton?.addEventListener("click", () => photoInput.click());
        photoInput?.addEventListener("change", async () => {
            const file = photoInput.files[0];
            photoInput.value = "";
            if (!file) return;
            photoButton.disabled = true;
            try {
                if (!window.NostalgiaPhoto) await new Promise((resolve, reject) => {
                    const script = document.createElement("script");
                    script.src = "/legacy/shared/photo-tools.js?v=1";
                    script.onload = resolve;
                    script.onerror = reject;
                    document.head.appendChild(script);
                });
                const small = await window.NostalgiaPhoto.small(file);
                const image = await new Promise((resolve) => { const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.readAsDataURL(small); });
                sessionStorage.setItem("nostalgia-photo-search", JSON.stringify({ image }));
                window.location.href = "/legacy/categories/categories.html?photo=" + Date.now();
            } catch (error) {
                const text = "This photo could not be read. Please try another one.";
                if (window.NostalgiaDialogs) window.NostalgiaDialogs.alert(text, { title: "Search by photo", tone: "error" }); else window.alert(text);
                photoButton.disabled = false;
            }
        });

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
        sidebarScriptUrl.searchParams.set("v", "11");
        sidebarScript.src = sidebarScriptUrl.href;
        sidebarScript.onload = () => isAdmin ? window.initAdminSidebar?.() : window.initAccountSidebar?.();
        document.body.appendChild(sidebarScript);
    } catch (error) {
        console.error("Could not load the site header.", error);
    }
})();

