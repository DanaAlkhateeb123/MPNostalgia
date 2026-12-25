(function () {
    const api = window.NostalgiaAPI;
    const rowsEl = document.getElementById('deliveries-list');
    const summaryEl = document.getElementById('delivery-summary');
    const filter = document.getElementById('delivery-filter');
    const search = document.getElementById('delivery-search');
    const clearSearch = document.getElementById('clear-delivery-search');
    const countEl = document.getElementById('delivery-result-count');
    const pagination = document.getElementById('delivery-pagination');
    const notice = document.getElementById('courier-admin-toast');
    const pageSize = 10;
    let deliveries = [];
    let couriers = [];
    let page = 1;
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
    function statusClass(status) {
        return ({ 'Unassigned': 'unassigned', 'Offer Pending': 'offered', 'Courier Assigned': 'assigned', 'Pickup In Progress': 'pickup', 'Picked Up': 'picked-up', 'Out for Delivery': 'transit', 'Delivered Awaiting Buyer': 'awaiting', 'Completed': 'completed', 'Cancelled': 'cancelled' })[status] || 'default';
    }
    function renderSummary(summary) {
        const boxes = [
            ['All deliveries', summary.total, 'total'], ['Need assignment', summary.unassigned, 'unassigned'],
            ['Offers sent', summary.offered, 'offered'], ['In progress', summary.active, 'active'],
            ['Awaiting buyer', summary.awaitingBuyerConfirmation, 'awaiting'], ['Completed', summary.completed, 'completed']
        ];
        summaryEl.innerHTML = boxes.map(([label, value, key]) => `<article class="summary-box summary-${key}"><span>${label}</span><strong>${value ?? 0}</strong></article>`).join('');
    }
    function getFiltered() {
        const term = search.value.trim().toLocaleLowerCase();
        if (!term) return deliveries;
        return deliveries.filter(d => [d.orderNumber, d.title, d.status, d.courierName, d.buyerName, d.buyerPhone, d.sellerName, d.sellerPhone, d.pickupAddress, d.deliveryAddress]
            .some(value => String(value ?? '').toLocaleLowerCase().includes(term)));
    }
    function card(d) {
        const canAssign = ['Unassigned', 'Offer Pending', 'Preparing', 'Courier Assigned'].includes(d.status);
        const choices = couriers.filter(c => c.isActive && ((Number(c.slotsUsed ?? (c.activeDeliveries + (c.pendingOffers || 0))) < 3) || (d.offers || []).some(o => Number(o.courierId) === Number(c.id) && o.status === 'Pending')));
        const offerHistory = (d.offers || []).map(o => `<span class="offer-chip ${esc(String(o.status).toLowerCase())}">${esc(o.courierName)} · ${esc(o.status)}${o.isCurrentAssignment ? ' · Current' : ''}</span>`).join('');
        return `<article class="delivery-card">
            <div class="delivery-card-top">
                <div class="delivery-item">
                    <img class="delivery-item-image" src="${esc(d.image || '../assets/nostalgia-mobile-user-v1.png')}" alt="" loading="lazy" onerror="this.src='../assets/nostalgia-mobile-user-v1.png'">
                    <div class="delivery-item-copy"><span class="delivery-order-ref">ORDER ${esc(d.orderNumber || '#' + d.id)}</span><h3>${esc(d.title || 'Marketplace item')}</h3><span class="delivery-date">${d.createdAt ? new Intl.DateTimeFormat((window.NostalgiaLanguage && window.NostalgiaLanguage.get() === 'ar' ? 'ar-JO' : 'en-GB'), { timeZone: 'Asia/Amman', dateStyle: 'medium' }).format(new Date(window.NostalgiaTime.parse(d.createdAt))) : ''}</span></div>
                </div>
                <span class="delivery-status status-${statusClass(d.status)}">${esc(d.status || 'Pending')}</span>
            </div>
            <div class="delivery-route">
                <section class="route-block route-pickup"><span class="route-label"><i></i> PICKUP · SELLER</span><strong>${esc(d.sellerName || 'Seller')}</strong><p>${esc(d.pickupAddress || 'Seller pickup details missing')}</p>${d.sellerPhone ? `<a href="tel:${esc(d.sellerPhone)}">${esc(d.sellerPhone)}</a>` : ''}</section>
                <span class="route-arrow" aria-hidden="true">→</span>
                <section class="route-block route-dropoff"><span class="route-label"><i></i> DELIVERY · BUYER</span><strong>${esc(d.buyerName || 'Buyer')}</strong><p>${esc(d.deliveryAddress || 'Delivery address unavailable')}</p>${d.buyerPhone ? `<a href="tel:${esc(d.buyerPhone)}">${esc(d.buyerPhone)}</a>` : ''}</section>
            </div>
            <div class="delivery-card-bottom">
                <div class="delivery-assignment"><span class="assignment-label">COURIER</span><strong>${esc(d.courierName || 'No Courier assigned')}</strong>${d.courierName ? `<small>Assigned ${d.assignedAt ? new Intl.DateTimeFormat((window.NostalgiaLanguage && window.NostalgiaLanguage.get() === 'ar' ? 'ar-JO' : 'en-GB'), { timeZone: 'Asia/Amman', dateStyle: 'medium' }).format(new Date(window.NostalgiaTime.parse(d.assignedAt))) : ''}</small>` : `<small>${/cancel/i.test(d.status || '') ? 'The order was cancelled' : /completed|delivered/i.test(d.status || '') ? 'Delivered without a courier on the site' : 'Waiting for a Courier assignment'}</small>`}</div>
                ${canAssign ? `<div class="assign-controls"><select aria-label="Choose Courier for order ${esc(d.orderNumber)}" data-courier-for="${d.id}"><option value="">Choose Courier with capacity</option>${choices.map(c => `<option value="${c.id}" ${Number(c.id) === Number(d.courierId) ? 'selected' : ''}>${esc(c.firstName)} ${esc(c.lastName)} · ${Number(c.slotsUsed ?? (c.activeDeliveries + (c.pendingOffers || 0)))}/3 · ${esc(c.availability)}</option>`).join('')}</select><button class="btn-admin" data-assign="${d.id}">${d.courierId ? 'Reassign Courier' : 'Assign Courier'}</button></div>` : ''}
            </div>
            <details class="delivery-offers"><summary>Assignment history <span>${(d.offers || []).length}</span></summary><div class="offer-history">${offerHistory || '<span class="offer-empty">No offers have been sent for this delivery.</span>'}</div></details>
        </article>`;
    }
    function render() {
        const matching = getFiltered();
        const totalPages = Math.max(1, Math.ceil(matching.length / pageSize));
        page = Math.min(page, totalPages);
        const start = (page - 1) * pageSize;
        const visible = matching.slice(start, start + pageSize);
        clearSearch.hidden = !search.value;
        countEl.textContent = matching.length ? `Showing ${start + 1}–${Math.min(start + pageSize, matching.length)} of ${matching.length} deliveries` : '0 deliveries';
        rowsEl.innerHTML = visible.length ? visible.map(card).join('') : `<div class="delivery-empty"><span>⌕</span><strong>No deliveries found</strong><p>Try another search or change the status filter.</p></div>`;
        if (totalPages <= 1) { pagination.innerHTML = ''; return; }
        const buttons = [];
        buttons.push(`<button type="button" class="page-arrow" data-page="${page - 1}" ${page === 1 ? 'disabled' : ''} aria-label="Previous page">‹</button>`);
        for (let n = 1; n <= totalPages; n++) {
            if (totalPages > 7 && n > 2 && n < totalPages - 1 && Math.abs(n - page) > 1) {
                if (n === 3 || n === totalPages - 2) buttons.push('<span class="page-ellipsis">…</span>');
                continue;
            }
            buttons.push(`<button type="button" class="page-number ${n === page ? 'active' : ''}" data-page="${n}" aria-current="${n === page ? 'page' : 'false'}">${n}</button>`);
        }
        buttons.push(`<button type="button" class="page-arrow" data-page="${page + 1}" ${page === totalPages ? 'disabled' : ''} aria-label="Next page">›</button>`);
        pagination.innerHTML = `<span class="page-caption">Page ${page} of ${totalPages}</span><div class="page-buttons">${buttons.join('')}</div>`;
    }
    async function load() {
        rowsEl.innerHTML = '<div class="delivery-loading">Loading delivery records…</div>';
        try {
            const [summary, rows, courierRows] = await Promise.all([
                api.admin.couriers.summary(),
                api.admin.couriers.deliveries({ status: filter.value }),
                api.admin.couriers.list()
            ]);
            deliveries = rows.slice().sort((a, b) => (Date.parse(b.createdAt) || 0) - (Date.parse(a.createdAt) || 0) || b.id - a.id);
            couriers = courierRows;
            renderSummary(summary);
            render();
        } catch (error) {
            rowsEl.innerHTML = `<div class="delivery-empty"><strong>Could not load deliveries</strong><p>${esc(error.message || 'Please try again.')}</p></div>`;
            pagination.innerHTML = '';
        }
    }
    filter.addEventListener('change', () => { page = 1; load(); });
    search.addEventListener('input', () => { page = 1; render(); });
    clearSearch.addEventListener('click', () => { search.value = ''; page = 1; render(); search.focus(); });
    pagination.addEventListener('click', event => {
        const button = event.target.closest('[data-page]');
        if (!button || button.disabled) return;
        page = Number(button.dataset.page);
        render();
        document.querySelector('.delivery-section').scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    rowsEl.addEventListener('click', async event => {
        const button = event.target.closest('[data-assign]');
        if (!button) return;
        const select = rowsEl.querySelector(`[data-courier-for="${button.dataset.assign}"]`);
        if (!select.value) return toast('Choose an available Courier first.');
        button.disabled = true;
        try {
            await api.admin.couriers.assign(button.dataset.assign, Number(select.value));
            toast('Courier assignment saved.');
            await load();
        } catch (error) {
            button.disabled = false;
            toast(error.message || 'Could not assign this delivery.');
        }
    });
    load();
})();
