/* The buyer's invoice and the seller's sale contract, drawn as real paper. The server prints this same paper into the PDF. */
(function () {
    'use strict';
    var order = new URLSearchParams(location.search).get('order'), data = null, shown = false, paper = document.getElementById('paper-data');
    function $(id) { return document.getElementById(id); }
    function esc(value) { return String(value == null ? '' : value).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
    function arabic() { return document.documentElement.lang === 'ar'; }
    function T(en, ar) { return arabic() ? ar : en; }
    function ltr(text) { return '<bdi dir="ltr">' + esc(text) + '</bdi>'; }
    function name(text) { return '<bdi>' + esc(text) + '</bdi>'; }
    function plain(value) { return Number(value || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
    function money(value) { return '<span class="money">' + ltr(plain(value)) + ' ' + T('JD', 'دينار') + '</span>'; }
    function day(value) { return new Intl.DateTimeFormat(arabic() ? 'ar-JO-u-nu-latn' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Amman' }).format(window.NostalgiaTime ? window.NostalgiaTime.parse(value) : new Date(/(Z|[+-]\d\d:\d\d)$/.test(value) ? value : value + 'Z')); }
    function joined(parts) { return parts.filter(Boolean).join(' · '); }
    function facts() { return esc(joined([T(data.category.en, data.category.ar), T(data.condition.en, data.condition.ar)])); }
    function photo() { return data.image ? '<img src="' + esc(data.image) + '" alt="' + esc(data.itemTitle) + '">' : ''; }
    function logo() { return '<div class="doc-logo" role="img" aria-label="Nostalgia"></div>'; }

    /* The order number as a real Code 39 barcode: any scanner reads it. */
    function barcode(text) {
        var codes = { 0: '000110100', 1: '100100001', 2: '001100001', 3: '101100000', 4: '000110001', 5: '100110000', 6: '001110000', 7: '000100101', 8: '100100100', 9: '001100100', A: '100001001', B: '001001001', C: '101001000', D: '000011001', E: '100011000', F: '001011000', G: '000001101', H: '100001100', I: '001001100', J: '000011100', K: '100000011', L: '001000011', M: '101000010', N: '000010011', O: '100010010', P: '001010010', Q: '000000111', R: '100000110', S: '001000110', T: '000010110', U: '110000001', V: '011000001', W: '111000000', X: '010010001', Y: '110010000', Z: '011010000', '-': '010000101', '*': '010010100' };
        var x = 0, bars = '';
        ('*' + text.toUpperCase() + '*').split('').forEach(function (letter) {
            (codes[letter] || '').split('').forEach(function (wide, i) { var w = wide === '1' ? 2.5 : 1; if (i % 2 === 0) bars += 'M' + x + ' 0h' + w + 'v40h-' + w + 'z'; x += w; });
            x += 1;
        });
        return '<svg class="barcode" viewBox="0 0 ' + x + ' 40" preserveAspectRatio="none" aria-hidden="true"><path d="' + bars + '"/></svg>';
    }

    function payment() {
        return { 'Cash on Delivery': T('Cash, paid to the courier on delivery.', 'نقدًا للمندوب عند الاستلام.'), PayPal: T('Paid with PayPal.', 'دُفعت عن طريق باي بال PayPal.'),
            'JoPACC CliQ': T('Paid with CliQ through JoPACC.', 'دُفعت عن طريق كليك عبر JoPACC.'),
            'JoPACC Demo': T('Paid with CliQ through JoPACC.', 'دُفعت عن طريق كليك عبر JoPACC.') }[data.paymentMethod] || data.paymentMethod || '—';
    }

    function invoice() {
        var rows = '<tr><td>1</td><td><strong>' + name(data.itemTitle) + '</strong><small>' + facts() + '</small><small>' + (data.fromAuction ? T('Won at auction', 'فزت بها في مزاد') : T('Fixed price', 'سعر ثابت')) + '</small></td><td>' + ltr(plain(data.itemPrice)) + '</td></tr>';
        if (data.discount > 0) rows += '<tr><td></td><td>' + T('Discount', 'الخصم') + (data.couponCode ? ' (' + ltr(data.couponCode) + ')' : '') + '</td><td>' + ltr('− ' + plain(data.discount)) + '</td></tr>';
        rows += '<tr><td></td><td>' + T('Delivery', 'التوصيل') + (data.courierName ? '<small>' + T('Delivered by', 'وصّلها') + ' ' + name(data.courierName) + '</small>' : '') + '</td><td>' + (Number(data.deliveryFee) ? ltr(plain(data.deliveryFee)) : T('Free', 'مجاني')) + '</td></tr>';
        for (var blank = (data.discount > 0 ? 1 : 2) + (paper ? 2 : 0); blank; blank--) rows += '<tr class="is-blank" aria-hidden="true"><td></td><td></td><td></td></tr>';
        return '<div class="bill"><i class="bill-copy" aria-hidden="true"></i><article class="bill-sheet">' +
            '<header class="bill-head"><div>' + logo() + '<p>' + T('Antiques, vintage finds and the stories they carry', 'تحف وقطع قديمة، والحكايات التي تحملها') + '</p></div>' +
            '<div class="bill-title"><h1>' + T('Invoice', 'فاتورة') + '</h1><dl><dt>' + T('No.', 'رقم') + '</dt><dd class="bill-number">' + ltr(data.orderNumber) + '</dd><dt>' + T('Date', 'التاريخ') + '</dt><dd>' + day(data.completedAt) + '</dd></dl></div></header>' +
            '<section class="bill-people"><div class="bill-to"><h2>' + T('Billed to', 'فاتورة إلى') + '</h2><p class="hand">' + name(data.buyerName) + '</p><p>' + name(data.buyerAddress || '') + '</p>' + (data.buyerPhone ? '<p>' + ltr(data.buyerPhone) + '</p>' : '') + '</div>' +
            '<div><h2>' + T('Sold by', 'البائع') + '</h2><p class="hand">' + name(data.sellerName) + '</p><p>' + T('Through Nostalgia', 'عبر نوستالجيا') + '</p></div>' +
            (data.image ? '<figure class="bill-photo">' + photo() + '<svg class="clip" viewBox="0 0 30 78" aria-hidden="true"><defs><linearGradient id="brass"><stop stop-color="#8d6427"/><stop offset=".45" stop-color="#f6dfa4"/><stop offset="1" stop-color="#94692a"/></linearGradient></defs><path d="M22 20v40a8 8 0 0 1-16 0V14a6 6 0 0 1 12 0v40a3 3 0 0 1-6 0V22" fill="none" stroke="rgb(60 30 10 / 35%)" stroke-width="3" transform="translate(1.4 1.8)"/><path d="M22 20v40a8 8 0 0 1-16 0V14a6 6 0 0 1 12 0v40a3 3 0 0 1-6 0V22" fill="none" stroke="url(#brass)" stroke-width="2.7" stroke-linecap="round"/></svg></figure>' : '') + '</section>' +
            '<table class="ledger"><thead><tr><th>' + T('Qty', 'العدد') + '</th><th>' + T('Description', 'البيان') + '</th><th>' + T('Amount (JD)', 'المبلغ (دينار)') + '</th></tr></thead><tbody>' + rows + '</tbody></table>' +
            '<section class="bill-sum"><div class="bill-pay"><h2>' + T('Payment', 'الدفع') + '</h2><p>' + esc(payment()) + '</p></div><div class="bill-total"><span>' + T('Total', 'المجموع') + '</span>' + money(data.total) + '</div>' +
            (data.paid ? '<div class="stamp"><svg width="0" height="0" aria-hidden="true"><filter id="ink" x="-10%" y="-10%" width="120%" height="120%"><feTurbulence type="fractalNoise" baseFrequency=".035" numOctaves="2" seed="4" result="big"/><feTurbulence type="fractalNoise" baseFrequency=".7" numOctaves="2" seed="9" result="grain"/><feDisplacementMap in="SourceGraphic" in2="big" scale="3" result="bent"/><feColorMatrix in="grain" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -7 4.9" result="holes"/><feComposite in="bent" in2="holes" operator="in"/></filter></svg><div class="stamp-ink"><b>' + T('Paid', 'مدفوعة') + '</b><span>' + (data.paidAt ? day(data.paidAt) : 'Nostalgia') + '</span></div></div>' : '') + '</section>' +
            '<footer class="bill-foot"><div><p class="bill-thanks">' + T('Thank you for giving it a new story.', 'شكرًا لأنك منحت القطعة حكاية جديدة.') + '</p><p>' + T('Questions? Write to us from Contact Us and include the order number.', 'لديك سؤال؟ راسلنا من صفحة تواصل معنا واذكر رقم الطلب.') + '</p></div><div class="bill-code">' + barcode(data.orderNumber) + '<small>' + ltr(data.orderNumber.toUpperCase()) + '</small></div></footer>' +
            '</article></div>';
    }

    function contract() {
        var rate = data.itemPrice > 0 ? Math.round(data.commission / data.itemPrice * 1000) / 10 : 0;
        var collected = data.pickedUpAt && day(data.pickedUpAt), delivered = data.deliveredAt && day(data.deliveredAt), confirmed = day(data.completedAt);
        var payout = data.payoutStatus === 'Paid'
            ? T('Nostalgia has paid the seller this amount', 'دفعت نوستالجيا هذا المبلغ للبائع') + (data.payoutReference && data.payoutSentAt ? T(' on ', ' في ') + day(data.payoutSentAt) + T(', transfer reference ', '، رقم الحوالة ') + ltr(data.payoutReference) : '') + '.'
            : data.payoutStatus === 'Due' ? T('The buyer confirmed receipt, so Nostalgia now owes the seller this amount.', 'أكد المشتري الاستلام، فأصبح هذا المبلغ مستحقًا للبائع من نوستالجيا.')
                : T('This amount has not been marked as due yet.', 'لم يُسجّل هذا المبلغ كمستحق بعد.');
        var clauses = [
            [T('The price', 'السعر'), T('The piece was sold ' + (data.fromAuction ? 'at auction' : 'at a fixed price') + ' for ', 'بيعت القطعة ' + (data.fromAuction ? 'في مزاد' : 'بسعر ثابت') + ' بمبلغ ') + '<b>' + money(data.itemPrice) + '</b>.'],
            [T('The commission', 'العمولة'), T('Nostalgia keeps ', 'تحتفظ نوستالجيا بمبلغ ') + '<b>' + money(data.commission) + '</b> (' + ltr(rate + '%') + ')' + T(' as its commission. The delivery fee is paid by the buyer and is not part of this sale.', ' كعمولة. رسوم التوصيل يدفعها المشتري وليست جزءًا من هذا البيع.')],
            [T('The handover', 'التسليم'), (collected ? T('A Nostalgia courier collected the piece on ' + collected, 'استلم مندوب نوستالجيا القطعة في ' + collected) + (delivered ? T(' and delivered it on ' + delivered, ' وأوصلها في ' + delivered) : '') + '. ' : '') + T('The buyer confirmed receipt on ' + confirmed + '.', 'أكد المشتري الاستلام في ' + confirmed + '.')],
            [T('The payout', 'مستحقات البائع'), payout]
        ], numbers = arabic() ? ['أولًا', 'ثانيًا', 'ثالثًا', 'رابعًا'] : ['I', 'II', 'III', 'IV'];
        return '<article class="deed"><div class="deed-frame">' + logo() + '<h1>' + T('Sale Contract', 'عقد بيع') + '</h1><p class="deed-number">' + T('No.', 'رقم') + ' ' + ltr(data.orderNumber) + '</p>' +
            '<svg class="flourish" viewBox="0 0 260 18" aria-hidden="true"><path d="M4 9h84c14 0 16-7 26-7 8 0 9 9 2 9-5 0-5-5-1-6M256 9h-84c-14 0-16-7-26-7-8 0-9 9-2 9 5 0 5-5 1-6"/><path d="m130 3 5 6-5 6-5-6z" class="gem"/></svg>' +
            '<p class="deed-open">' + T('On ', 'في ') + '<b>' + day(data.orderedAt) + '</b>' + T(', ', '، باع ') + '<b class="hand">' + name(data.sellerName) + '</b>' + T(' sold the piece described here to a Nostalgia buyer.', ' القطعة الموصوفة هنا إلى مشترٍ من نوستالجيا.') + '</p>' +
            '<div class="deed-piece">' + (data.image ? '<figure>' + photo() + '</figure>' : '') + '<div><h2>' + name(data.itemTitle) + '</h2><p>' + facts() + '</p></div></div>' +
            '<ol class="deed-clauses">' + clauses.map(function (clause, i) { return '<li><span aria-hidden="true">' + numbers[i] + '</span><div><h3>' + clause[0] + '</h3><p>' + clause[1] + '</p></div></li>'; }).join('') + '</ol>' +
            '<div class="deed-net"><span>' + T('The seller receives', 'صافي المبلغ للبائع') + '</span>' + money(data.netAmount) + '</div>' +
            '<footer class="deed-foot"><div class="deed-party"><b class="hand">' + name(data.sellerName) + '</b><small>' + T('Seller', 'البائع') + (data.pickupPlace ? ' · ' + name(data.pickupPlace) : '') + '</small></div>' +
            '<div class="deed-seal" role="img" aria-label="' + T('Nostalgia seal', 'ختم نوستالجيا') + '"><i></i><i></i><img src="seal.webp" alt=""></div>' +
            '<div class="deed-party"><b class="hand">' + T('Nostalgia buyer', 'مشترٍ من نوستالجيا') + '</b><small>' + T('Buyer · details stay private', 'المشتري · بياناته تبقى خاصة') + '</small></div></footer>' +
            '<p class="deed-small">' + T('Recorded electronically by Nostalgia when the order was completed on ', 'سجّلته نوستالجيا إلكترونيًا عند اكتمال الطلب في ') + confirmed + '.</p></div></article>';
    }

    // Sellers upload very large photos. The paper needs a small one, and printing stays quick.
    function lighten(image) {
        var side = 480, scale = side / Math.min(image.naturalWidth, image.naturalHeight), sheet = document.createElement('canvas');
        if (!(scale < 1)) return;
        sheet.width = Math.round(image.naturalWidth * scale); sheet.height = Math.round(image.naturalHeight * scale);
        try { sheet.getContext('2d').drawImage(image, 0, 0, sheet.width, sheet.height); data.image = sheet.toDataURL('image/jpeg', .88); image.src = data.image; } catch (_) { /* A photo from another site stays as it is. */ }
    }

    /* The paper first comes up in front of the reader and is stamped there. Then it settles into the page. */
    var finishStamp = null;
    async function stampPaper() {
        var root = $('doc'), sheet = root.firstChild, target = root.querySelector('.stamp, .deed-seal img');
        if (!target || !sheet.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        var wax = data.forSeller, veil = document.createElement('div'), tool = new Image(), blank = null, running = [], over = false;
        veil.className = 'stamping-veil'; tool.className = 'stamping-tool'; tool.alt = ''; tool.src = (wax ? 'brass' : 'rubber') + '.webp';
        if (wax) { blank = new Image(); blank.className = 'stamping-wax'; blank.alt = ''; blank.src = 'wax.webp'; target.parentNode.appendChild(blank); }
        root.classList.add('is-stamping'); target.classList.add('is-waiting');
        root.parentNode.append(veil, tool);
        function move(node, frames, options) { var a = node.animate(frames, Object.assign({ fill: 'both' }, options)); running.push(a); return a.finished; }
        function wait(time) { return new Promise(function (done) { setTimeout(done, time); }); }
        function hold(event) { event.preventDefault(); }
        function key(event) { if (event.key === 'Escape' && finishStamp) finishStamp(); }
        finishStamp = function () {
            if (over) return;
            over = true; finishStamp = null; root.classList.remove('is-stamping'); target.classList.remove('is-waiting'); sheet.style.animation = 'none';
            [veil, tool, blank].forEach(function (node) { if (node) node.remove(); });
            document.removeEventListener('keydown', key); window.removeEventListener('wheel', hold); window.removeEventListener('touchmove', hold); root.removeEventListener('click', skip);
            running.forEach(function (a) { a.cancel(); });
        };
        function skip() { if (finishStamp) finishStamp(); }
        document.addEventListener('keydown', key); veil.addEventListener('click', skip); root.addEventListener('click', skip);
        window.addEventListener('wheel', hold, { passive: false }); window.addEventListener('touchmove', hold, { passive: false });
        try {
            var pictures = [tool].concat([].slice.call(root.querySelectorAll('img')));
            await Promise.race([wait(1500), Promise.all(pictures.map(function (image) { return image.decode().catch(function () {}); }))]);
            if (over) return;
            window.scrollTo({ top: 0, behavior: 'instant' });
            var paper = sheet.getBoundingClientRect(), place = target.getBoundingClientRect(), view = document.documentElement.clientWidth, tall = innerHeight;
            var x = view / 2 - paper.left - paper.width / 2, middle = paper.top + paper.height / 2, below = place.top + place.height / 2 - middle;
            var fit = Math.min(.95, tall * .95 / paper.height, view * .95 / paper.width), near = Math.max(1.06, Math.min(1.3, view * .96 / paper.width));
            function at(y, scale, turn) { return 'translate(' + x + 'px, ' + y + 'px) scale(' + scale + ') rotate(' + (turn || 0) + 'deg)'; }
            var whole = at(tall / 2 - middle, fit), spot = tall * .64, close = at(spot - middle - below * near, near);
            var left = view / 2 + (place.left + place.width / 2 - paper.left - paper.width / 2) * near;
            tool.style.left = left + 'px'; tool.style.top = spot + 'px'; tool.style.width = (wax ? 112 : target.offsetWidth * 1.06) * near + 'px';
            var tilt = wax ? 0 : -9, up = 'translate(-50%, -135%) rotate(8deg)', down = 'translate(-50%, ' + (wax ? -80 : -79) + '%) rotate(' + tilt + 'deg)';
            root.classList.add('is-ready');
            move(veil, [{ opacity: 0 }, { opacity: 1 }], { duration: 320 });
            await move(sheet, [{ opacity: 0, transform: at(tall * .75 - middle, fit * .72, -4) }, { opacity: 1, transform: whole }], { duration: 620, easing: 'cubic-bezier(.2, .9, .3, 1.08)' });
            await wait(330);
            if (over) return;
            var zoom = move(sheet, [{ transform: whole }, { transform: close }], { duration: 620, easing: 'cubic-bezier(.5, 0, .2, 1)' });
            if (blank) move(blank, [{ opacity: 0, transform: 'scale(.25)' }, { opacity: 1, transform: 'none' }], { duration: 420, delay: 260, easing: 'cubic-bezier(.2, .8, .3, 1)' });
            move(tool, [{ opacity: 0, transform: 'translate(-50%, -175%) rotate(16deg)' }, { opacity: 1, transform: up }], { duration: 420, delay: 330, easing: 'cubic-bezier(.2, .8, .3, 1)' });
            await zoom; await wait(260);
            await move(tool, [{ opacity: 1, transform: up }, { opacity: 1, transform: down }], { duration: 210, easing: 'cubic-bezier(.6, 0, .9, .5)' });
            if (over) return;
            target.classList.remove('is-waiting'); if (blank) blank.style.display = 'none';
            move(sheet, [{ transform: close }, { transform: at(spot - middle - below * near + 5, near * .994, .15) }, { transform: close }], { duration: 230 });
            await wait(270);
            await move(tool, [{ opacity: 1, transform: down }, { opacity: 1, transform: 'translate(-50%, -125%) rotate(5deg)', offset: .6 }, { opacity: 0, transform: 'translate(-50%, -170%) rotate(13deg)' }], { duration: 440, easing: 'ease-in' });
            await wait(650);
            if (over) return;
            move(veil, [{ opacity: 1 }, { opacity: 0 }], { duration: 620, delay: 180 });
            await move(sheet, [{ transform: close }, { transform: 'none' }], { duration: 850, easing: 'cubic-bezier(.5, 0, .15, 1)' });
            skip();
        } catch (_) { skip(); }
    }

    function render() {
        if (!data) return;
        if (finishStamp) finishStamp();
        $('doc').innerHTML = data.forSeller ? contract() : invoice();
        $('doc').classList.toggle('is-still', shown || !!paper);
        var picture = $('doc').querySelector('figure img');
        if (picture && (paper || data.image.indexOf('data:') !== 0)) picture.addEventListener('load', function () { lighten(picture); }, { once: true });
        if (paper) return;
        if (!shown) stampPaper();
        shown = true;
        $('doc-pdf').href = '/api/orders/' + encodeURIComponent(order) + '/invoice?lang=' + (arabic() ? 'ar' : 'en');
        document.title = (data.forSeller ? T('Sale Contract', 'عقد بيع') : T('Invoice', 'فاتورة')) + ' ' + data.orderNumber + ' | Nostalgia';
    }

    if (paper) { data = JSON.parse(paper.textContent); render(); return; }
    window.addEventListener('beforeprint', function () { if (finishStamp) finishStamp(); });
    $('doc-print').addEventListener('click', function () { window.print(); });
    window.addEventListener('nostalgia-language-changed', render);
    window.NostalgiaAPI.request('/orders/' + encodeURIComponent(order || 0) + '/invoice/details').then(function (found) {
        data = found; $('doc-message').hidden = true; $('doc-bar').hidden = false; render();
    }).catch(function (error) { $('doc-message').textContent = error && error.message || 'This invoice could not be opened.'; });
})();
