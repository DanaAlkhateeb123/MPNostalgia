(function () {
    function readUser() {
        return window.NostalgiaAuth && window.NostalgiaAuth.getUser();
    }

    function initials(name) {
        return String(name || 'N').trim().split(/\s+/).slice(0, 2).map(function (part) { return part.charAt(0); }).join('').toUpperCase() || 'N';
    }

    window.initAccountSidebar = function () {
        var root = document.getElementById('account-drawer-root');
        var panel = document.getElementById('account-sidebar');
        var trigger = document.getElementById('nav-user-trigger');
        var signIn = document.querySelector('.nav-sign-in');
        var nameText = document.getElementById('nav-user-name');
        var navImage = document.getElementById('nav-user-avatar-image');
        var navInitials = document.getElementById('nav-user-avatar-initials');
        var sidebarName = document.getElementById('sidebar-user-name');
        var sidebarImage = document.getElementById('sidebar-avatar-image');
        var sidebarInitials = document.getElementById('sidebar-avatar-initials');
        var backdrop = document.getElementById('account-sidebar-backdrop');
        var pinButton = document.getElementById('account-sidebar-pin');
        var currentPage = window.location.pathname.split('/').filter(Boolean).pop()?.replace(/\.html$/i, '');
        var pinnablePages = ['user-listings', 'user-buying', 'user-selling', 'notifications', 'saved-favorites', 'settings', 'order-history', 'profile'];
        var canPinOnThisPage = pinnablePages.indexOf(currentPage) !== -1;

        if (!root || !trigger) return;
        if (pinButton) pinButton.hidden = !canPinOnThisPage;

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
                setPinned(false, false);
                closeSidebar();
                return;
            }
            if (nameText) nameText.textContent = name.split(/\s+/)[0] || name || 'Nostalgia';
            if (sidebarName) sidebarName.textContent = name || 'Nostalgia member';
            setAvatar(navImage, navInitials, user.photo, name);
            setAvatar(sidebarImage, sidebarInitials, user.photo, name);
            restorePin();
        }

        // The menu stays beside its own pages. Only someone who unpins it gets it as a drawer, until they choose a page from it again.
        function restorePin() {
            var unpinned = false;
            try { unpinned = window.sessionStorage.getItem('nostalgia.sidebarUnpinned') === '1'; } catch (_) { /* Pinned, as usual. */ }
            if (canPinOnThisPage && !unpinned && !trigger.hidden && !root.classList.contains('is-pinned')) setPinned(true, false);
        }

        function openSidebar() {
            if (trigger.hidden) return;
            if (root.classList.contains('is-pinned')) return;
            root.hidden = false;
            requestAnimationFrame(function () {
                root.classList.add('is-open');
                panel.setAttribute('aria-hidden', 'false');
            });
            document.body.classList.add('side-open');
            trigger.setAttribute('aria-expanded', 'true');
            panel.querySelector('a')?.focus({ preventScroll: true });
        }

        function closeSidebar() {
            root.classList.remove('is-open');
            panel.setAttribute('aria-hidden', 'true');
            document.body.classList.remove('side-open');
            trigger.setAttribute('aria-expanded', 'false');
            window.setTimeout(function () {
                if (!root.classList.contains('is-open')) {
                    root.hidden = true;
                    if (!trigger.hidden) trigger.focus({ preventScroll: true });
                }
            }, 300);
        }

        function setPinned(pinned, persist) {
            var wanted = pinned;
            pinned = pinned && window.matchMedia('(min-width: 901px)').matches;
            if (persist !== false) {
                try {
                    if (wanted) window.sessionStorage.removeItem('nostalgia.sidebarUnpinned');
                    else window.sessionStorage.setItem('nostalgia.sidebarUnpinned', '1');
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
                document.body.classList.remove('side-open');
                document.body.classList.add('side-pinned');
                trigger.setAttribute('aria-expanded', 'true');
            } else {
                panel.setAttribute('aria-modal', 'true');
                root.classList.remove('is-pinned');
                document.body.classList.remove('side-pinned');
                closeSidebar();
            }
        }

        trigger.addEventListener('click', function () {
            if (root.hidden || !root.classList.contains('is-open')) openSidebar();
            else closeSidebar();
        });
        backdrop.addEventListener('click', closeSidebar);
        document.getElementById('account-sidebar-close')?.addEventListener('click', function () {
            if (root.classList.contains('is-pinned')) setPinned(false);
            else closeSidebar();
        });
        document.addEventListener('keydown', function (event) {
            if (event.key === 'Escape' && !root.hidden && !root.classList.contains('is-pinned')) closeSidebar();
        });
        pinButton?.addEventListener('click', function () { setPinned(!root.classList.contains('is-pinned')); });
        document.getElementById('account-logout').addEventListener('click', async function () {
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
                link.classList.add('active');
                link.setAttribute('aria-current', 'page');
            }
        });
        var profileLink = document.querySelector('.side-user');
        if (profileLink) {
            profileLink.dataset.sidebarPage = 'profile';
            profileLink.addEventListener('click', function () { setPinned(true); });
        }
        window.addEventListener('nostalgia-auth-updated', renderUser);
        window.addEventListener('nostalgia-auth-changed', renderUser);
        window.matchMedia('(min-width: 901px)').addEventListener('change', function (screen) { if (screen.matches) restorePin(); else if (root.classList.contains('is-pinned')) setPinned(false, false); });
        renderUser();
    };
})();
