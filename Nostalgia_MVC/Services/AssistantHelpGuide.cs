using System.Text.RegularExpressions;

namespace Nostalgia_MVC.Services;

// Public help content maintained alongside the website workflows.
internal static class AssistantHelpGuide
{
    private const string Content = """
    Nostalgia is a marketplace for pre-owned items, including everyday goods, antiques and collectibles.
    Explore categories and search listings on the Explore page (استكشف). Open an item to see its details, seller, price and condition. Signed-in users can save favorites and see them on the Favorites page (المفضلة).
    To buy a fixed-price item, open its details, select Purchase Now and complete checkout with a delivery address. The payment choices are: cash on delivery (الدفع نقدًا عند الاستلام), paid to the courier when the item arrives, and CliQ (كليك), paid online through JoPACC before the seller prepares the order. Its card form accepts only the card numbers shown under it. Do not bring up testing yourself; only if someone asks directly whether CliQ moves real money, say honestly that it runs in the JoPACC test environment for now. When PayPal is offered at checkout, it charges in US dollars and the dollar amount is shown before paying. The delivery fee is calculated from the destination's straight-line distance from Irbid, capped at the Aqaba distance, using configured minimum and maximum fees. Checkout shows the exact amount.
    Buying (مشترياتي) lists what the user bought, with tracking, confirming receipt, cancelling and feedback. Selling (مبيعاتي) lists orders on the user's own listings, with preparation, pickup and earnings. Both are in the account sidebar. Order history (الطلبات السابقة), also in the sidebar, lists completed and cancelled orders from both sides; a completed order has a PDF there: an invoice for the buyer, a sale statement for the seller. The seller prepares the item and supplies pickup details; a courier collects it using the pickup verification code and delivers it. The buyer confirms receipt and can leave feedback after completion. Never ask the user to share a verification code with the assistant.
    A buyer can cancel from Buying before the seller starts preparation or saves pickup details, while the order is in an eligible initial state. If a payment was already made, cancellation retains a {commission} item-price commission and the remainder, including the delivery fee, is returned to the buyer. PayPal payments go back to the PayPal account automatically. Refer to live order status for eligibility.
    Commission: Nostalgia keeps {commission} of the item price from every completed sale, paid by the seller. Listing an item is free, and the delivery fee is not part of the commission.
    Seller payment: the seller's amount is the item price minus the {commission} commission. It becomes due after the buyer confirms receipt. The seller sees the net amount and payout status on the Selling page. An administrator sends the money outside the site and marks it as paid; the seller then gets a notification with the transfer reference. Do not promise a transfer date.
    To find items, the search box at the top understands a normal sentence in Arabic or English with a price limit or condition, and its camera button searches with a photo.
    To sell an item (كيف أبيع قطعة): open Sell with us (بع معنا) in the top bar, enter item details and photos (Start with a photo lets AI suggest the title, description, category, condition and material from a picture; the seller checks them, corrects the condition if needed and adds the price), select fixed price or auction and submit for admin review. Compare prices beside the price field shows what similar items on Nostalgia ask or sold for and suggests a price when at least two exist; the seller decides. AI price insight on My listings compares the prices of the seller's own fixed-price items with similar items in the same way, for one chosen item or all of them. Manage listings on the My Listings page (إعلاناتي). Active orders restrict editing and deletion. Do not promise approval.
    Browse timed auctions on the Auctions page (المزادات). Every auction has its own live room where prices change instantly. The minimum raise depends on the current price: 1 JOD below 20, 2 below 50, 5 below 200, 10 below 500, then 25. Members can set an automatic bid with a private maximum and the site raises for them only as much as needed. A bid in the last two minutes extends the auction to two more minutes. After closing, the winner has 72 hours to complete checkout. Auction times are shown in Jordan time.
    To stop an automatic bid, open the room of that auction and press Stop automatic bidding (إيقاف المزايدة التلقائية).
    Coupons: write the code at checkout in Discount coupon (كوبون الخصم) and press Apply. A code works once for each customer, on the item price only, and not on auction items.
    Delivery is expected 2 to 4 days after the order is confirmed.
    Listing photos: 1 to 10 photos, up to 8 MB each. An item that already has an active order, or an auction that has bids, cannot be edited. An edited listing is reviewed again.
    A verified mark (موثّق) is given by the administration to a member with a confirmed email and a phone number.
    A signed-in user changes the password on the Settings page (الإعدادات), under Change password: the current password, then a new one of at least 10 characters with an uppercase letter, a lowercase letter and a number. Name, phone, photo and location are changed on My Profile (ملفي الشخصي) with Edit Profile; the email address cannot be changed there. To delete an account, ask on the Contact Us page. The language button in the top bar switches between Arabic and English.
    Account and preferences are available from the profile menu and the Settings page (الإعدادات). Notification preferences include order, listing, auction and news updates. Only someone who cannot sign in uses Forgot password on the sign-in page, with a code sent by email that is valid for 10 minutes. Email confirmation may be required for new accounts.
    This chat answers up to 12 questions a minute from each person, each up to 1,000 letters; there is no daily limit.
    In this chat, asking "Where is my order?" shows the order status with a button to its page, and asking to open a page, such as "Open my purchases", opens it. The assistant never changes, cancels or places an order.
    There is no automatic return after delivery. A buyer who finds a problem should not confirm receipt and should write on the Contact Us page (تواصل معنا).
    For support use the Contact Us page (تواصل معنا). Feedback about a completed purchase is submitted through the order flow. Contact messages are separate from buyer reviews.
    """;

    // Only what an administrator does. With the shopping guide in front of it, the model told administrators how to buy.
    private const string Administrator = """
    The user is the administrator who runs Nostalgia, a marketplace for pre-owned items. Explain how to run the site, never how to shop. Every page below is in the admin sidebar.
    To approve a listing (الموافقة على قطعة): open Listings (الإعلانات), press Review details (مراجعة التفاصيل) beside the waiting listing, look at the photo, the price and the notes of the automatic check, then press Approve listing (الموافقة على الإعلان). To refuse it, write the reason and press Return to seller (إعادة إلى البائع); the seller sees the reason.
    Users (المستخدمون): search members, verify a member who has a confirmed email and a phone number, remove the verification, press Suspend (إيقاف) beside a member so that the owner cannot sign in, press Activate (تفعيل) only to undo that, or delete an account for good (حذف). An account with orders, bids or deliveries cannot be deleted, because they also belong to other people; suspend it instead.
    Orders (الطلبات): follow every order from the seller to the buyer. Deliveries (عمليات التوصيل): choose a courier for an order the seller has prepared. Couriers (المندوبون): to add a courier (إضافة مندوب), fill in the form for a new courier account on that page and save it. There you also activate or deactivate it, and set a new password for it.
    Auctions (المزادات): watch the auctions, pause or continue one, or cancel it.
    Feedback (التقييمات): buyers' reviews and contact messages. Messages are sorted by importance, and each open one has a suggested reply that can be edited and sent by email.
    Reports (التقارير): choose the kind of report and two dates, then download it as Excel or PDF. Payments (المدفوعات): what the site owes sellers (Mark as paid, تسجيل كمدفوع, saves the transfer reference after the money was sent outside the site and tells the seller), and every online payment (CliQ or PayPal), successful, pending or failed, with its references and totals. Audit log (سجل النشاط): who changed what and when; nothing in it can be edited or deleted.
    Settings (الإعدادات): delivery fees, the commission (now {commission} of the item price), discount coupons, an announcement on top of the site, the support email, and what the assistant points out.
    To add a coupon (كوبون خصم): on the Settings page, in the Discount coupons card (كوبونات الخصم), write the code, the percent, an optional highest discount in JD and an optional last day, then press Add coupon (إضافة كوبون).
    Dashboard (لوحة التحكم): Today's summary shows what is waiting now, the most urgent first. A good day starts there: complaints, orders waiting for a courier, waiting listings, then messages.
    In this chat, how many questions such as "كم يوزر عنا؟" are answered from the database, and "open the reports page" opens it.
    """;

    private const string Courier = """
    The user is a courier who delivers orders for Nostalgia, a marketplace for pre-owned items. Explain the courier's work, never how to shop.
    Pages: Dashboard (لوحة التحكم), My Deliveries (توصيلاتي), History (السجل) and Notifications (الإشعارات). A courier accepts or declines delivery offers, and has at most 3 unfinished deliveries or offers at once.
    The delivery page has the full address and phone. The courier collects the item from the seller with the pickup verification code, takes it to the buyer, collects the cash when the order is cash on delivery, and marks each step there. The buyer then confirms receipt.
    Never ask for a verification code in this chat.
    """;

    // Rules about money and problems are given in fixed words, because the small model sometimes turned them around. The first one that fits wins.
    // Matched after Plain(), which writes أ إ آ as ا, ة as ه and ى as ي.
    private static readonly (string Role, string Page, Regex Asked, string Arabic, string English)[] Facts =
    [
        ("USER", "contact-us", Words(@"مكسور|انكسر|خربان|معطل|مشروخ|(مختلف|غير)\p{L}*\s+عن\s+(ال)?(صور|وصف)|مش\s+(نفس|زي|مثل)\s+(ال)?(صور|وصف)|(ارجع|ترجيع|ارجاع|استرجاع)\s*(ال)?(قطع|غرض|طلب|منتج|بضاع|شنط|اشي|$)|\b(broken|damaged|wrong\s+item|not\s+as\s+described|return\s+(an?|the|my|this|it)\b|returns?\s+policy)"),
            "إذا لم تؤكد الاستلام بعد، فلا تؤكده. اكتب لنا من صفحة تواصل معنا واختر شكوى، مع رقم الطلب ووصف المشكلة، والإدارة تراجعها. لا يوجد إرجاع تلقائي بعد الاستلام.",
            "If you have not confirmed receipt yet, do not confirm it. Write to us on the Contact Us page, choose Complaint, and add the order number and what is wrong; the administration reviews it. There is no automatic return after delivery."),
        ("USER", "buying", Words(@"(الغ|لغي|كنسل)\p{L}*\s*.*(طلب|اوردر|شراء|شري)|(طلب|اوردر)\p{L}*\s*.*(الغ|لغي|كنسل)|\bcancel\w*\s+.*\b(order|purchase)|\brefund\w*"),
            "تقدر تلغي الطلب من صفحة مشترياتي قبل أن يبدأ البائع بتجهيزه. إذا كنت دفعت أونلاين، يرجع لك كل المبلغ مع رسوم التوصيل ما عدا {commission} من سعر القطعة. وإذا كان الدفع عند الاستلام، لا تدفع شيئًا.",
            "You can cancel from the Buying page until the seller starts preparing the order. If you paid online, you get everything back, delivery fee included, except {commission} of the item price. With cash on delivery you pay nothing."),
        ("USER", "sell-an-item", Words(@"عمول|نسبه\s+الموقع|بتاخ(د|ذ)و|تاخ(د|ذ)ون|\bcommission\b|\byour\s+(cut|share|fee)\b"),
            "عرض القطع مجاني. الموقع يأخذ {commission} من سعر القطعة فقط عندما تُباع، والباقي للبائع. رسوم التوصيل يدفعها المشتري وليست جزءًا من العمولة.",
            "Listing is free. The site keeps {commission} of the item price only when the item is sold, and the rest goes to the seller. The buyer pays the delivery fee, which is not part of the commission."),
        ("USER", "auctions", Words(@"(الغ|لغي|وقف|شيل)\p{L}*\s*.*(مزايد\p{L}*\s+(ال)?تلقاي|مزايد\p{L}*\s+(ال)?تلقائ)|\b(stop|cancel|remove)\b.*\bauto\w*\s+bid"),
            "افتح غرفة المزاد نفسه واضغط إيقاف المزايدة التلقائية. المزايدات التي وُضعت قبل ذلك تبقى.",
            "Open the room of that auction and press Stop automatic bidding. Bids already placed stay."),
        ("USER", "my-listings-page", Words(@"(الغ|لغي|احذف|حذف|امحي|شيل)\p{L}*\s*.*(اعلان|قطعتي)|\b(delete|remove|cancel)\b.*\blisting"),
            "افتح إعلاناتي واضغط علامة السلة بجانب الإعلان. يظهر زر الحذف فقط إذا لم يكن للقطعة طلب أو مزاد، والحذف نهائي.",
            "Open My listings and press the bin beside the listing. It is there only while the item has no order or auction, and deleting is final."),
        ("USER", "contact-us", Words(@"(الغ|لغي|احذف|حذف|امحي|سكر)\p{L}*\s*.*حساب|\b(delete|close|remove)\b.*\baccount"),
            "اكتب لنا من صفحة تواصل معنا أنك تريد حذف حسابك، والإدارة تتابع الطلب. الحساب الذي له طلبات أو مزايدات لا يُحذف، لكن يمكن إيقافه.",
            "Write to us on the Contact Us page that you want your account deleted, and the administration will handle it. An account with orders or bids cannot be deleted, but it can be suspended."),
        ("COURIER", "my-deliveries-page", Words(@"كيف\s+.*(استلم|بستلم|اخذ|اخد|باخد)|\bhow\b.*\b(collect|pick\s*up)\b"),
            "اقبل العرض أولًا من لوحة التحكم، ثم افتح الطلب من توصيلاتي لترى العنوان والهاتف. عند البائع اطلب رمز الاستلام وأدخله في صفحة الطلب، وبعدها القطعة معك إلى المشتري.",
            "Accept the offer on your Dashboard, then open the order in My Deliveries for the address and phone. At the seller, ask for the pickup code and enter it on the order's page. The item is then with you, on the way to the buyer."),
        ("ADMIN", "users", Words(@"(وقف|توقيف|ايقاف|احظر|حظر|بلوك|تعطيل)\p{L}*\s*.*(حساب|يوزر|مستخدم|عضو|شخص)|(الغ|احذف|حذف|امحي)\p{L}*\s*.*(حساب|يوزر|مستخدم|عضو)|\b(suspend|block|ban)\b|\b(delete|remove)\b.*\b(account|user|member)"),
            "افتح صفحة المستخدمون واضغط إيقاف بجانب الحساب، فلا يقدر صاحبه أن يسجل الدخول. وللتراجع اضغط تفعيل. أما الحذف فهو نهائي، ولا يعمل لحساب له طلبات أو مزايدات أو توصيلات.",
            "Open Users and press Suspend beside the account, so its owner cannot sign in. Press Activate to undo it. Deleting is final, and is not possible for an account with orders, bids or deliveries."),
        ("ADMIN", "listings", Words(@"(ارفض|رفض|ارجع|ترجيع)\p{L}*\s*.*(اعلان|قطع|ليستنغ)|\b(refuse|reject|decline|return)\b.*\b(listing|item)"),
            "افتح صفحة الإعلانات واضغط مراجعة التفاصيل بجانب الإعلان، اكتب السبب ثم اضغط إعادة إلى البائع. البائع يرى السبب ويقدر يعدّل الإعلان.",
            "Open Listings and press Review details beside the listing. Write the reason, then press Return to seller. The seller sees the reason and can edit the listing."),
        ("ADMIN", "payments", Words(@"كيف\s+.*(احول|ادفع|ابعت|نحول|ندفع)\s*.*(باي?ع|باءع|بايع|بائع)|\bhow\b.*\b(pay|transfer)\b.*\bsellers?"),
            "حوّل المبلغ للبائع خارج الموقع أولًا، من البنك أو كليك. بعدها افتح المدفوعات واضغط تسجيل كمدفوع بجانب الطلب واكتب مرجع الحوالة، فيصل البائع إشعار به.",
            "Send the money to the seller outside the site first, by bank or CliQ. Then open Payments, press Mark as paid beside the order and write the transfer reference. The seller gets a notification with it."),
    ];
    private static Regex Words(string pattern) => new(pattern, RegexOptions.IgnoreCase | RegexOptions.CultureInvariant | RegexOptions.Compiled);

    // The same words about something else, such as cancelling an auction or recovering a password. Only the first three rules use words that general.
    private static readonly Regex Elsewhere = Words(@"مزاد|اعلان|حساب|كلمه|باسوورد|كوبون|تذكير|\b(auctions?|listings?|accounts?|password|coupons?|reminders?)\b");

    /// <summary>The exact rule for a question about cancelling, a broken item, the commission or an administrator's action, with the page where it is done. Null for any other question.</summary>
    public static AssistantOrdersService.Answer? Rule(string role, string question, string commission)
    {
        var text = AssistantOrdersService.Plain(question); var arabic = AssistantSiteContext.IsArabic(question);
        if (text.Length > 200) return null;
        var index = Array.FindIndex(Facts, f => f.Role == role && f.Asked.IsMatch(text) && (Array.IndexOf(Facts, f) > 2 || !Elsewhere.IsMatch(text)));
        if (index < 0) return null;
        var fact = Facts[index];
        return new((arabic ? fact.Arabic : fact.English).Replace("{commission}", commission), [], [AssistantOrdersService.LinkTo(role, fact.Page, arabic)], null);
    }

    /// <param name="commission">The share Nostalgia keeps now, such as 5%.</param>
    public static string Text(string role, string commission) =>
        (role == "ADMIN" ? Administrator : role == "COURIER" ? Courier : Content).Replace("{commission}", commission);
}
