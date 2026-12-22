(function () {
    function key(id) { return 'nostalgia-coupon-' + id; }
    function read(id) { try { return sessionStorage.getItem(key(id)) || ''; } catch (_) { return ''; } }
    function save(id, code) { try { if (code) sessionStorage.setItem(key(id), code); else sessionStorage.removeItem(key(id)); } catch (_) {} }
    function bind(panel, id, apply) {
        if (!panel || !id) return;
        panel.hidden = false;
        var form = panel.querySelector('form'), input = panel.querySelector('input');
        var status = panel.querySelector('.coupon-status'), remove = panel.querySelector('.coupon-remove');
        function show(code, discount) {
            input.value = code || '';
            status.classList.remove('is-error');
            status.textContent = code ? 'Coupon applied · ' + Number(discount).toFixed(2) + ' JD off' : '';
            remove.hidden = !code;
        }
        if (read(id)) input.value = read(id);
        form.addEventListener('submit', async function (event) {
            event.preventDefault();
            var code = input.value.trim().toUpperCase();
            if (!code) { status.textContent = 'Enter a coupon code.'; status.classList.add('is-error'); return; }
            var button = form.querySelector('button'); button.disabled = true;
            try {
                var quote = await apply(code);
                save(id, quote.couponCode); show(quote.couponCode, quote.discountAmount);
            } catch (error) {
                status.textContent = error.message || 'This coupon could not be applied.';
                status.classList.add('is-error');
            } finally { button.disabled = false; }
        });
        remove.addEventListener('click', async function () {
            remove.disabled = true;
            try { await apply(''); save(id, ''); show('', 0); }
            catch (error) { status.textContent = error.message; status.classList.add('is-error'); }
            finally { remove.disabled = false; }
        });
        return { show: show };
    }
    window.NostalgiaCoupons = { read: read, save: save, bind: bind };
})();