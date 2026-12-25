/* "Compare prices": what similar items on Nostalgia ask or sold for. The seller decides the price. */
document.addEventListener('DOMContentLoaded', function () {
    var button = document.getElementById('price-advisor-button'), panel = document.getElementById('price-advisor');
    if (!button || !panel) return;
    var title = document.getElementById('item-title'), price = document.getElementById('price');
    var editId = Number(new URLSearchParams(window.location.search).get('edit')) || null;
    function el(tag, className, text) { var node = document.createElement(tag); if (className) node.className = className; if (text != null) node.textContent = text; return node; }
    function money(n) { return Number(n).toFixed(2).replace(/\.00$/, '') + ' JD'; }
    function show(parts) { panel.hidden = false; panel.replaceChildren.apply(panel, parts); }
    function isAuction() { var active = document.querySelector('.type-pill.is-active'); return !!active && active.dataset.listingType === 'auction'; }

    button.addEventListener('click', async function () {
        if (title.value.trim().length < 3) { show([el('p', 'price-advisor-note', 'Write the item title first, so we can find similar items.')]); title.focus(); return; }
        button.disabled = true;
        show([el('p', 'price-advisor-note', 'Comparing with similar items…')]);
        try {
            var advice = await window.NostalgiaAPI.request('/discovery/price', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: title.value.trim(), listingId: editId }) });
            var parts = [];
            if (advice.enough) {
                var head = el('div', 'price-advisor-head'), words = el('div');
                words.append(el('span', 'price-advisor-label', 'Suggested price'), el('strong', 'price-advisor-amount', money(advice.suggested)));
                head.append(words);
                var use = el('button', 'btn-secondary btn--pill', 'Use this price');
                use.type = 'button';
                use.addEventListener('click', function () { price.value = Number(advice.suggested).toFixed(2); price.dispatchEvent(new Event('input', { bubbles: true })); price.focus(); });
                if (!isAuction()) head.append(use);
                parts.push(head);
                var range = el('p', 'price-advisor-note');
                range.append(el('span', '', 'Similar items range:'), ' ', el('bdi', '', money(advice.low)), ' – ', el('bdi', '', money(advice.high)));
                parts.push(range, el('p', 'price-advisor-note', 'This is the middle price of the items below. Adjust it for your item’s condition.'));
                if (isAuction()) parts.push(el('p', 'price-advisor-note', 'This is a selling price. A starting bid is usually lower.'));
            } else {
                parts.push(el('p', 'price-advisor-note', advice.items.length ? 'There are too few similar items to suggest a price. Here is what we found:' : 'There are no similar items to compare with yet. Set the price you think is fair.'));
            }
            if (advice.items.length) {
                var list = el('ul', 'price-advisor-list');
                advice.items.forEach(function (item) {
                    var row = el('li'), name = el('span', 'price-advisor-item', item.title), facts = el('small');
                    name.dataset.noTranslate = ''; name.dir = 'auto';
                    var condition = String(item.condition || '').replace(/-/g, ' ').toLowerCase().replace(/^./, function (c) { return c.toUpperCase(); });
                    facts.append(el('span', '', item.sold ? 'Sold' : 'For sale'), ' · ', el('span', '', condition));
                    var copy = el('div'); copy.append(name, facts);
                    row.append(copy, el('b', '', money(item.price)));
                    list.append(row);
                });
                parts.push(list);
            }
            show(parts);
        } catch (error) {
            show([el('p', 'price-advisor-note', error.message || 'Price comparison is not available right now.')]);
        } finally { button.disabled = false; }
    });
    title.addEventListener('input', function () { panel.hidden = true; });
});
