/* Central HTTP client for the ASP.NET Core API. API responses use JSON unless a
   caller explicitly asks for another response type. Authentication is cookie based. */
(function () {
    'use strict';
    var config = window.NostalgiaConfig || {};
    var baseUrl = String(config.apiBaseUrl || '/api').replace(/\/$/, '');
    var csrfToken = null;
    var csrfRequest = null;

    function resetCsrfToken() {
        csrfToken = null;
        csrfRequest = null;
    }

    function ApiError(message, status, payload) {
        this.name = 'ApiError';
        this.message = message;
        this.status = status || 0;
        this.payload = payload || null;
    }
    ApiError.prototype = Object.create(Error.prototype);
    ApiError.prototype.constructor = ApiError;

    async function request(path, options) {
        options = options || {};
        var headers = new Headers(options.headers || {});
        var csrf = document.querySelector('meta[name="csrf-token"]');
        if (csrf && csrf.content) headers.set('RequestVerificationToken', csrf.content);
        var body = options.body;
        var isForm = typeof FormData !== 'undefined' && body instanceof FormData;
        if (body != null && !isForm && typeof body !== 'string' && !(body instanceof Blob)) {
            headers.set('Content-Type', 'application/json');
            body = JSON.stringify(body);
        }
        headers.set('Accept', 'application/json');
        var method = String(options.method || 'GET').toUpperCase();
        var needsCsrf = !['GET', 'HEAD', 'OPTIONS', 'TRACE'].includes(method);
        if (needsCsrf && !csrfToken) {
            if (!csrfRequest) {
                csrfRequest = fetch(baseUrl + '/auth/csrf', { credentials: 'include', cache: 'no-store', headers: { Accept: 'application/json' } })
                    .then(function (response) {
                        if (!response.ok) throw new ApiError('Could not establish a secure request token.', response.status);
                        return response.json();
                    })
                    .then(function (payload) { csrfToken = payload && payload.requestToken; if (!csrfToken) throw new ApiError('The server did not return a secure request token.', 0); return csrfToken; })
                    .finally(function () { csrfRequest = null; });
            }
            await csrfRequest;
        }
        if (needsCsrf && csrfToken) headers.set('RequestVerificationToken', csrfToken);
        var response;
        try {
            response = await fetch(baseUrl + (path.charAt(0) === '/' ? path : '/' + path), {
                method: method,
                headers: headers,
                body: body,
                credentials: 'include',
                signal: options.signal,
                cache: 'no-store'
            });
        } catch (error) {
            if (error.name === 'AbortError') throw error;
            throw new ApiError('Could not reach the server. Check your connection and try again.', 0);
        }
        var contentType = response.headers.get('content-type') || '';
        var payload = response.status === 204 ? null : contentType.indexOf('json') !== -1 ? await response.json() : await response.text();
        if (!response.ok) {
            var message = payload && typeof payload === 'object' && (payload.message || payload.detail);
            if (!message && payload && typeof payload === 'object' && payload.errors) {
                var labels = { Name: 'Full name', ContactName: 'Full name', Phone: 'Phone number', PhoneNumber: 'Phone number', Governorate: 'Governorate', City: 'City / area', Address: 'Street', Street: 'Street', Building: 'Building number', Unit: 'Apartment / floor', Notes: 'Pickup instructions', Latitude: 'Map location', Longitude: 'Map location', Time: 'Pickup time' };
                var errors = payload.errors;
                var details = [];
                if (Array.isArray(errors)) details = errors.filter(Boolean).map(String);
                else if (typeof errors === 'object') Object.keys(errors).forEach(function (key) {
                    var values = Array.isArray(errors[key]) ? errors[key] : [errors[key]];
                    values.filter(Boolean).forEach(function (value) {
                        var field = key.split('.').pop().replace(/^\$/, '');
                        details.push((labels[field] || (field && field !== '' ? field : 'Details')) + ': ' + String(value).replace(/The [A-Za-z]+ field is required\./i, 'This field is required.'));
                    });
                });
                if (details.length) message = 'Please check: ' + details.join(' ');
            }
            if (!message && payload && typeof payload === 'object') message = payload.title;
            var signInMessage = path.indexOf('/notifications') !== -1
                ? 'Sign in to view your notifications and account updates.'
                : 'Please sign in again to continue with your account.';
            if (response.status === 401 && method !== 'GET' && !/^\/auth\/(login|register|logout|me)$/.test(path) && window.NostalgiaAuth) {
                var actionMessage = path.indexOf('/favorites') !== -1 ? 'Sign in to save items to your favorites.'
                    : path.indexOf('/auctions') !== -1 ? 'Sign in to place a bid or save an auction reminder.'
                    : path.indexOf('/orders') !== -1 ? 'Sign in to continue with your order.'
                    : path.indexOf('/notifications') !== -1 ? signInMessage
                    : path.indexOf('/listings') !== -1 ? 'Sign in to create and manage your listings.'
                    : 'Sign in or create an account to continue with this action.';
                window.NostalgiaAuth.promptLogin(actionMessage);
            }
            else if (response.status === 401 && document.body && document.body.dataset.requireAuth === 'true' && !/^\/auth\/(login|register|logout|me)$/.test(path)) {
                if (window.NostalgiaAuth) window.NostalgiaAuth.promptLogin(signInMessage);
            }
            if (response.status === 401) message = signInMessage;
            throw new ApiError(message || ('We could not complete that request. Please try again.'), response.status, payload);
        }
        return payload;
    }

    function query(params) {
        var search = new URLSearchParams();
        Object.keys(params || {}).forEach(function (key) {
            var value = params[key];
            if (value !== undefined && value !== null && value !== '') search.set(key, value);
        });
        var value = search.toString();
        return value ? '?' + value : '';
    }
    function json(method, body) { return { method: method, body: body }; }

    var guestFavoritesKey = 'nostalgia.guestFavorites.v1';
    var guestFavoriteLifetime = 7 * 24 * 60 * 60 * 1000;
    function readGuestFavorites() {
        var now = Date.now(), records = [];
        try {
            var parsed = JSON.parse(window.localStorage.getItem(guestFavoritesKey) || '[]');
            if (Array.isArray(parsed)) records = parsed.filter(function (record) {
                return record && record.id != null && Number(record.expiresAt) > now;
            });
            if (records.length !== parsed.length) window.localStorage.setItem(guestFavoritesKey, JSON.stringify(records));
        } catch (_) { records = []; }
        return records;
    }
    function writeGuestFavorites(records) {
        try { window.localStorage.setItem(guestFavoritesKey, JSON.stringify(records)); }
        catch (_) { throw new ApiError('Guest favorites could not be saved on this device. Check your browser storage settings.', 0); }
    }
    function currentUser() {
        var auth = window.NostalgiaAuth;
        if (!auth) return Promise.resolve(null);
        return Promise.resolve(auth.ready).then(function (value) { return value || auth.getUser && auth.getUser() || null; });
    }
    function guestFavoriteNotice(removed) {
        var toast = document.getElementById('guest-favorite-toast');
        if (!toast) {
            var style = document.createElement('style');
            style.textContent = '.guest-favorite-toast{position:fixed;z-index:10050;left:50%;bottom:24px;display:flex;align-items:flex-start;gap:13px;width:min(680px,calc(100% - 32px));padding:16px 19px;transform:translateX(-50%);border:1px solid #ddc99f;border-radius:14px;background:#fbf7f0;color:#432421;box-shadow:0 14px 44px rgba(41,35,34,.22);font:14px/1.5 Arial,sans-serif;opacity:0;transition:opacity .2s ease,transform .2s ease}.guest-favorite-toast.is-visible{opacity:1;transform:translate(-50%,0)}.guest-favorite-toast[hidden]{display:none}.guest-favorite-toast-icon{display:grid;flex:0 0 34px;width:34px;height:34px;place-items:center;border-radius:50%;background:#efe4cb;color:#9a702b;font-size:18px}.guest-favorite-toast strong{display:block;margin-bottom:2px;font-size:15px}.guest-favorite-toast p{margin:0;color:#685b54}.guest-favorite-toast a{color:#8b6424;font-weight:700;text-underline-offset:2px}.guest-favorite-toast-close{margin-left:auto;border:0;background:transparent;color:#817471;font-size:21px;line-height:1;cursor:pointer}';
            document.head.appendChild(style);
            toast = document.createElement('div');
            toast.id = 'guest-favorite-toast';
            toast.className = 'guest-favorite-toast';
            toast.setAttribute('role', 'status');
            toast.setAttribute('aria-live', 'polite');
            document.body.appendChild(toast);
        }
        if (toast._hideTimer) window.clearTimeout(toast._hideTimer);
        toast.replaceChildren();
        var icon = document.createElement('span'); icon.className = 'guest-favorite-toast-icon'; icon.setAttribute('aria-hidden', 'true'); icon.textContent = removed ? '✓' : '◷';
        var content = document.createElement('div');
        var title = document.createElement('strong'); title.textContent = removed ? 'Removed from Favorites' : "This favorite won't last!";
        var message = document.createElement('p');
        if (removed) message.textContent = 'You can save this piece again anytime.';
        else {
            message.appendChild(document.createTextNode('Guest favorites stay on this device for 7 days. '));
            var signIn = document.createElement('a'); signIn.href = new URL('../login/login.html?returnUrl=' + encodeURIComponent(window.location.pathname + window.location.search), window.location.href).href; signIn.textContent = 'Sign in';
            var join = document.createElement('a'); join.href = new URL('../login/login.html?mode=register&returnUrl=' + encodeURIComponent(window.location.pathname + window.location.search), window.location.href).href; join.textContent = 'Create an account';
            message.append(signIn, document.createTextNode(' or '), join, document.createTextNode(' to keep them.'));
        }
        content.append(title, message);
        var close = document.createElement('button'); close.className = 'guest-favorite-toast-close'; close.type = 'button'; close.setAttribute('aria-label', 'Dismiss'); close.textContent = '×';
        toast.append(icon, content, close);
        toast.hidden = false;
        window.requestAnimationFrame(function () { toast.classList.add('is-visible'); });
        toast._hideTimer = window.setTimeout(hide, removed ? 2600 : 9000);
        function hide() { window.clearTimeout(toast._hideTimer); toast._hideTimer = null; toast.classList.remove('is-visible'); window.setTimeout(function () { toast.hidden = true; }, 220); }
        close.addEventListener('click', hide, { once: true });
    }
    function addGuestFavorite(id, snapshot) {
        var records = readGuestFavorites(), existing = records.find(function (record) { return String(record.id) === String(id); });
        var safeSnapshot = null;
        if (snapshot) {
            var image = snapshot.imageUrl || snapshot.image || '';
            if (image.indexOf('data:') === 0 && image.length > 250000) image = '';
            safeSnapshot = {
                title: String(snapshot.title || '').slice(0, 240),
                sellerName: String(snapshot.sellerName || snapshot.seller || '').slice(0, 160),
                location: String(snapshot.location || snapshot.itemLocation || '').slice(0, 160),
                itemLocation: String(snapshot.itemLocation || snapshot.location || '').slice(0, 160),
                imageUrl: image,
                image: image,
                price: Number.isFinite(Number(snapshot.price)) ? Number(snapshot.price) : null,
                currencyCode: String(snapshot.currencyCode || 'JOD').slice(0, 3),
                itemCondition: String(snapshot.itemCondition || snapshot.condition || '').slice(0, 40),
                listingType: String(snapshot.listingType || '').slice(0, 40)
            };
        }
        if (!existing) records.push({ id: String(id), savedAt: Date.now(), expiresAt: Date.now() + guestFavoriteLifetime, item: safeSnapshot });
        else if (safeSnapshot) existing.item = safeSnapshot;
        writeGuestFavorites(records);
        if (!existing) guestFavoriteNotice(false);
    }
    function removeGuestFavorite(id, shouldNotify) {
        var records = readGuestFavorites(), next = records.filter(function (record) { return String(record.id) !== String(id); });
        writeGuestFavorites(next);
        if (shouldNotify && records.length !== next.length) guestFavoriteNotice(true);
    }
    async function favoriteList() {
        var user = await currentUser();
        var guest = readGuestFavorites();
        if (!user) return guest.map(function (record) { return Object.assign({}, record.item || {}, { id: record.id, listingId: record.id, isGuestFavorite: true, expiresAt: record.expiresAt }); });
        for (var index = 0; index < guest.length; index += 1) {
            try { await request('/users/me/favorites/' + encodeURIComponent(guest[index].id), { method: 'PUT' }); removeGuestFavorite(guest[index].id, false); }
            catch (error) { if (error && error.status === 404) removeGuestFavorite(guest[index].id, false); else throw error; }
        }
        return request('/users/me/favorites');
    }
    async function addFavorite(id, snapshot) {
        var user = await currentUser();
        if (!user) { addGuestFavorite(id, snapshot); return; }
        await request('/users/me/favorites/' + encodeURIComponent(id), { method: 'PUT' });
        removeGuestFavorite(id, false);
    }
    async function removeFavorite(id) {
        var user = await currentUser();
        if (!user) { removeGuestFavorite(id, true); return; }
        await request('/users/me/favorites/' + encodeURIComponent(id), { method: 'DELETE' });
        removeGuestFavorite(id, false);
    }

    window.NostalgiaAPI = {
        request: request,
        ApiError: ApiError,
        baseUrl: baseUrl,
        auth: {
            verifyEmail: function (email, code) { return request('/auth/verify-email', json('POST', { email: email, code: code })); },
            resendConfirmation: function (email) { return request('/auth/resend-confirmation', json('POST', { email: email })); },
            forgotPassword: function (email) { return request('/auth/forgot-password', json('POST', { email: email })); },
            resetPassword: function (data) { return request('/auth/reset-password', json('POST', data)); },
            login: function (data) { return request('/auth/login', json('POST', data)).then(function (result) { resetCsrfToken(); return result; }); },
            register: function (data) { return request('/auth/register', json('POST', data)).then(function (result) { resetCsrfToken(); return result; }); },
            logout: function () { return request('/auth/logout', json('POST', {})).then(function (result) { resetCsrfToken(); return result; }); },
            me: function () { return request('/auth/me'); }
        },
        stats: { public: function () { return request('/public/stats'); } },
        categories: { list: function () { return request('/categories'); } },
        users: {
            me: function () { return request('/users/me'); },
            markProfileSetupPrompted: function () { return request('/users/me/profile-setup-prompted', { method: 'POST' }); },
            updateProfile: function (data, photoFile) {
                if (!photoFile) return request('/users/me', json('PUT', data));
                var body = new FormData();
                Object.keys(data).forEach(function (key) { if (data[key] != null) body.append(key, data[key]); });
                body.append('photo', photoFile, photoFile.name || 'profile.jpg');
                return request('/users/me', { method: 'PUT', body: body });
            },
            settings: function () { return request('/users/me/settings'); },
            saveSettings: function (data) { return request('/users/me/settings', json('PUT', data)); },
            changePassword: function (data) { return request('/users/me/password', json('PUT', data)); }
        },
        listings: {
            list: function (filters) { return request('/listings' + query(filters)); },
            mine: function (filters) { return request('/users/me/listings' + query(filters)); },
            analytics: function (filters) { return request('/users/me/listings/analytics' + query(filters)); },
            get: function (id) { return request('/listings/' + encodeURIComponent(id)); },
            create: function (data) { return request('/listings', json('POST', data)); },
            createWithImages: function (data, files) {
                var body = new FormData();
                Object.keys(data).forEach(function (key) { if (data[key] != null) body.append(key, typeof data[key] === 'object' ? JSON.stringify(data[key]) : data[key]); });
                (files || []).forEach(function (file) { body.append('images', file, file.name); });
                return request('/listings', { method: 'POST', body: body });
            },
            update: function (id, data) { return request('/listings/' + encodeURIComponent(id), json('PUT', data)); },
            updateWithImages: function (id, data, files) {
                var body = new FormData();
                Object.keys(data).forEach(function (key) { if (data[key] != null) body.append(key, typeof data[key] === 'object' ? JSON.stringify(data[key]) : data[key]); });
                (files || []).forEach(function (file) { body.append('images', file, file.name); });
                return request('/listings/' + encodeURIComponent(id), { method: 'PUT', body: body });
            },
            remove: function (id) { return request('/listings/' + encodeURIComponent(id), { method: 'DELETE' }); },
            review: function (id, decision) { return request('/admin/listings/' + encodeURIComponent(id) + '/review', json('POST', decision)); }
        },
        favorites: {
            list: favoriteList,
            add: addFavorite,
            remove: removeFavorite
        },
        auctions: {
            list: function (filters) { return request('/auctions' + query(filters)); },
            get: function (id) { return request('/auctions/' + encodeURIComponent(id)); },
            bid: function (id, amount) { return request('/auctions/' + encodeURIComponent(id) + '/bids', json('POST', { amount: amount })); },
            setAutoBid: function (id, maximum) { return request('/auctions/' + encodeURIComponent(id) + '/auto-bid', json('PUT', { amount: maximum })); },
            stopAutoBid: function (id) { return request('/auctions/' + encodeURIComponent(id) + '/auto-bid', json('DELETE')); },
            // Calls back the moment something changes. Hidden tabs disconnect and catch up when they return.
            live: function (id, onChange, onViewers) {
                var stream = null;
                function open() {
                    if (stream || document.hidden || !window.EventSource) return;
                    stream = new EventSource('/api/auctions/live?auction=' + encodeURIComponent(id || 0));
                    stream.addEventListener('changed', function () { onChange(); });
                    stream.addEventListener('viewers', function (event) { if (onViewers) onViewers(JSON.parse(event.data).viewers); });
                }
                function close() { if (stream) stream.close(); stream = null; }
                document.addEventListener('visibilitychange', function () { if (document.hidden) close(); else { open(); onChange(); } });
                window.addEventListener('pagehide', close);
                window.addEventListener('pageshow', open);
                open();
            },
            setReminder: function (id, enabled) { return request('/auctions/' + encodeURIComponent(id) + '/reminder', json(enabled ? 'PUT' : 'DELETE', enabled ? {} : undefined)); }
        },
        orders: {
            list: function (filters) { return request('/users/me/orders' + query(filters)); },
            analytics: function (filters) { return request('/users/me/orders/analytics' + query(filters)); },
            get: async function (id) {
                var auth = window.NostalgiaAuth;
                var user = auth ? await Promise.resolve(auth.ready).then(function (value) { return value || auth.getUser(); }) : null;
                return request(auth && auth.isAdmin(user) ? '/admin/orders/' + encodeURIComponent(id) + '/details' : '/orders/' + encodeURIComponent(id));
            },
            create: function (data) { return request('/orders', json('POST', data)); },
            cancel: function (id) { return request('/orders/' + encodeURIComponent(id) + '/cancellation', json('POST', {})); },
            startPreparing: function (id) { return request('/orders/' + encodeURIComponent(id) + '/preparation', json('POST', {})); },
            confirmDelivery: function (id) { return request('/orders/' + encodeURIComponent(id) + '/delivery-confirmation', json('POST', {})); },
            renewPickupCode: function (id) { return request('/orders/' + encodeURIComponent(id) + '/pickup-code/renew', json('POST', {})); },
            pickupCode: function (id) { return request('/orders/' + encodeURIComponent(id) + '/pickup-code'); },
            tracking: function (id) { return request('/orders/' + encodeURIComponent(id) + '/tracking'); },
            createPaymentIntent: function (id, data) { return request('/orders/' + encodeURIComponent(id) + '/payment-intent', json('POST', data)); }
        },
        notifications: {
            list: function (filters) { return request('/users/me/notifications' + query(filters)); },
            markRead: function (id) { return request('/users/me/notifications/' + encodeURIComponent(id), json('PATCH', { isRead: true })); },
            update: function (id, data) { return request('/users/me/notifications/' + encodeURIComponent(id), json('PATCH', data)); },
            remove: function (id) { return request('/users/me/notifications/' + encodeURIComponent(id), { method: 'DELETE' }); },
            markAllRead: function () { return request('/users/me/notifications/read-all', json('POST', {})); }
        },
        feedback: {
            submit: function (data) { return request('/feedback', json('POST', data)); },
            review: function (data, orderId) { return request('/reviews' + (orderId ? query({ orderId: orderId }) : ''), json('POST', data)); }
        },
        reviews: { list: function (filters) { return request('/reviews' + query(filters)); } },
        contact: { submit: function (data) { return request('/contact-messages', json('POST', data)); } },
        pickup: {
            get: async function () {
                var data = await request('/users/me/pickup-address');
                if (!data) return null;
                return { name: data.name || data.contactName || '', phone: data.phone || data.phoneNumber || '', governorate: data.governorate || '', city: data.city || '', address: data.address || data.street || '', building: data.building || '', unit: data.unit || '', notes: data.notes || '', latitude: data.latitude, longitude: data.longitude, updatedAt: data.updatedAt };
            },
            save: function (data) {
                return request('/users/me/pickup-address', json('PUT', {
                    name: data.name || data.contactName || '', phone: data.phone || data.phoneNumber || '', governorate: data.governorate, city: data.city,
                    street: data.address || data.street || '', building: data.building, unit: data.unit || null, notes: data.notes || null,
                    latitude: data.latitude, longitude: data.longitude
                }));
            }
        },
        delivery: {
            get: function () { return request('/users/me/delivery-address'); },
            save: function (data) { return request('/users/me/delivery-address', json('PUT', data)); }
        },
        checkout: { quote: function (data) { return request('/checkout/quote', json('POST', data)); } },
        admin: {
            dashboard: function (filters) { return request('/admin/dashboard' + query(filters)); },
            resource: function (name, filters) { return request('/admin/' + encodeURIComponent(name) + query(filters)); },
            update: function (name, id, data) { return request('/admin/' + encodeURIComponent(name) + '/' + encodeURIComponent(id), json('PATCH', data)); },
            couriers: {
                list: function () { return request('/admin/couriers'); },
                create: function (data) { return request('/admin/couriers', json('POST', data)); },
                update: function (id, data) { return request('/admin/couriers/' + encodeURIComponent(id), json('PUT', data)); },
                resetPassword: function (id, newPassword) { return request('/admin/couriers/' + encodeURIComponent(id) + '/reset-password', json('POST', { newPassword: newPassword })); },
                deliveries: function (filters) { return request('/admin/couriers/deliveries' + query(filters)); },
                summary: function () { return request('/admin/couriers/deliveries/summary'); },
                assign: function (deliveryId, courierId) { return request('/admin/couriers/deliveries/' + encodeURIComponent(deliveryId) + '/assign', json('POST', { courierId: courierId })); }
            }
        },
        courier: {
            dashboard: function () { return request('/courier/dashboard'); },
            availability: function (availability) { return request('/courier/availability', json('PUT', { availability: availability })); },
            offers: function () { return request('/courier/offers'); },
            deliveries: function () { return request('/courier/deliveries'); },
            details: function (id) { return request('/courier/deliveries/' + encodeURIComponent(id)); },
            accept: function (id) { return request('/courier/offers/' + encodeURIComponent(id) + '/accept', json('POST', {})); },
            decline: function (id) { return request('/courier/offers/' + encodeURIComponent(id) + '/decline', json('POST', {})); },
            arrived: function (id) { return request('/courier/deliveries/' + encodeURIComponent(id) + '/arrived-at-pickup', json('POST', {})); },
            verifyPickup: function (id, code) { return request('/courier/deliveries/' + encodeURIComponent(id) + '/verify-pickup', json('POST', { code: code })); },
            startDelivery: function (id) { return request('/courier/deliveries/' + encodeURIComponent(id) + '/start-delivery', json('POST', {})); },
            confirmDelivered: function (id, data) { return request('/courier/deliveries/' + encodeURIComponent(id) + '/confirm-delivered', json('POST', data || {})); },
            history: function () { return request('/courier/history'); },
            profile: function () { return request('/courier/profile'); },
            updateProfile: function (data) { return request('/courier/profile', json('PUT', data)); }
        }
    };
})();
