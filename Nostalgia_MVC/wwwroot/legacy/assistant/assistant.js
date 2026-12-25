(function () {
    'use strict';
    if (document.querySelector('.nostalgia-assistant')) return;
    const user = window.NostalgiaAuth?.getUser();
    if (!user) return;

    const style = document.createElement('link');
    style.rel = 'stylesheet';
    style.href = '/legacy/assistant/assistant.css?v=13';
    document.head.appendChild(style);

    const root = document.createElement('div');
    root.className = 'nostalgia-assistant';
    root.innerHTML = `
        <section class="na-panel" id="na-panel" role="dialog" aria-label="Nostalgia assistant" aria-modal="false" hidden>
            <header class="na-head">
                <img class="na-head-avatar" src="/legacy/assistant/assets/nostalgia-robot-mascot.png" alt="">
                <div class="na-head-copy"><strong>Nostalgia assistant</strong><span>Here to help with your shopping journey</span></div>
                <span class="na-status-emoji" data-na-status role="img" aria-label="Ready to help" title="Ready to help">😊</span>
                <button class="na-close" type="button" aria-label="Close assistant">×</button>
            </header>
            <div class="na-messages" role="log" aria-live="polite"></div>
            <div class="na-suggestions"><button type="button" data-na-orders>Where is my order?</button><button type="button">How does buying work?</button><button type="button">How can I sell an item?</button></div>
            <form class="na-form"><textarea class="na-input" rows="1" maxlength="1000" placeholder="Ask Nostalgia…" aria-label="Ask Nostalgia"></textarea><button class="na-send" type="submit" aria-label="Send message">➤</button></form>
            <p class="na-note">Helpful answers from AI. Order and account details remain private.</p>
        </section>
        <aside class="na-intro" aria-live="polite" hidden>
            <div class="na-intro-card">
                <span class="na-intro-eyebrow">YOUR NOSTALGIA GUIDE</span>
                <p class="na-intro-greeting"></p>
                <button class="na-intro-dismiss" type="button" aria-label="Dismiss welcome message">×</button>
            </div>
        </aside>
        <button class="na-toggle" type="button" aria-label="Open Nostalgia assistant" aria-expanded="false" aria-controls="na-panel" title="Drag to move; click to chat"><img class="na-companion" src="/legacy/assistant/assets/nostalgia-robot-mascot.png" alt="Nostalgia robot assistant"></button>`;
    document.body.appendChild(root);

    const panel = root.querySelector('.na-panel');
    const toggle = root.querySelector('.na-toggle');
    const close = root.querySelector('.na-close');
    const messages = root.querySelector('.na-messages');
    const form = root.querySelector('.na-form');
    const input = root.querySelector('.na-input');
    const send = root.querySelector('.na-send');
    const suggestions = root.querySelector('.na-suggestions');
    if (window.NostalgiaAuth.isAdmin() || window.NostalgiaAuth.isCourier()) root.querySelector('[data-na-orders]').remove();
    const intro = root.querySelector('.na-intro');
    const introDismiss = root.querySelector('.na-intro-dismiss');
    const statusEmoji = root.querySelector('[data-na-status]');
    const key = 'nostalgia.assistant.history.' + (user?.id || 'user');
    const introKey = 'nostalgia.assistant.welcome.v2.' + (user.id || user.email || 'user');
    const companionKey = 'nostalgia.assistant.entrance.v2.' + (user.id || user.email || 'user');
    // v2 resets coordinates recorded before the draggable control had stable dimensions.
    const positionKey = 'nostalgia.assistant.position.v2.' + (user.id || user.email || 'user');
    const firstName = (user.firstName || user.name || user.email?.split('@')[0] || 'there').trim().split(/\s+/)[0];
    root.querySelector('.na-intro-greeting').textContent = `Hi ${firstName}! Welcome to Nostalgia! I'm your personal assistant. How can I help you today?`;
    let introTimer;
    let history = [];
    try {
        const saved = JSON.parse(sessionStorage.getItem(key) || '[]');
        if (Array.isArray(saved)) history = saved.filter((m) => m && ['user', 'assistant'].includes(m.role) && typeof m.content === 'string').slice(-12);
    } catch (_) { history = []; }

    function addMessage(role, text, status, welcome) {
        const bubble = document.createElement('div');
        bubble.className = 'na-msg ' + (role === 'user' ? 'na-msg-user' : 'na-msg-bot') + (status ? ' na-msg-status' : '');
        bubble.dir = 'auto';
        if (!welcome) bubble.dataset.noTranslate = '';
        bubble.textContent = text;
        messages.appendChild(bubble);
        messages.scrollTop = messages.scrollHeight;
        return bubble;
    }
    function addItems(data) {
        const list = document.createElement('div');
        list.className = 'na-items';
        data.items.forEach((item) => {
            const link = document.createElement('a');
            link.className = 'na-item';
            link.href = '/legacy/item-details/item-details.html?item=' + encodeURIComponent(item.id);
            const image = document.createElement('img');
            image.alt = '';
            if (item.imageUrl) image.src = item.imageUrl;
            const copy = document.createElement('span');
            const name = document.createElement('bdi');
            name.dataset.noTranslate = '';
            name.textContent = item.title;
            const price = document.createElement('b');
            price.textContent = item.price == null ? 'Price unavailable' : Number(item.price).toFixed(2) + ' JD';
            copy.append(name, price);
            link.append(image, copy);
            list.appendChild(link);
        });
        if (data.searchUrl) {
            const more = document.createElement('a');
            more.className = 'na-more';
            more.href = data.searchUrl;
            more.textContent = 'See all matches';
            list.appendChild(more);
        }
        messages.appendChild(list);
    }
    // Links come from our own server; anything that is not a page of this site is ignored.
    const ownLink = (url) => typeof url === 'string' && /^\/(legacy|api\/orders)\//.test(url);
    function addOrders(data) {
        const list = document.createElement('div');
        list.className = 'na-items';
        list.dataset.noTranslate = '';
        (data.orders || []).filter((order) => ownLink(order.url)).forEach((order) => {
            const link = document.createElement('a');
            link.className = 'na-item';
            link.href = order.url;
            const image = document.createElement('img');
            image.alt = '';
            if (order.imageUrl) image.src = order.imageUrl;
            const copy = document.createElement('span');
            const name = document.createElement('bdi');
            name.textContent = order.title;
            const status = document.createElement('b');
            status.dir = 'auto';
            status.textContent = order.status;
            copy.append(name, status);
            link.append(image, copy);
            list.appendChild(link);
        });
        (data.links || []).filter((link) => ownLink(link.url)).forEach((item) => {
            const link = document.createElement('a');
            link.className = 'na-go';
            link.dir = 'auto';
            link.href = item.url;
            link.textContent = item.label;
            if (item.url.startsWith('/api/')) { link.target = '_blank'; link.rel = 'noopener'; }
            list.appendChild(link);
        });
        messages.appendChild(list);
    }
    const expressions = {
        smile: ['😊', 'Ready to help'], focused: ['👀', 'Reading your message'], thinking: ['🤔', 'Thinking'],
        excited: ['✨', 'I have an answer'], surprised: ['😮', 'Something went wrong'], wink: ['😉', 'Here to help']
    };
    function setExpression(state) {
        const expression = expressions[state] || expressions.smile;
        root.dataset.state = state;
        statusEmoji.textContent = expression[0];
        statusEmoji.setAttribute('aria-label', expression[1]);
        statusEmoji.title = expression[1];
    }
    history.forEach((m) => addMessage(m.role, m.content));
    if (history.length) suggestions.hidden = true;
    else addMessage('assistant', `Hi ${firstName}! I can help with buying, selling, listings, and how Nostalgia works. What would you like to know?`, false, true);

    setExpression('smile');
    try {
        if (!sessionStorage.getItem(companionKey)) {
            sessionStorage.setItem(companionKey, '1');
            root.classList.add('na-companion-entering');
            window.setTimeout(() => root.classList.remove('na-companion-entering'), 3400);
        }
        if (window.NostalgiaAuth.isAdmin()) watchForAdministrator();
        else welcome();
    } catch (_) { /* The chat remains available if browser storage is disabled. */ }

    function showIntro(milliseconds) {
        window.clearTimeout(introTimer);
        root.classList.remove('na-intro-leaving');
        intro.hidden = false;
        root.classList.add('na-intro-active');
        introTimer = window.setTimeout(hideIntro, milliseconds);
    }
    function welcome() {
        if (sessionStorage.getItem(introKey)) return;
        sessionStorage.setItem(introKey, '1');
        showIntro(9000);
    }

    /* For the administrator the robot says what is waiting: once when they arrive, and again only when something new comes in */
    function watchForAdministrator() {
        const toldKey = 'nostalgia.assistant.told.' + (user.id || 'admin');
        async function look() {
            if (document.hidden || !panel.hidden) return;
            let items;
            try {
                const response = await fetch('/api/admin/today?assistant=true', { credentials: 'include', cache: 'no-store', headers: { Accept: 'application/json' } });
                if (!response.ok) return;
                items = (await response.json()).items || [];
            } catch (_) { return; }
            let told = {};
            try { told = JSON.parse(sessionStorage.getItem(toldKey) || '{}'); } catch (_) { /* Start again. */ }
            const fresh = items.filter((item) => !told[item.key] || item.newest > told[item.key]);
            fresh.forEach((item) => { told[item.key] = item.newest; });
            try { sessionStorage.setItem(toldKey, JSON.stringify(told)); } catch (_) { return; }
            if (!items.length) { welcome(); return; }
            // The dashboard already shows the same list.
            if (!fresh.length || document.getElementById('today-list')) return;
            sessionStorage.setItem(introKey, '1');
            const list = document.createElement('ul');
            list.className = 'na-waiting';
            fresh.forEach((item) => {
                const line = document.createElement('li'), link = document.createElement('a'), count = document.createElement('b'), label = document.createElement('span');
                link.href = new URL(item.href, location.origin + '/legacy/home/').href;
                count.textContent = item.count; label.textContent = item.label;
                link.append(count, label); line.append(link); list.append(line);
            });
            intro.querySelector('.na-waiting')?.remove();
            intro.querySelector('.na-intro-greeting').textContent = `Hi ${firstName}! This needs you:`;
            intro.querySelector('.na-intro-greeting').after(list);
            introDismiss.setAttribute('aria-label', 'Dismiss message');
            showIntro(20000);
        }
        look();
        window.setInterval(look, 120000);
        document.addEventListener('visibilitychange', look);
    }

    function hideIntro() {
        if (intro.hidden) return;
        root.classList.add('na-intro-leaving');
        window.setTimeout(() => { intro.hidden = true; root.classList.remove('na-intro-active', 'na-intro-leaving'); }, 420);
    }

    function clampPosition(x, y) {
        const rect = toggle.getBoundingClientRect();
        return { x: Math.max(8, Math.min(window.innerWidth - rect.width - 8, x)), y: Math.max(8, Math.min(window.innerHeight - rect.height - 8, y)) };
    }
    function setPosition(x, y, persist) {
        const p = clampPosition(x, y);
        root.style.left = p.x + 'px'; root.style.top = p.y + 'px'; root.style.right = 'auto'; root.style.bottom = 'auto';
        if (persist) { try { sessionStorage.setItem(positionKey, JSON.stringify(p)); } catch (_) {} }
        if (!panel.hidden) placePanel();
    }
    function placePanel() {
        const r = toggle.getBoundingClientRect();
        const width = Math.min(365, window.innerWidth - 24);
        const height = Math.min(500, window.innerHeight - 24);
        let left = r.left - width - 16;
        if (left < 12) left = r.right + 16;
        left = Math.max(12, Math.min(window.innerWidth - width - 12, left));
        let top = Math.max(12, Math.min(window.innerHeight - height - 12, r.bottom - height));
        panel.style.left = left + 'px'; panel.style.top = top + 'px'; panel.style.right = 'auto'; panel.style.bottom = 'auto';
    }
    let positionRestored = false;
    function restorePosition() {
        if (positionRestored) return;
        positionRestored = true;
        try {
            const savedPosition = JSON.parse(sessionStorage.getItem(positionKey) || 'null');
            const rect = toggle.getBoundingClientRect();
            if (savedPosition && rect.width > 0 && rect.height > 0 && Number.isFinite(savedPosition.x) && Number.isFinite(savedPosition.y)) {
                setPosition(savedPosition.x, savedPosition.y, false);
            }
        } catch (_) {}
    }
    style.addEventListener('load', restorePosition, { once: true });
    // Fallback for browsers that don't dispatch the stylesheet load event.
    window.setTimeout(restorePosition, 1200);

    function setOpen(open) {
        panel.hidden = !open;
        toggle.setAttribute('aria-expanded', String(open));
        if (open) { placePanel(); hideIntro(); setExpression('focused'); input.focus(); }
        else setExpression('smile');
    }
    let pointerStart = null, dragged = false, suppressClick = false;
    toggle.addEventListener('pointerdown', (event) => {
        if (event.button !== undefined && event.button !== 0) return;
        const r = toggle.getBoundingClientRect();
        pointerStart = { id: event.pointerId, x: event.clientX, y: event.clientY, left: r.left, top: r.top };
        dragged = false;
        toggle.setPointerCapture?.(event.pointerId);
    });
    toggle.addEventListener('pointermove', (event) => {
        if (!pointerStart || event.pointerId !== pointerStart.id) return;
        const dx = event.clientX - pointerStart.x, dy = event.clientY - pointerStart.y;
        if (!dragged && Math.hypot(dx, dy) < 7) return;
        dragged = true;
        event.preventDefault();
        setPosition(pointerStart.left + dx, pointerStart.top + dy, false);
    });
    function finishDrag(event) {
        if (!pointerStart || event.pointerId !== pointerStart.id) return;
        if (dragged) { const r = toggle.getBoundingClientRect(); setPosition(r.left, r.top, true); suppressClick = true; }
        pointerStart = null;
    }
    toggle.addEventListener('pointerup', finishDrag);
    toggle.addEventListener('pointercancel', finishDrag);
    toggle.addEventListener('click', () => { if (suppressClick) { suppressClick = false; return; } setOpen(panel.hidden); });
    toggle.addEventListener('keydown', (event) => {
        const delta = 20;
        const moves = { ArrowLeft: [-delta, 0], ArrowRight: [delta, 0], ArrowUp: [0, -delta], ArrowDown: [0, delta] };
        if (moves[event.key]) { event.preventDefault(); const r = toggle.getBoundingClientRect(); setPosition(r.left + moves[event.key][0], r.top + moves[event.key][1], true); }
    });
    window.addEventListener('resize', () => { const r = toggle.getBoundingClientRect(); setPosition(r.left, r.top, false); if (!panel.hidden) placePanel(); });
    introDismiss.addEventListener('click', hideIntro);
    close.addEventListener('click', () => { setOpen(false); toggle.focus(); });
    document.addEventListener('keydown', (event) => { if (event.key === 'Escape' && !panel.hidden) setOpen(false); });
    suggestions.addEventListener('click', (event) => {
        const button = event.target.closest('button');
        if (button) { input.value = button.textContent; form.requestSubmit(); }
    });
    input.addEventListener('focus', () => { if (!send.disabled) setExpression('focused'); });
    input.addEventListener('blur', () => { if (!send.disabled && panel.hidden) setExpression('smile'); });
    input.addEventListener('input', () => { input.style.height = 'auto'; input.style.height = Math.min(input.scrollHeight, 100) + 'px'; setExpression(input.value.trim() ? 'focused' : 'smile'); });
    form.addEventListener('submit', async (event) => {
        event.preventDefault();
        const question = input.value.trim();
        if (!question || send.disabled) return;
        input.value = '';
        input.style.height = 'auto';
        suggestions.hidden = true;
        history.push({ role: 'user', content: question });
        history = history.slice(-12);
        addMessage('user', question);
        const waiting = addMessage('assistant', 'Thinking…', true);
        setExpression('thinking');
        let completedExpression = 'excited';
        send.disabled = true;
        input.disabled = true;
        try {
            const tokenResponse = await fetch('/api/auth/csrf', { credentials: 'include', cache: 'no-store' });
            if (!tokenResponse.ok) throw new Error('Please sign in again to use the assistant.');
            const tokenData = await tokenResponse.json();
            const response = await fetch('/api/assistant/chat', {
                method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json', 'RequestVerificationToken': tokenData.requestToken },
                body: JSON.stringify({ message: question, history: history.slice(0, -1) })
            });
            const data = await response.json().catch(() => ({}));
            if (!response.ok) throw new Error(data.message || 'The assistant could not answer. Please try again.');
            waiting.classList.remove('na-msg-status');
            waiting.textContent = data.reply;
            if (Array.isArray(data.items) && data.items.length) addItems(data);
            if ((data.orders || []).length || (data.links || []).length) addOrders(data);
            // The titles are kept too, so a follow-up question can refer to them.
            history.push({ role: 'assistant', content: data.reply + (data.items || []).map((item) => '\n' + item.title + (item.price == null ? '' : ' - ' + item.price + ' JD')).join('') + (data.orders || []).map((order) => '\n' + order.title + ' - ' + order.status).join('') });
            history = history.slice(-12);
            sessionStorage.setItem(key, JSON.stringify(history));
            setExpression('excited');
            // Long enough to read the reply before the page changes.
            if (ownLink(data.openUrl) && data.openUrl !== location.pathname + location.search) window.setTimeout(() => { location.href = data.openUrl; }, 1400);
        } catch (error) {
            waiting.textContent = error.message || 'The assistant is unavailable right now.';
            completedExpression = 'surprised';
        } finally {
            send.disabled = false;
            input.disabled = false;
            input.focus();
            messages.scrollTop = messages.scrollHeight;
            setExpression(completedExpression);
            window.setTimeout(() => { if (!send.disabled) setExpression(input.value.trim() ? 'focused' : 'smile'); }, 2200);
        }
    });
})();
