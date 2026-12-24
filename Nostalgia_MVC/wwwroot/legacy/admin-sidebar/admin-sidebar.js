(function () {
    var ADMIN_NAV_ITEMS = [
        { label: 'Dashboard', page: 'admin-dashboard', href: '../admin-dashboard/admin-dashboard.html', icon: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/>' },
        { label: 'Users', page: 'admin-users', href: '../admin-users/admin-users.html', icon: '<circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6M16 5a3 3 0 0 1 0 6M18 14c2 .6 3 2.4 3 5"/>' },
        { label: 'Listings', page: 'admin-listings', href: '../admin-listings/admin-listings.html', icon: '<path d="M4 7.5 12 3l8 4.5v9L12 21l-8-4.5z"/><path d="m4.5 7.7 7.5 4.2 7.5-4.2M12 12v9"/>' },
        { label: 'Orders', page: 'admin-orders', href: '../admin-orders/admin-orders.html', icon: '<path d="M5 8h14l-1 12H6zM9 8V6a3 3 0 0 1 6 0v2"/>' },
        { label: 'Deliveries', page: 'admin-deliveries', href: '../admin-deliveries/admin-deliveries.html', icon: '<path d="M3 6h11v11H3zM14 10h4l3 3v4h-7z"/><circle cx="7" cy="19" r="2"/><circle cx="18" cy="19" r="2"/>' },
        { label: 'Couriers', page: 'admin-couriers', href: '../admin-couriers/admin-couriers.html', icon: '<circle cx="12" cy="7" r="4"/><path d="M4 21a8 8 0 0 1 16 0M18 8l2 2 4-4"/>' },
        { label: 'Auctions', page: 'admin-auctions', href: '../admin-auctions/admin-auctions.html', icon: '<path d="m13 4 7 7M9 8l7 7M4 20l7-7M10.5 3.5l4 4-5 5-4-4zM14 11l4 4-3 3-4-4z"/>' },
        { label: 'Reports', page: 'admin-reports', href: '../admin-reports/admin-reports.html', icon: '<path d="M5 20V4M5 5h13l-2.5 4L18 13H5"/>' },
        { label: 'Feedback', page: 'admin-feedback', href: '../admin-feedback/admin-feedback.html', icon: '<path d="M20 11.5a7.5 7.5 0 0 1-7.5 7.5H6l-3 2v-6.5a7.5 7.5 0 1 1 17-3Z"/><path d="M8 11h8M8 14.5h5"/>' },
        { label: 'Settings', page: 'admin-settings', href: '../admin-settings/admin-settings.html', icon: '<path d="M19.14 12.94c.04-.3.06-.62.06-.94s-.02-.64-.07-.94l2.03-1.58a.5.5 0 0 0 .12-.64l-1.92-3.32a.5.5 0 0 0-.61-.22l-2.39.96a7.1 7.1 0 0 0-1.63-.94l-.36-2.54a.5.5 0 0 0-.49-.42h-3.84a.5.5 0 0 0-.49.42l-.36 2.54a7.1 7.1 0 0 0-1.63.94l-2.39-.96a.5.5 0 0 0-.61.22L3.25 8.84a.5.5 0 0 0 .12.64l2.03 1.58a7.7 7.7 0 0 0 0 1.88l-2.03 1.58a.5.5 0 0 0-.12.64l1.92 3.32a.5.5 0 0 0 .61.22l2.39-.96c.5.39 1.04.7 1.63.94l.36 2.54a.5.5 0 0 0 .49.42h3.84a.5.5 0 0 0 .49-.42l.36-2.54c.59-.24 1.13-.55 1.63-.94l2.39.96a.5.5 0 0 0 .61-.22l1.92-3.32a.5.5 0 0 0-.12-.64l-2.03-1.58Z"/><circle cx="12" cy="12" r="3.2"/>' },
        { label: 'My Profile', page: 'profile', href: '../profile/profile.html', icon: '<circle cx="12" cy="8" r="3.5"/><path d="M4.5 20a7.5 7.5 0 0 1 15 0"/>' },
        { label: 'Log out', action: 'logout', icon: '<path d="M10 17l5-5-5-5M15 12H3"/><path d="M12 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6"/>' }
    ];

    function readUser() {
        return window.NostalgiaAuth && window.NostalgiaAuth.getUser();
    }

    function initials(name) {
        return String(name || 'N').trim().split(/\s+/).slice(0, 2).map(function (part) { return part.charAt(0); }).join('').toUpperCase() || 'N';
    }

    function renderAdminNavigation(panel) {
        var nav = panel.querySelector('.admin-sidebar-nav');
        if (!nav) return;
        nav.replaceChildren();
        ADMIN_NAV_ITEMS.forEach(function (item) {
            var isLogout = item.action === 'logout';
            var link = document.createElement(isLogout ? 'button' : 'a');
            link.className = 'admin-sidebar-link' + (isLogout ? ' admin-sidebar-logout' : '');
            if (isLogout) {
                link.type = 'button';
                link.id = 'admin-sidebar-logout';
            } else {
                link.href = item.href;
                link.dataset.sidebarPage = item.page;
            }

            var icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
            icon.setAttribute('viewBox', '0 0 24 24');
            icon.setAttribute('aria-hidden', 'true');
            icon.innerHTML = item.icon;

            var label = document.createElement('span');
            label.className = 'admin-sidebar-label';
            label.textContent = item.label;
            label.style.cssText = 'display:block!important;visibility:visible!important;opacity:1!important;color:#fff!important;white-space:nowrap!important';

            link.appendChild(icon);
            link.appendChild(label);
            if (isLogout) panel.querySelector(".admin-sidebar-bottom").appendChild(link);
            else nav.appendChild(link);
        });
    }

    window.initAdminSidebar = function () {
        var root = document.getElementById('admin-drawer-root');
        var panel = document.getElementById('admin-sidebar');
        var trigger = document.getElementById('nav-user-trigger');
        var signIn = document.querySelector('.nav-sign-in');
        var nameText = document.getElementById('nav-user-name');
        var navImage = document.getElementById('nav-user-avatar-image');
        var navInitials = document.getElementById('nav-user-avatar-initials');
        var sidebarName = document.getElementById('admin-sidebar-user-name');
        var sidebarImage = document.getElementById('admin-sidebar-avatar-image');
        var sidebarInitials = document.getElementById('admin-sidebar-avatar-initials');
        var backdrop = document.getElementById('admin-sidebar-backdrop');
        var pinButton = document.getElementById('admin-sidebar-pin');
        var currentPage = window.location.pathname.split('/').filter(Boolean).pop()?.replace(/\.html$/i, '');
        var pinnablePages = ['admin-dashboard', 'admin-users', 'admin-listings', 'admin-orders', 'admin-deliveries', 'admin-couriers', 'admin-auctions', 'admin-reports', 'admin-feedback', 'admin-settings', 'profile'];
        var canPinOnThisPage = pinnablePages.indexOf(currentPage) !== -1;

        if (!root || !panel || !trigger) return;
        if (pinButton) pinButton.hidden = !canPinOnThisPage;
        renderAdminNavigation(panel);

        function setAvatar(image, fallback, photo, name) {
            if (!image || !fallback) return;
            fallback.textContent = initials(name);
            if (photo) {
                image.src = photo;
                image.hidden = false;
                fallback.hidden = true;
                image.onerror = function () {
                    image.hidden = true;
                    fallback.hidden = false;
                };
            } else {
                image.hidden = true;
                image.removeAttribute('src');
                fallback.hidden = false;
            }
        }

        function renderUser() {
            var user = readUser();
            var name = user && (user.name || [user.firstName, user.lastName].filter(Boolean).join(' ')) || '';
            if (!name && user && user.email) name = user.email.split('@')[0];
            trigger.hidden = !user;
            if (signIn) signIn.hidden = Boolean(user);
            if (!user) {
                setPinned(false);
                closeSidebar();
                return;
            }
            if (nameText) nameText.textContent = name.split(/\s+/)[0] || name || 'Nostalgia';
            if (sidebarName) sidebarName.textContent = name || 'Nostalgia member';
            setAvatar(navImage, navInitials, user.photo, name);
            setAvatar(sidebarImage, sidebarInitials, user.photo, name);
        }

        function openSidebar() {
            if (trigger.hidden) return;
            if (root.classList.contains('is-pinned')) return;
            root.hidden = false;
            requestAnimationFrame(function () {
                root.classList.add('is-open');
                panel.setAttribute('aria-hidden', 'false');
            });
            document.body.classList.add('admin-sidebar-open');
            trigger.setAttribute('aria-expanded', 'true');
            panel.querySelector('a')?.focus({ preventScroll: true });
        }

        function closeSidebar() {
            root.classList.remove('is-open');
            panel.setAttribute('aria-hidden', 'true');
            document.body.classList.remove('admin-sidebar-open');
            trigger.setAttribute('aria-expanded', 'false');
            window.setTimeout(function () {
                if (!root.classList.contains('is-open')) {
                    root.hidden = true;
                    if (!trigger.hidden) trigger.focus({ preventScroll: true });
                }
            }, 300);
        }

        function setPinned(pinned, persist) {
            if (persist !== false) {
                try {
                    if (pinned) window.sessionStorage.setItem('nostalgia.sidebarPinned', 'admin');
                    else window.sessionStorage.removeItem('nostalgia.sidebarPinned');
                } catch (_) { /* Pinning remains available for the current page. */ }
            }
            if (pinButton) {
                pinButton.setAttribute('aria-pressed', String(Boolean(pinned)));
                pinButton.setAttribute('aria-label', pinned ? 'Unpin sidebar' : 'Pin sidebar');
                pinButton.title = pinned ? 'Unpin sidebar' : 'Pin sidebar';
            }
            if (pinned) {
                root.hidden = false;
                root.classList.add('is-open', 'is-pinned');
                panel.setAttribute('aria-hidden', 'false');
                panel.setAttribute('aria-modal', 'false');
                document.body.classList.remove('admin-sidebar-open');
                document.body.classList.add('admin-sidebar-pinned');
                trigger.setAttribute('aria-expanded', 'true');
            } else {
                panel.setAttribute('aria-modal', 'true');
                root.classList.remove('is-pinned');
                document.body.classList.remove('admin-sidebar-pinned');
                closeSidebar();
            }
        }

        trigger.addEventListener('click', function () {
            if (root.hidden || !root.classList.contains('is-open')) openSidebar();
            else closeSidebar();
        });
        backdrop.addEventListener('click', closeSidebar);
        document.getElementById('admin-sidebar-close')?.addEventListener('click', function () { if (root.classList.contains('is-pinned')) setPinned(false); else closeSidebar(); });
        document.addEventListener('keydown', function (event) {
            if (event.key === 'Escape' && !root.hidden && !root.classList.contains('is-pinned')) closeSidebar();
        });
        pinButton?.addEventListener('click', function () { setPinned(!root.classList.contains('is-pinned')); });
        document.getElementById('admin-sidebar-logout').addEventListener('click', async function () {
            try {
                await window.NostalgiaAPI.auth.logout();
                window.location.replace(new URL('../home/home.html', window.location.href).href);
            } catch (error) {
                if (error && error.status === 401) {
                    window.location.replace(new URL('../home/home.html', window.location.href).href);
                    return;
                }
                window.NostalgiaDialogs.alert(error.message || 'Please try signing out again.', { title: 'Sign out wasn’t completed', tone: 'error' });
            }
        });
        document.querySelectorAll('[data-sidebar-page]').forEach(function (link) {
            link.addEventListener('click', function () {
                if (!canPinOnThisPage || !root.classList.contains('is-pinned')) {
                    setPinned(true);
                }
            });
            if (link.dataset.sidebarPage === window.location.pathname.split('/').filter(Boolean).pop()?.replace(/\.html$/i, '')) {
                link.classList.add('active', 'is-active');
                link.setAttribute('aria-current', 'page');
            }
        });
        window.addEventListener('nostalgia-auth-updated', renderUser);
        renderUser();
        try {
            if (canPinOnThisPage && window.sessionStorage.getItem('nostalgia.sidebarPinned') === 'admin' && !trigger.hidden) setPinned(true, false);
            else if (!canPinOnThisPage && window.sessionStorage.getItem('nostalgia.sidebarPinned')) setPinned(false);
        } catch (_) { /* Continue with the drawer unpinned if session storage is unavailable. */ }
    };
})();
