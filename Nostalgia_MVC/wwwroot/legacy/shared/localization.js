(function () {
    'use strict';
    if (window.NostalgiaLanguage) return;
    var language = 'en', dictionary = new Map(), lowercaseDictionary = new Map(), originals = new WeakMap(), attributes = new WeakMap(), headings = new WeakMap();
    var originalTitle = document.title, renderedTitle = document.title;
    var headingTranslations = {
        'Words from our members': ['كلمات من', 'أعضائنا'],
        'Handpicked treasures': ['كنوز', 'مختارة بعناية'],
        'A More Trusted Way to Shop Pre-Loved': ['طريقة أكثر موثوقية لتسوق', 'القطع المحبوبة سابقًا'],
        'Timeless Treasures': ['كنوز', 'خالدة'],
        'Explore every treasure': ['استكشف كل', 'كنز'],
        'Bid on unique pieces': ['زايد على قطع', 'فريدة'],
        'Complete your profile': ['أكمل', 'ملفك الشخصي'],
        'A little closer to yours.': ['اقتربت', 'قطعتك منك.'],
        'The journey': ['الرحلة', 'خطوة بخطوة'],
        'Your order': ['طلبك', 'بالتفصيل'],
        'Favorite items': ['القطع', 'المفضلة'],
        'Payment Details': ['تفاصيل', 'الدفع'],
        'Sell Your Item': ['بع', 'قطعتك'],
        'Item Details': ['تفاصيل', 'القطعة'],
        'Sign in to continue': ['سجّل الدخول', 'للمتابعة'],
        'Quick Actions': ['إجراءات', 'سريعة'],
        'Thank you!': ['شكرًا', 'لك!'],
        'You are all caught up.': ['أنت على اطلاع', 'بكل جديد.'],
        'What makes Nostalgia different?': ['ما الذي يجعل نوستالجيا', 'مختلفة؟'],
        'Values that shape Nostalgia': ['قيم تشكّل', 'نوستالجيا'],
        'Everything you need to know before you begin.': ['كل ما تحتاج معرفته', 'قبل أن تبدأ.'],
        'Explore Every Category': ['استكشف كل', 'التصنيفات'],
        'Good things still have value.': ['الأشياء الجميلة تحتفظ', 'بقيمتها.'],
        'Our Story': ['حكاية', 'نوستالجيا'],
        'Our Vision': ['رؤيتنا', 'للمستقبل'],
        'Our Mission': ['رسالتنا', 'في نوستالجيا'],
        'Contact Us': ['تواصل', 'معنا'],
        "Let's start a real conversation": ['لنبدأ', 'حوارًا حقيقيًا'],
        'My orders': ['الطلبات', 'الخاصة بي'],
        'My listings': ['الإعلانات', 'الخاصة بي'],
        'Your settings': ['إعدادات', 'حسابك']
    };
    function renderHeadings() {
        document.querySelectorAll('h1 .heading-accent, h2 .heading-accent, h3 .heading-accent, h1 > em, h2 > em').forEach(function (accent) {
            var parent = accent.parentElement;
            var before = Array.from(parent.childNodes).find(function (node) { return node.nodeType === 3 && node.nodeValue.trim(); });
            if (!before) return;
            var saved = headings.get(parent);
            if (!saved) {
                var pair = headingTranslations[key(before.nodeValue + ' ' + accent.textContent)];
                if (!pair) return;
                saved = { before: before.nodeValue, accent: accent.textContent, pair: pair };
                headings.set(parent, saved);
                parent.setAttribute('data-no-translate', '');
            }
            var first = language === 'ar' ? saved.pair[0] + ' ' : saved.before;
            var second = language === 'ar' ? saved.pair[1] : saved.accent;
            if (before.nodeValue !== first) before.nodeValue = first;
            if (accent.textContent !== second) accent.textContent = second;
        });
    }
    try { language = localStorage.getItem('nostalgia-language') === 'ar' ? 'ar' : 'en'; } catch (_) {}
    function direction() {
        document.documentElement.lang = language;
        document.documentElement.dir = language === 'ar' ? 'rtl' : 'ltr';
    }
    direction();
    function loadDictionary(path) { return fetch(path).then(function (r) {
        if (!r.ok) throw new Error('Translations unavailable');
        return r.text();
    }).then(function (text) {
        text.split(/\r?\n/).forEach(function (line) {
            var split = line.indexOf('|');
            if (split > 0) {
                var source = line.slice(0, split), target = line.slice(split + 1);
                dictionary.set(source, target);
                lowercaseDictionary.set(source.toLowerCase(), target);
            }
        });
    }); }
    var ready = loadDictionary('/legacy/shared/translations-ar.txt')
        .then(function () { return loadDictionary('/legacy/shared/translations-ar-overrides.txt'); })
        .then(function () { refresh(); })
        .catch(function (error) { console.warn('Language resources could not be loaded.', error); refresh(); });
    function key(value) { return value.trim().replace(/\s+/g, ' '); }
    var messagePatterns = [
        [/^Hi (.+)! Welcome to Nostalgia! I'm your personal assistant. How can I help you today\?$/, 'مرحبًا {1}! أهلًا بك في نوستالجيا! أنا مساعدك الشخصي. كيف يمكنني مساعدتك اليوم؟'],
        [/^Hi (.+)! I can help with buying, selling, listings, and how Nostalgia works. What would you like to know\?$/, 'مرحبًا {1}! أستطيع مساعدتك في الشراء والبيع والإعلانات وكيفية عمل نوستالجيا. ماذا تود أن تعرف؟'],
        [/^Your order #(\S+) has been placed\.$/, 'تم تقديم طلبك رقم #{1}.'],
        [/^Order #(\S+) was cancelled before pickup\.$/, 'أُلغي الطلب رقم #{1} قبل الاستلام.'],
        [/^Order #(\S+) was cancelled before you started preparing it\.$/, 'أُلغي الطلب رقم #{1} قبل البدء بتجهيزه.'],
        [/^Your order #(\S+) was cancelled successfully\.$/, 'تم إلغاء طلبك رقم #{1} بنجاح.'],
        [/^The seller started preparing order #(\S+)\.$/, 'بدأ البائع بتجهيز طلبك رقم #{1}.'],
        [/^Thank you for confirming receipt of order #(\S+)\.$/, 'شكرًا لتأكيد استلام طلبك رقم #{1}.'],
        [/^The buyer confirmed receipt for order #(\S+)\.$/, 'أكد المشتري استلام الطلب رقم #{1}.'],
        [/^A Courier has been assigned to order #(\S+)\.$/, 'تم تعيين مندوب للطلب رقم #{1}.'],
        [/^A Courier accepted pickup for order #(\S+)\. Use the pickup verification code in My Orders\.$/, 'قبل المندوب استلام الطلب رقم #{1}. استخدم رمز التحقق الموجود في طلباتي.'],
        [/^A Courier accepted pickup for order #(\S+)\. Your pickup code is available in My Orders\.$/, 'قبل المندوب استلام الطلب رقم #{1}. رمز الاستلام متاح في طلباتي.'],
        [/^You are assigned to order #(\S+)\. View the delivery details and seller pickup code before heading out\.$/, 'تم تعيينك للطلب رقم #{1}. راجع تفاصيل التوصيل ورمز استلام البائع قبل الانطلاق.'],
        [/^Order #(\S+) is on its way to Nostalgia's delivery network\.$/, 'الطلب رقم #{1} في طريقه إلى شبكة توصيل نوستالجيا.'],
        [/^The Courier collected order #(\S+)\.$/, 'استلم المندوب الطلب رقم #{1}.'],
        [/^Order #(\S+) is out for delivery\.$/, 'طلبك رقم #{1} في الطريق إليك.'],
        [/^Order #(\S+) is on its way to the buyer\.$/, 'الطلب رقم #{1} في طريقه إلى المشتري.'],
        [/^Order #(\S+) was delivered\. Confirm receipt in My Orders to complete the order\.$/, 'تم توصيل الطلب رقم #{1}. أكد الاستلام في طلباتي لإكمال الطلب.'],
        [/^The Courier delivered order #(\S+)\. It is waiting for the buyer to confirm receipt\.$/, 'وصل الطلب رقم #{1} وينتظر تأكيد المشتري للاستلام.'],
        [/^Order #(\S+) is ready for pickup\. Accept or decline within 10 minutes\.$/, 'الطلب رقم #{1} جاهز للاستلام. اقبل أو ارفض خلال 10 دقائق.'],
        [/^Order #(\S+) was reassigned by Nostalgia Admin\.$/, 'أعادت إدارة نوستالجيا تعيين الطلب رقم #{1}.'],
        [/^You were assigned order #(\S+)\. Review the pickup and drop-off details\.$/, 'تم تعيينك للطلب رقم #{1}. راجع تفاصيل الاستلام والتسليم.'],
        [/^Order #(\S+) has no Courier with an open delivery slot\. Assign one from delivery management\.$/, 'لا يوجد مندوب متاح للطلب رقم #{1}. عيّن مندوبًا من إدارة التوصيل.'],
        [/^Order #(\S+) is complete\. Seller payout status: Due\.$/, 'اكتمل الطلب رقم #{1}. مستحقات البائع واجبة الدفع.'],
        [/^Your listing ‘(.+)’ has been ordered\. Please prepare it for pickup\.$/, 'تم طلب إعلانك «{1}». يرجى تجهيز القطعة للاستلام.'],
        [/^Your listing ‘(.+)’ was approved and published\.$/, 'تمت الموافقة على إعلانك «{1}» ونشره.'],
        [/^Your listing ‘(.+)’ needs changes\.$/, 'يحتاج إعلانك «{1}» إلى تعديلات.'],
        [/^A new listing, ‘(.+)’, was submitted and is waiting for your review\.$/, 'أُرسل إعلان جديد «{1}» وهو بانتظار مراجعتك.'],
        [/^The seller updated ‘(.+)’ and it is waiting for your review\.$/, 'حدّث البائع «{1}» وهو بانتظار مراجعتك.'],
        [/^(\d+) minutes ago$/, 'قبل {1} دقيقة'],
        [/^(\d+) hours ago$/, 'قبل {1} ساعة'],
        [/^(\d+) days ago$/, 'قبل {1} يوم'],
        [/^(\d+) hour ago$/, 'قبل ساعة'],
        [/^(\d+) day ago$/, 'قبل يوم']
    ];
    function translate(value) {
        if (language !== 'ar') return value;
        var normalized = key(value);
        var direct = dictionary.get(normalized) || (/^[A-Z\s]+$/.test(normalized) && lowercaseDictionary.get(normalized.toLowerCase()));
        if (direct) return direct;
        for (var i = 0; i < messagePatterns.length; i++) {
            var match = normalized.match(messagePatterns[i][0]);
            if (match) return messagePatterns[i][1].replace(/\{(\d+)\}/g, function (_, n) { return match[Number(n)] || ''; });
        }
        return value;
    }
    function applyText(node) {
        var current = node.nodeValue;
        var original = originals.get(node);
        if (original && current !== original.rendered) { originals.delete(node); original = null; }
        if (!original) original = { source: current, rendered: current };
        var result = translate(original.source);
        if (result !== original.source) result = original.source.replace(original.source.trim(), result);
        if (current !== result) node.nodeValue = result;
        original.rendered = result;
        originals.set(node, original);
    }
    function walk(root) {
        var excluded = 'script,style,pre,code,[data-no-translate],.admin-feedback-card p,.listing-description,.review-text,.chat-message,.piece-title,.fb-card blockquote,#nav-user-name';
        if (!root || (root.nodeType === 1 && root.closest(excluded))) return;
        if (root.nodeType === 3) {
            if (!root.parentElement || !root.parentElement.closest(excluded)) applyText(root);
            return;
        }
        if (root.nodeType !== 1 && root.nodeType !== 9) return;
        if (root.nodeType === 1) {
            var saved = attributes.get(root) || {};
            ['placeholder', 'aria-label', 'title', 'alt'].forEach(function (name) {
                if (!root.hasAttribute(name)) return;
                var value = root.getAttribute(name), entry = saved[name];
                if (!entry || entry.rendered !== value) entry = { source: value, rendered: value };
                var result = translate(entry.source);
                if (value !== result) root.setAttribute(name, result);
                entry.rendered = result; saved[name] = entry;
            });
            attributes.set(root, saved);
            if (root.tagName === 'TEXTAREA') return;
        }
        Array.from(root.childNodes).forEach(walk);
    }
    function controls() {
        var host = document.querySelector('.nav-actions') || document.querySelector('#site-header .nav-container');
        var existing = document.querySelector('[data-language-switch]');
        if (existing) return;
        var button = document.createElement('button');
        button.type = 'button'; button.className = 'nostalgia-language-switch';
        button.dataset.languageSwitch = '';
        button.textContent = language === 'ar' ? 'English' : 'العربية';
        button.setAttribute('aria-label', language === 'ar' ? 'Switch to English' : 'التبديل إلى العربية');
        if (host) host.appendChild(button);
        else if (!document.querySelector('#site-header')) { button.classList.add('nostalgia-language-floating'); document.body.appendChild(button); }
        else return;
        button.addEventListener('click', function () { setLanguage(language === 'ar' ? 'en' : 'ar'); });
    }
    function refresh() {
        if (!document.body) return;
        if (document.title !== renderedTitle) originalTitle = document.title;
        renderedTitle = language === 'ar' ? (dictionary.get(key(originalTitle)) || originalTitle) : originalTitle;
        if (document.title !== renderedTitle) document.title = renderedTitle;
        controls(); renderHeadings(); walk(document.body);
        var button = document.querySelector('[data-language-switch]');
        if (button) {
            var label = language === 'ar' ? 'English' : 'العربية';
            if (button.textContent !== label) button.textContent = label;
            button.setAttribute('aria-label', language === 'ar' ? 'Switch to English' : 'التبديل إلى العربية');
        }
    }
    function setLanguage(value) {
        language = value === 'ar' ? 'ar' : 'en';
        try { localStorage.setItem('nostalgia-language', language); } catch (_) {}
        direction(); refresh();
        window.dispatchEvent(new CustomEvent('nostalgia-language-changed', { detail: language }));
    }
    window.NostalgiaLanguage = { set: setLanguage, get: function () { return language; }, translate: translate, ready: ready };
    document.addEventListener('DOMContentLoaded', function () {
        refresh();
        var observer = new MutationObserver(function (records) {
            records.forEach(function (record) {
                if (record.type === 'characterData') walk(record.target);
                else if (record.type === 'attributes') walk(record.target);
                else record.addedNodes.forEach(walk);
            });
            controls();
        });
        observer.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['placeholder', 'aria-label', 'title', 'alt'] });
    });
})();
