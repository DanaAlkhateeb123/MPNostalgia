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
        'On its way to a new home.': ['قطعتك في طريقها إلى', 'بيت جديد.'],
        'Sold and home safely.': ['بيعت ووصلت', 'بالسلامة.'],
        'This sale was cancelled.': ['هذا البيع', 'أُلغي.'],
        'Your sale': ['بيعتك', 'بالتفصيل'],
        'Order progress': ['سير', 'الطلب'],
        'The order': ['تفاصيل', 'الطلب'],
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
        'My purchases': ['القطع التي', 'اشتريتها'],
        'Order history': ['طلباتي', 'السابقة'],
        'My sales': ['القطع التي', 'بعتها'],
        'My notifications': ['كل', 'إشعاراتي'],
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
            line = line.replace(/&middot;/g, '·').replace(/&mdash;/g, '—').replace(/&bull;/g, '•').replace(/&#8592;/g, '←');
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
        [/^Sold for (\S+) JD · Commission: (\S+) JD$/, 'بيعت بـ {1} دينار · العمولة: {2} دينار'],
        [/^I collected (\S+) JD from the buyer\.$/, 'استلمت {1} دينار من المشتري.'],
        [/^Pay (\S+) JD$/, 'ادفع {1} دينار'],
        [/^JoPACC CliQ · (\S+) JD$/, 'كليك CliQ · {1} دينار'],
        [/^PayPal · (\S+) JD$/, 'PayPal · {1} دينار'],
        [/^PayPal charges in US dollars: (\S+) USD$/, 'يحسب PayPal المبلغ بالدولار الأمريكي: {1} دولار'],
        [/^Number of payments: (\d+)$/, 'عدد الدفعات: {1}'],
        [/^A test payment of (\S+) JD will be sent to the JoPACC sandbox\. No real money is transferred\.$/, 'ستُرسل دفعة تجريبية بقيمة {1} دينار إلى بيئة JoPACC التجريبية. لا تُحوّل أموال حقيقية.'],
        [/^(The JoPACC sandbox did not answer\.|The JoPACC sandbox refused the payment request\.|The payment was rejected by the JoPACC sandbox\.|The amount reported by the JoPACC sandbox does not match the order\.|PayPal did not answer\.|PayPal declined the payment\.|PayPal refused the payment request\.|PayPal did not accept the site's keys\.|This PayPal payment has expired\.|The amount reported by PayPal does not match the order\.) Your order is saved, and you can try the payment again from Buying\.$/, '{t1} طلبك محفوظ، ويمكنك إعادة محاولة الدفع من صفحة مشترياتي.'],
        [/^The JoPACC sandbox answered with error (\d+)\.$/, 'أعادت بيئة JoPACC التجريبية الخطأ {1}.'],
        [/^The JoPACC sandbox answered with error (\d+)\. Your order is saved, and you can try the payment again from Buying\.$/, 'أعادت بيئة JoPACC التجريبية الخطأ {1}. طلبك محفوظ، ويمكنك إعادة محاولة الدفع من صفحة مشترياتي.'],
        [/^The payment for order #(\S+) is complete\. Please prepare the item for pickup\.$/, 'اكتمل دفع الطلب رقم {1}. جهّز القطعة للاستلام.'],
        [/^You receive (\S+) JD$/, 'لك {1} دينار'],
        [/^(\d+) deliveries$/, 'التوصيلات: {1}'],
        [/^(\d+) min$/, '{1} دقيقة'],
        [/^(\d+) h (\d+) min$/, '{1} س {2} د'],
        [/^(\d+) d (\d+) h$/, '{1} يوم {2} س'],
        [/^Fastest: (.+)$/, 'الأسرع: {t1}'],
        [/^(\d+) accepted, (\d+) missed$/, '{1} مقبولة، {2} فائتة'],
        [/^(\d+) more than the week before$/, 'أكثر بـ {1} من الأسبوع السابق'],
        [/^(\d+) fewer than the week before$/, 'أقل بـ {1} من الأسبوع السابق'],
        [/^You have room for (\d+) more\.$/, 'عندك مكان لـ {1} بعد.'],
        [/^Hi (.+)! This needs you:$/, 'مرحبًا {1}! هذا ينتظرك:'],
        [/^Hi (.+)! Welcome to Nostalgia! I'm your personal assistant. How can I help you today\?$/, 'مرحبًا {1}! أهلًا بك في نوستالجيا! أنا مساعدك الشخصي. كيف يمكنني مساعدتك اليوم؟'],
        [/^Hi (.+)! I can help with buying, selling, listings, and how Nostalgia works. What would you like to know\?$/, 'مرحبًا {1}! أستطيع مساعدتك في الشراء والبيع والإعلانات وكيفية عمل نوستالجيا. ماذا تود أن تعرف؟'],
        [/^Your order #(\S+) has been placed\.$/, 'تم تقديم طلبك رقم #{1}.'],
        [/^Order #(\S+) was cancelled before pickup\.$/, 'أُلغي الطلب رقم #{1} قبل الاستلام.'],
        [/^Order #(\S+) was cancelled before you started preparing it\.$/, 'أُلغي الطلب رقم #{1} قبل البدء بتجهيزه.'],
        [/^Order #(\S+) cancelled$/, 'أُلغي الطلب رقم #{1}.'],
        [/^Order #(\S+) is being prepared$/, 'بدأ تجهيز الطلب رقم #{1}.'],
        [/^Your order #(\S+) was cancelled successfully\.$/, 'تم إلغاء طلبك رقم #{1} بنجاح.'],
        [/^The seller started preparing order #(\S+)\.$/, 'بدأ البائع بتجهيز طلبك رقم #{1}.'],
        [/^Thank you for confirming receipt of order #(\S+)\.$/, 'شكرًا لتأكيد استلام طلبك رقم #{1}.'],
        [/^The buyer confirmed receipt for order #(\S+)\.$/, 'أكد المشتري استلام الطلب رقم #{1}.'],
        [/^A Courier has been assigned to order #(\S+)\.$/, 'تم تعيين مندوب للطلب رقم #{1}.'],
        [/^A Courier accepted pickup for order #(\S+)\. Use the pickup verification code in (?:My Orders|Selling)\.$/, 'قبل المندوب استلام الطلب رقم #{1}. استخدم رمز التحقق الموجود في مبيعاتي.'],
        [/^A Courier accepted pickup for order #(\S+)\. Your pickup code is available in (?:My Orders|Selling)\.$/, 'قبل المندوب استلام الطلب رقم #{1}. رمز الاستلام متاح في مبيعاتي.'],
        [/^You are assigned to order #(\S+)\. View the delivery details and seller pickup code before heading out\.$/, 'تم تعيينك للطلب رقم #{1}. راجع تفاصيل التوصيل ورمز استلام البائع قبل الانطلاق.'],
        [/^Order #(\S+) is on its way to Nostalgia's delivery network\.$/, 'الطلب رقم #{1} في طريقه إلى شبكة توصيل نوستالجيا.'],
        [/^The Courier collected order #(\S+)\.$/, 'استلم المندوب الطلب رقم #{1}.'],
        [/^Order #(\S+) is out for delivery\.$/, 'طلبك رقم #{1} في الطريق إليك.'],
        [/^Order #(\S+) is on its way to the buyer\.$/, 'الطلب رقم #{1} في طريقه إلى المشتري.'],
        [/^Order #(\S+) was delivered\. Confirm receipt in (?:My Orders|Buying) to complete the order\.$/, 'تم توصيل الطلب رقم #{1}. أكد الاستلام في مشترياتي لإكمال الطلب.'],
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
        [/^You won ‘(.+)’ for (\S+) JOD\. Complete checkout within (\d+) hours\.$/, 'فزت بـ«{1}» بسعر {2} دينار. أكمل الشراء خلال {3} ساعة.'],
        [/^Order #(\S+) was cancelled because it was not paid in time\.$/, 'أُلغي الطلب رقم #{1} لأنه لم يُدفع في الوقت المحدد.'],
        [/^You did not complete checkout for ‘(.+)’ in time\.$/, 'لم تُكمل شراء «{1}» في الوقت المحدد.'],
        [/^The winner of ‘(.+)’ did not check out in time\. You can create a new listing for this item\.$/, 'لم يُكمل الفائز بـ«{1}» الشراء في الوقت المحدد. يمكنك إنشاء إعلان جديد لهذه القطعة.'],
        [/^Seller · (\d+) listings · Seller · (\d+) orders(.*)$/, 'بائع · الإعلانات: {1} · الطلبات: {2}'],
        [/^Seller · (\d+) listings$/, 'بائع · الإعلانات: {1}'],
        [/^Seller · (\d+) orders$/, 'بائع · الطلبات: {1}'],
        [/^Buyer · (\d+) orders · (\d+) bids$/, 'مشترٍ · الطلبات: {1} · المزايدات: {2}'],
        [/^Buyer · (\d+) orders$/, 'مشترٍ · الطلبات: {1}'],
        [/^‘(.+)’ ended without bids\.$/, 'انتهى مزاد «{1}» دون مزايدات.'],
        [/^Assigned (.*[\d٠-٩].*)$/, 'عُيّن في {1}'],
        [/^Delivered (.*[\d٠-٩].*)$/, 'سُلّم في {1}'],
        [/^Completed (.*[\d٠-٩].*)$/, 'اكتمل في {1}'],
        [/^(.+) · (Pending|Accepted|Declined|Expired|Cancelled) · Current$/, '{1} · {t2} · الحالي'],
        [/^- (Buyer review|Contact|Marketplace review)$/, '- {t1}'],
        [/^(Marketplace review|Buyer review) - (.+)$/, '{t1} - {2}'],
        [/^(\d+) completed-order reviews?$/, 'التقييمات من طلبات مكتملة: {1}'],
        [/^(.+(?:[.!]|❤️)) · (.+)$/, '{t1} · {t2}'],
        [/^Between (\d{4}) and (\d{4})$/, 'بين {1} و{2}'],
        [/^About (\d+) to (\d+) years old$/, 'عمرها بين {1} و{2} سنة تقريبًا'],
        [/^The reply goes to (\S+) from the Nostalgia email\.$/, 'سيُرسل الرد إلى {1} من بريد Nostalgia.'],
        [/^(\d+) things to check$/, '{1} ملاحظات للمراجعة'],
        [/^Delivery is priced by distance from Irbid, from (\S+) to (\S+) JD\. The map pin is used for the estimate\.$/, 'تُحسب رسوم التوصيل حسب المسافة من إربد، من {1} إلى {2} دينار. تُستخدم نقطة الخريطة للتقدير.'],
        [/^You can cancel only before the seller starts preparing\. Nostalgia keeps its commission of (\S+) JD and returns the rest, including delivery\.$/, 'يمكنك الإلغاء فقط قبل أن يبدأ البائع بالتجهيز. تحتفظ نوستالجيا بعمولتها {1} دينار، وتُعيد لك الباقي مع رسوم التوصيل.'],
        [/^Order cancelled\. (\S+) JD was sent back to your PayPal account; Nostalgia keeps its commission\.$/, 'أُلغي الطلب. أُعيد {1} دينار إلى حسابك في PayPal بعد خصم العمولة.'],
        [/^Order #(\S+) was cancelled and (\S+) JOD was sent back to your PayPal account\. Nostalgia kept its commission of (\S+) JOD\.$/, 'أُلغي الطلب رقم {1} وأُعيد {2} دينار إلى حسابك في PayPal. احتفظت نوستالجيا بعمولتها {3} دينار.'],
        [/^Order #(\S+) was cancelled and (\S+) JOD was sent back to your PayPal account\.$/, 'أُلغي الطلب رقم {1} وأُعيد {2} دينار إلى حسابك في PayPal.'],
        [/^The order was cancelled and (\S+) JOD went back to the buyer through PayPal\. Nostalgia kept its commission of (\S+) JOD\.$/, 'أُلغي الطلب وأُعيد {1} دينار إلى المشتري عبر PayPal. احتفظت نوستالجيا بعمولتها {2} دينار.'],
        [/^The order was cancelled and (\S+) JOD went back to the buyer through PayPal\.$/, 'أُلغي الطلب وأُعيد {1} دينار إلى المشتري عبر PayPal.'],
        [/^Nostalgia sent you (\S+) JD for order #(\S+)\. Transfer reference: (.+)$/, 'حوّلت لك نوستالجيا {1} دينار عن الطلب رقم {2}. رقم الحوالة: {3}'],
        [/^You owe sellers: (\S+) JD$/, 'مستحق للبائعين: {1} دينار'],
        [/^Paid to sellers: (\S+) JD$/, 'دُفع للبائعين: {1} دينار'],
        [/^Send (\S+) JD to (.+) from your bank or CliQ first\. Then write the transfer reference here, and the seller is told\.$/, 'حوّل أولًا {1} دينار إلى {2} من البنك أو كليك، ثم اكتب رقم الحوالة هنا وسيصل إشعار إلى البائع.'],
        [/^The account of (.+) \((.+)\) is removed from the database with its listings \((\d+)\) and messages \((\d+)\)\. This cannot be undone\.$/, 'سيُحذف حساب {1} (\u2066{2}\u2069) من قاعدة البيانات مع إعلاناته ({3}) ورسائله ({4}). لا يمكن التراجع عن ذلك.'],
        [/^Listings deleted: (\d+)$/, 'الإعلانات المحذوفة: {1}'],
        [/^Refunded: (\S+) JD$/, 'أُعيد: {1} دينار'],
        [/^Refund pending: (\S+) JD$/, 'بانتظار الإعادة: {1} دينار'],
        [/^PayPal refused the refund \((.+)\)\.$/, 'رفض PayPal الاسترداد ({1}).'],
        [/^Order cancelled\. Refund of (\S+) JD is pending; Nostalgia keeps its commission\.$/, 'أُلغي الطلب. سُجّل {1} دينار للاسترداد بعد خصم العمولة.'],
        [/^More than (\d+) years old$/, 'عمرها أكثر من {1} سنة'],
        [/^Less than (\d+) years old$/, 'عمرها أقل من {1} سنة'],
        [/^Order #(\S+)$/, 'طلب رقم #{1}'],
        [/^(\d+) active auctions?$/, 'المزادات النشطة: {1}'],
        [/^(\d+) upcoming auctions?$/, 'المزادات القادمة: {1}'],
        [/^(\d+) recently completed$/, 'انتهت مؤخرًا: {1}'],
        [/^(\d+) auctions? ending within 24 hours$/, 'تنتهي خلال 24 ساعة: {1}'],
        [/^(\d+) auctions?$/, 'المزادات: {1}'],
        [/^(\d+) listings?$/, 'الإعلانات: {1}'],
        [/^(\d+) sold listings?$/, 'المباع: {1}'],
        [/^Across (\d+) orders?$/, 'الطلبات: {1}'],
        [/^(\d+) saved pieces?$/, 'القطع المحفوظة: {1}'],
        [/^Page (\d+) of (\d+)$/, 'صفحة {1} من {2}'],
        [/^(\d+) of (\d+)$/, '{1} من {2}'],
        [/^(\d+) of (\d+) accounts?$/, '{1} من {2} حساب'],
        [/^(\d+) rated responses?$/, 'التقييمات بالنجوم: {1}'],
        [/^(\d+) new$/, 'جديد: {1}'],
        [/^(\d+) pending$/, 'قيد الانتظار: {1}'],
        [/^(\d+) live$/, 'مباشر: {1}'],
        [/^Starts in (.+)$/, 'يبدأ خلال {1}'],
        [/^Your price: (\S+) JD$/, 'سعرك: {1} دينار'],
        [/^Similar items: (\S+) JD to (\S+) JD$/, 'القطع المشابهة: من {1} إلى {2} دينار'],
        [/^Similar items cost (\S+) JD$/, 'سعر القطع المشابهة {1} دينار'],
        [/^(\S+) JD • (.+)$/, '{1} دينار • {t2}'],
        [/^(\S+) JD total$/, 'الإجمالي {1} دينار'],
        [/^Items matching “(.+)”\.$/, 'القطع المطابقة لـ «{1}».'],
        [/^Up to (\S+) JD$/, 'حتى {1} دينار'],
        [/^From (\S+) JD$/, 'من {1} دينار'],
        [/^(\S+) JD$/, '{1} دينار'],
        [/^JOD (\S+)$/, '{1} دينار'],
        [/^(\S+) JOD$/, '{1} دينار'],
        [/^Seller: (.+)$/, 'البائع: {1}'],
        [/^Buyer: (.+?)( ·)?$/, 'المشتري: {1}{2}'],
        [/^Include(?:s|ing) delivery: (\S+) JD$/, 'يشمل التوصيل: {1} دينار'],
        [/^Item: (\S+) JD · Commission: (\S+) JD$/, 'القطعة: {1} دينار · العمولة: {2} دينار'],
        [/^Delivery: (.+)$/, 'التوصيل: {t1}'],
        [/^Payout: (.+)$/, 'المستحقات: {t1}'],
        [/^Member since (.+)$/, 'عضو منذ {1}'],
        [/^(.+) · Jordan$/, '{1} · الأردن'],
        [/^· Jordan$/, '· الأردن'],
        [/^ORDER (NOS-\S+)$/, 'طلب {1}'],
        [/^Showing (\d+)–(\d+) of (\d+) deliver(?:y|ies)$/, 'عرض {1}–{2} من {3} توصيلة'],
        [/^Server report · (\d+)d$/, 'تقرير آخر {1} يومًا'],
        [/^Welcome, (.+)$/, 'أهلًا، {1}'],
        [/^(\d+) of 3 unfinished deliveries or offers$/, '{1} من 3 توصيلات أو عروض غير مكتملة'],
        [/^Offer expires (.+)$/, 'ينتهي العرض {1}'],
        [/^Average · (.+)$/, 'المتوسط · {1}'],
        [/^(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) (\d{1,4})$/, '{2} {t1}'],
        [/^(Electronics|Clothes|Furniture|Antiques|Books|Bags|Games|Accessories|Shoes|Other) ·$/, '{t1} ·'],
        [/^(.+) · (Pending|Accepted|Declined|Expired|Cancelled)$/, '{1} · {t2}'],
        [/^(.+), Jordan$/, '{1}، الأردن'],
        [/^Order cancelled\. Refund of (\S+) JOD?(.*)$/, 'أُلغي الطلب. مبلغ الاسترداد {1} دينار.'],
        [/^Your order was cancelled\. (\S+) JOD is marked for refund;.*$/, 'أُلغي طلبك. سُجّل {1} دينار للاسترداد بعد خصم العمولة.'],
        [/^Buyer cancelled before seller preparation\. A refund of (\S+) JOD.*$/, 'ألغى المشتري الطلب قبل التجهيز. مبلغ الاسترداد {1} دينار، بعد خصم العمولة.'],
        [/^The minimum next bid is (\S+) JOD\.$/, 'أقل مزايدة تالية هي {1} دينار.'],
        [/^A new bid of (\S+) JOD was placed on ‘(.+)’\.$/, 'مزايدة جديدة بقيمة {1} دينار على «{2}».'],
        [/^A higher bid was placed on ‘(.+)’\. Place another bid before the auction ends\.$/, 'توجد مزايدة أعلى على «{1}». زايد مجددًا قبل انتهاء المزاد.'],
        [/^Your order #(\S+) is being prepared\.$/, 'طلبك رقم #{1} قيد التجهيز.'],
        [/^Nostalgia picked up your order #(\S+)\.$/, 'استلمت نوستالجيا طلبك رقم #{1} من البائع.'],
        [/^Your order #(\S+) is out for delivery\.$/, 'طلبك رقم #{1} في الطريق إليك.'],
        [/^Your order #(\S+) is marked delivered\. Please confirm receipt\.$/, 'وصل طلبك رقم #{1}. يرجى تأكيد الاستلام.'],
        [/^Your order #(\S+) was cancelled before pickup\.$/, 'أُلغي طلبك رقم #{1} قبل الاستلام.'],
        [/^Demo payment for order #(\S+) is complete\. Please prepare the item for pickup\.$/, 'اكتمل الدفع التجريبي للطلب رقم #{1}. يرجى تجهيز القطعة للاستلام.'],
        [/^(\d+) bids?$/, 'المزايدات: {1}'],
        [/^(\d+) watching$/, 'المتابعون: {1}'],
        [/^Sales · this period: JOD (\S+)$/, 'مبيعات هذه الفترة: {1} دينار'],
        [/^(.+) · listed 0d ago$/, '{t1} · أُضيف اليوم'],
        [/^(.+) · listed (\d+)d ago$/, '{t1} · أُضيف قبل {2} يوم'],
        [/^(\d+) minutes ago$/, 'قبل {1} دقيقة'],
        [/^Sold to (.+)\.$/, 'بيعت لـ {1}.'],
        [/^Bidding for you up to ([\d.]+) JD$/, 'نزايد عنك حتى {1} دينار'],
        [/^We will bid for you up to ([\d.]+) JOD\. If you win, you agree to buy the item\.$/, 'سنزايد عنك حتى {1} دينار. إذا فزت فأنت توافق على شراء القطعة.'],
        [/^Your bid must be at least ([\d.]+) JD\.$/, 'يجب ألا تقل مزايدتك عن {1} دينار.'],
        [/^Your maximum must be at least ([\d.]+) JOD\.$/, 'يجب ألا يقل أعلى مبلغ لك عن {1} دينار.'],
        [/^The minimum next bid is ([\d.]+) JOD\.$/, 'أقل مزايدة تالية هي {1} دينار.'],
        [/^1 day$/, 'يوم واحد'],
        [/^(\d+) days$/, 'الأيام: {1}'],
        [/^(New|Like new|Excellent|Very good|Good|Fair|Used|Vintage) condition$/i, 'الحالة: {t1}'],
        [/^You’re about to place a bid of ([\d.]+) JOD on “(.+)”\. Please check the amount before you continue\.$/, 'ستزايد بمبلغ {1} دينار على «{2}». راجع المبلغ قبل المتابعة.'],
        [/^Your order is confirmed\. Pay ([\d.]+) JD in cash when the item is delivered\.$/, 'تم تأكيد طلبك. ادفع {1} دينار نقدًا عند استلام القطعة.'],
        [/^Cash on delivery · ([\d.]+) JD$/, 'الدفع نقدًا عند الاستلام · {1} دينار'],
        [/^Show photo (\d+)$/, 'اعرض الصورة {1}'],
        [/^(\d+) hours ago$/, 'قبل {1} ساعة'],
        [/^Enter the 6-digit code sent to (\S+)\.$/, 'أدخل الرمز المكون من 6 أرقام المرسل إلى {1}'],
        [/^(\d+) days ago$/, 'قبل {1} يوم'],
        [/^(\d+) hour ago$/, 'قبل ساعة'],
        [/^(\d+) day ago$/, 'قبل يوم'],
        [/^1 minute ago$/, 'قبل دقيقة'],
        [/^(\d+) unread$/, 'غير مقروء: {1}'],
        [/^Complete your payment within (\d+) hours of winning\.$/, 'أكمل الدفع خلال {1} ساعة من الفوز.']
    ];
    function translate(value) {
        if (language !== 'ar') return value;
        var normalized = key(value);
        var direct = dictionary.get(normalized) || (/^[A-Z\s]+$/.test(normalized) && lowercaseDictionary.get(normalized.toLowerCase()));
        if (direct) return direct;
        for (var i = 0; i < messagePatterns.length; i++) {
            var match = normalized.match(messagePatterns[i][0]);
            if (match) return messagePatterns[i][1].replace(/\{(t?)(\d+)\}/g, function (_, nested, n) { var part = match[Number(n)] || ''; return nested ? translate(part) : part; });
        }
        // The commission can change, so its sentences are kept once, with the usual 5%.
        var share = normalized.match(/\d+(?:\.\d+)?%/), usual = share && dictionary.get(normalized.replace(/\d+(?:\.\d+)?%/g, '5%'));
        if (usual) return usual.replace(/5%/g, share[0]);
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
        var excluded = 'script,style,pre,code,[data-no-translate],.brand-name,.brand-tagline,.admin-feedback-card p,.listing-description,.review-text,.chat-message,.piece-title,#nav-user-name,.nav-user-avatar,.side-avatar,.side-user-copy strong';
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
            // Two-part headings first: afterwards their halves would already be translated word by word.
            if (records.some(function (record) { return Array.from(record.addedNodes).some(function (node) { return node.nodeType === 1 && (node.matches('h1, h2, h3') || node.querySelector('h1, h2, h3')); }); })) renderHeadings();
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
