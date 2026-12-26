/* Admin settings: what the assistant points out, the announcement, the fees, the support email and the discount coupons. */
(function () {
    'use strict';
    var host, toast, saved = null, coupons = [], editing = null;

    function arabic() { return document.documentElement.lang === 'ar'; }
    function t(english, translated) { return arabic() ? translated : english; }
    function esc(text) { var box = document.createElement('i'); box.textContent = text == null ? '' : text; return box.innerHTML.replace(/"/g, '&quot;'); }
    function money(value) { return (Math.round(value * 100) / 100).toFixed(2) + t(' JD', ' دينار'); }
    function form() { return host.querySelector('[data-settings-form]'); }
    function today() { return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Amman' }); }
    function day(value) { return new Intl.DateTimeFormat(arabic() ? 'ar-JO-u-nu-latn' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(value + 'T00:00:00Z')); }

    function head(title, note) { return '<div class="panel-head"><div><h3>' + title + '</h3><p>' + note + '</p></div></div>'; }
    function toggle(name, title, note) { return '<label class="admin-setting-toggle"><span><strong>' + title + '</strong><small>' + note + '</small></span><input class="admin-switch" type="checkbox" name="' + name + '"></label>'; }
    function amount(name, label, most, unit) { return '<div class="admin-setting-field"><label for="set-' + name + '">' + label + '</label><span class="set-amount"><input id="set-' + name + '" name="' + name + '" type="number" min="0" max="' + most + '" step="0.01" required dir="ltr"><span>' + unit + '</span></span></div>'; }

    function draw() {
        host.setAttribute('data-no-translate', '');
        host.innerHTML = '<form class="grid admin-settings-grid span-12" data-settings-form novalidate>' +
            '<article class="panel admin-data-panel admin-setting-panel">' + head(t('What the assistant tells you', 'ما ينبهك إليه المساعد'), t('The robot speaks up when one of these is waiting', 'يخبرك الروبوت عندما يكون أحد هذه الأمور بانتظارك')) +
                toggle('listingAlerts', t('New listings', 'إعلانات جديدة'), t('A listing is waiting for your approval', 'إعلان بانتظار موافقتك')) +
                toggle('orderAlerts', t('Orders and messages', 'الطلبات والرسائل'), t('An order needs a courier, or a customer wrote to you', 'طلب يحتاج إلى مندوب، أو رسالة وصلتك من زبون')) +
                toggle('auctionAlerts', t('Auctions ending today', 'مزادات تنتهي اليوم'), t('A live auction closes before midnight', 'مزاد مباشر ينتهي قبل منتصف الليل')) + '</article>' +
            '<article class="panel admin-data-panel admin-setting-panel">' + head(t('Announcement', 'إعلان الموقع'), t('One line on top of the site for every visitor', 'سطر أعلى الموقع يراه كل الزوار')) +
                toggle('announcementOn', t('Show it', 'إظهاره'), t('Visitors can close it, and see the next one you write', 'يستطيع الزائر إغلاقه، ويظهر له الإعلان التالي')) +
                '<div class="admin-setting-group set-lines"><div class="admin-setting-field"><label for="set-announcement">' + t('In English', 'بالإنجليزية') + '</label><input id="set-announcement" name="announcement" maxlength="160" dir="ltr" placeholder="Free delivery this week"></div>' +
                '<div class="admin-setting-field"><label for="set-announcementArabic">' + t('In Arabic', 'بالعربية') + '</label><input id="set-announcementArabic" name="announcementArabic" maxlength="160" dir="rtl" placeholder="التوصيل مجاني هذا الأسبوع"></div>' +
                '<small class="admin-muted">' + t('Write one language and it is shown in both.', 'إذا كتبت لغة واحدة فستظهر في اللغتين.') + '</small></div></article>' +
            // Its fields belong to the coupon form below, so saving a coupon never saves the settings around it.
            '<article class="panel admin-data-panel admin-setting-panel set-wide" data-coupons></article>' +
            '<article class="panel admin-data-panel admin-setting-panel">' + head(t('Delivery and commission', 'التوصيل والعمولة'), t('For new orders only. Earlier orders keep their amounts', 'للطلبات الجديدة فقط. تحتفظ الطلبات السابقة بمبالغها')) +
                '<div class="set-amounts">' + amount('minimumDeliveryFee', t('Lowest delivery fee', 'أقل رسوم توصيل'), 100, t('JD', 'دينار')) + amount('maximumDeliveryFee', t('Highest delivery fee', 'أعلى رسوم توصيل'), 100, t('JD', 'دينار')) + amount('commissionPercent', t('Commission', 'العمولة'), 50, '%') + '</div>' +
                '<p class="set-example" data-example aria-live="polite"></p></article>' +
            '<article class="panel admin-data-panel admin-setting-panel">' + head(t('Support email', 'بريد الدعم'), t('Customers see it on the Contact Us page', 'يظهر للزبائن في صفحة تواصل معنا')) +
                '<div class="admin-setting-group"><div class="admin-setting-field"><label for="set-supportEmail">' + t('Email address', 'البريد الإلكتروني') + '</label><input id="set-supportEmail" name="supportEmail" type="email" dir="ltr" maxlength="255" placeholder="name@example.com"><small class="admin-muted">' + t('Leave it empty to show the address the site sends email from.', 'اتركه فارغًا ليظهر البريد الذي يرسل منه الموقع.') + '</small></div><p class="set-now" data-email-now aria-live="polite"></p></div></article>' +
            '<div class="admin-save-row"><button class="d-btn d-btn--ghost" type="reset">' + t('Undo changes', 'تراجع عن التغييرات') + '</button><button class="d-btn" type="submit" data-save disabled>' + t('Save settings', 'حفظ الإعدادات') + '</button></div></form><form id="coupon-form" data-coupon-form novalidate hidden></form>';
        form().addEventListener('submit', save);
        form().addEventListener('reset', function () { setTimeout(function () { fill(saved); }, 0); });
        form().addEventListener('input', example);
        drawCoupons();
    }
    function values() {
        var all = {};
        Array.from(form().elements).forEach(function (field) { if (field.name) all[field.name] = field.type === 'checkbox' ? field.checked : field.type === 'number' ? (field.value === '' ? null : Number(field.value)) : field.value; });
        return all;
    }
    function fill(from) {
        if (!from) return;
        Object.keys(from).forEach(function (key) { var field = form().elements[key]; if (!field) return; if (field.type === 'checkbox') field.checked = Boolean(from[key]); else field.value = from[key] == null ? '' : from[key]; });
        // Saving before the saved choices are shown would switch everything off.
        form().querySelector('[data-save]').disabled = false;
        host.querySelector('[data-email-now]').innerHTML = t('Customers see now', 'يظهر للزبائن الآن') + ' <strong dir="ltr">' + esc(saved.supportEmail || saved.usualSupportEmail) + '</strong>';
        example();
    }
    function example() {
        var now = values(), box = host.querySelector('[data-example]');
        if (now.minimumDeliveryFee == null || now.maximumDeliveryFee == null || now.commissionPercent == null) { box.textContent = ''; return; }
        var kept = Math.round(now.commissionPercent * 100) / 100;
        box.textContent = t('Delivery costs ' + money(now.minimumDeliveryFee) + ' inside Irbid and grows with the distance up to ' + money(now.maximumDeliveryFee) + ' in Aqaba. From an item of 100 JD, Nostalgia keeps ' + money(kept) + ' and the seller receives ' + money(100 - kept) + '.',
            'التوصيل ' + money(now.minimumDeliveryFee) + ' داخل إربد، ويزيد مع المسافة حتى ' + money(now.maximumDeliveryFee) + ' في العقبة. من قطعة سعرها 100 دينار تحتفظ نوستالجيا بـ ' + money(kept) + ' ويستلم البائع ' + money(100 - kept) + '.');
    }
    async function save(event) {
        event.preventDefault();
        var button = form().querySelector('[data-save]'), now = values();
        button.disabled = true;
        try { await window.NostalgiaAPI.request('/admin/settings', { method: 'PUT', body: now }); saved = await window.NostalgiaAPI.admin.resource('settings'); fill(saved); toast('Settings saved.'); }
        catch (error) { toast(error.message || 'Could not save settings.'); }
        button.disabled = false;
    }

    /* Coupons work on their own: each one is saved by its own button */
    function drawCoupons() {
        var box = host.querySelector('[data-coupons]'), one = coupons.find(function (c) { return c.id === editing; });
        box.innerHTML = head(t('Discount coupons', 'كوبونات الخصم'), t('For fixed-price items. Each customer can use a coupon once. The seller receives the full amount; Nostalgia pays the discount', 'للقطع بسعر ثابت، ومرة واحدة لكل زبون. يستلم البائع مبلغه كاملًا، وتتحمل نوستالجيا الخصم')) +
            '<div class="set-coupon-form"><div class="admin-setting-field"><label for="coupon-code">' + t('Code', 'الرمز') + '</label><input form="coupon-form" id="coupon-code" name="code" maxlength="40" dir="ltr" autocomplete="off" placeholder="SPRING20" value="' + esc(one && one.code) + '"' + (one ? ' disabled' : '') + '></div>' +
            '<div class="admin-setting-field"><label for="coupon-percent">' + t('Discount', 'الخصم') + '</label><span class="set-amount"><input form="coupon-form" id="coupon-percent" name="percent" type="number" min="1" max="100" step="0.01" dir="ltr" placeholder="20" value="' + (one ? one.percent : '') + '"><span>%</span></span></div>' +
            '<div class="admin-setting-field"><label for="coupon-most">' + t('Highest discount (optional)', 'أعلى خصم (اختياري)') + '</label><span class="set-amount"><input form="coupon-form" id="coupon-most" name="maxDiscount" type="number" min="0.5" max="10000" step="0.01" dir="ltr" placeholder="10" value="' + (one && one.maxDiscount != null ? one.maxDiscount : '') + '"><span>' + t('JD', 'دينار') + '</span></span></div>' +
            '<div class="admin-setting-field"><label for="coupon-day">' + t('Last day (optional)', 'آخر يوم (اختياري)') + '</label><input form="coupon-form" id="coupon-day" name="lastDay" type="date" min="' + today() + '" value="' + esc(one && one.lastDay) + '"></div>' +
            '<div class="set-coupon-buttons"><button class="admin-action admin-action--primary" type="submit" form="coupon-form">' + (one ? t('Save coupon', 'حفظ الكوبون') : t('Add coupon', 'إضافة كوبون')) + '</button>' + (one ? '<button class="admin-action" type="button" data-coupon-cancel>' + t('Cancel', 'إلغاء') + '</button>' : '') + '</div></div><p class="set-example" data-coupon-cost aria-live="polite" hidden></p>' +
            (coupons.length ? '<ul class="set-coupons">' + coupons.map(function (c) {
                var name = esc(c.code);
                return '<li' + (c.ended || !c.isActive ? ' class="is-off"' : '') + '><strong dir="ltr">' + name + '</strong><span><bdi>' + c.percent + '%</bdi>' + (c.maxDiscount == null ? '' : t(' up to ', ' حتى ') + '<bdi>' + money(c.maxDiscount) + '</bdi>') + '</span><span>' + (c.ended ? t('Ended on ', 'انتهى في ') + day(c.lastDay) : c.lastDay ? t('Until ', 'حتى ') + day(c.lastDay) : t('No end date', 'بلا تاريخ انتهاء')) + '</span>' +
                    '<span>' + (c.orders ? t('Used in ' + c.orders + (c.orders === 1 ? ' order' : ' orders') + ', ' + money(c.given) + ' off', 'الطلبات: ' + c.orders + '، مجموع الخصم ' + money(c.given)) : t('Not used yet', 'لم يُستخدم بعد')) + '</span>' +
                    '<span class="set-coupon-actions"><input class="admin-switch" type="checkbox" data-coupon-on="' + c.id + '" aria-label="' + t('Turn on ', 'تفعيل ') + name + '"' + (c.isActive ? ' checked' : '') + '><button class="admin-action" type="button" data-coupon-edit="' + c.id + '" aria-label="' + t('Edit ', 'تعديل ') + name + '">' + t('Edit', 'تعديل') + '</button><button class="admin-action" type="button" data-coupon-delete="' + c.id + '" aria-label="' + t('Delete ', 'حذف ') + name + '">' + t('Delete', 'حذف') + '</button></span></li>';
            }).join('') + '</ul>' : '<p class="maker-note">' + t('No coupons yet. Add the first one above.', 'لا توجد كوبونات بعد. أضف أول كوبون من الأعلى.') + '</p>');
        couponCost();
    }
    // Nostalgia only earns its commission, so a bigger discount is money out of its own pocket.
    function couponCost() {
        var box = host.querySelector('[data-coupon-cost]'), percent = Number(host.querySelector('#coupon-percent').value), most = Number(host.querySelector('#coupon-most').value), commission = saved ? Number(saved.commissionPercent) : null;
        box.hidden = !(percent > 0 && percent <= 100) || commission == null;
        if (box.hidden) return;
        var costs = percent > commission;
        box.classList.toggle('is-warning', costs);
        if (!costs) box.textContent = t('This discount is covered by your ' + commission + '% commission, so Nostalgia does not lose on any order.', 'هذا الخصم ضمن عمولتك (' + commission + '%)، فلا تخسر نوستالجيا في أي طلب.');
        else if (most > 0) box.textContent = t('This is more than your ' + commission + '% commission. Nostalgia pays up to ' + money(most * (1 - commission / percent)) + ' of its own on an order.', 'هذا الخصم أعلى من عمولتك (' + commission + '%). تدفع نوستالجيا من جيبها حتى ' + money(most * (1 - commission / percent)) + ' في الطلب الواحد.');
        else box.textContent = t('This is more than your ' + commission + '% commission, and it has no limit. On an item of 1,000 JD, Nostalgia loses ' + money(10 * (percent - commission)) + '. Write a highest discount to limit it.', 'هذا الخصم أعلى من عمولتك (' + commission + '%) وليس له حد. في قطعة سعرها 1000 دينار تخسر نوستالجيا ' + money(10 * (percent - commission)) + '. اكتب أعلى خصم لتحدّه.');
    }
    async function change(method, id, body, message) {
        try { await window.NostalgiaAPI.request('/admin/coupons' + (id ? '/' + id : ''), body ? { method: method, body: body } : { method: method }); toast(message); editing = null; }
        catch (error) { toast(error.message || 'Could not save the coupon.'); if (method !== 'PUT' || !body.fromSwitch) return; }
        await loadCoupons();
    }
    async function loadCoupons() {
        try { coupons = await window.NostalgiaAPI.admin.resource('coupons'); } catch (error) { toast(error.message || 'Could not load the coupons.'); }
        drawCoupons();
    }
    function find(id) { return coupons.find(function (c) { return c.id === Number(id); }); }

    window.NostalgiaAdminSettings = async function (panel, showToast) {
        host = panel; toast = showToast; draw();
        host.addEventListener('submit', function (event) {
            if (!event.target.matches('[data-coupon-form]')) return;
            event.preventDefault();
            var fields = event.target.elements, one = find(editing), body = { code: fields.code.value, percent: Number(fields.percent.value), maxDiscount: fields.maxDiscount.value === '' ? null : Number(fields.maxDiscount.value), lastDay: fields.lastDay.value || null, isActive: one ? one.isActive : true };
            change(one ? 'PUT' : 'POST', one && one.id, body, one ? 'Coupon saved.' : 'Coupon added.');
        });
        host.addEventListener('input', function (event) { if (event.target.matches('#coupon-percent, #coupon-most')) couponCost(); });
        host.addEventListener('change', function (event) {
            var one = event.target.dataset.couponOn && find(event.target.dataset.couponOn);
            if (one) change('PUT', one.id, { percent: one.percent, maxDiscount: one.maxDiscount, lastDay: one.lastDay, isActive: event.target.checked, fromSwitch: true }, event.target.checked ? 'Coupon turned on.' : 'Coupon turned off.');
        });
        host.addEventListener('click', async function (event) {
            var button = event.target.closest('button'); if (!button) return;
            if (button.dataset.couponEdit) { editing = Number(button.dataset.couponEdit); drawCoupons(); host.querySelector('#coupon-percent').focus(); }
            else if (button.hasAttribute('data-coupon-cancel')) { editing = null; drawCoupons(); }
            else if (button.dataset.couponDelete) {
                var one = find(button.dataset.couponDelete);
                if (await window.NostalgiaDialogs.confirm(t('Customers can no longer use ' + one.code + '. Orders that used it stay as they are.', 'لن يستطيع الزبائن استخدام ' + one.code + ' بعد الآن. الطلبات التي استخدمته تبقى كما هي.'), { title: t('Delete this coupon?', 'حذف هذا الكوبون؟'), confirmText: t('Delete', 'حذف'), cancelText: t('Keep it', 'إبقاؤه'), tone: 'warning' })) change('DELETE', one.id, null, 'Coupon deleted.');
            }
        });
        window.addEventListener('nostalgia-language-changed', function () { var now = saved && values(); draw(); fill(now); });
        await Promise.all([loadCoupons(), window.NostalgiaAPI.admin.resource('settings').then(function (found) { saved = found; fill(saved); couponCost(); }, function (error) { toast(error.message || 'Could not load admin settings.'); })]);
    };
})();
