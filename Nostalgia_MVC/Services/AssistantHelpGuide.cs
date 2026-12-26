namespace Nostalgia_MVC.Services;

// Public help content maintained alongside the website workflows.
internal static class AssistantHelpGuide
{
    private const string Content = """
    Nostalgia is a marketplace for pre-owned items, including everyday goods, antiques and collectibles.
    Explore categories and search listings on the Explore page (استكشف). Open an item to see its details, seller, price and condition. Signed-in users can save favorites and see them on the Favorites page (المفضلة).
    To buy a fixed-price item, open its details, select Purchase Now and complete checkout with a delivery address. The payment choices are: cash on delivery (الدفع نقدًا عند الاستلام), paid to the courier when the item arrives, and CliQ (كليك), which runs in the JoPACC test environment on this site and transfers no real money. Its test card form accepts only the test card numbers shown there; real cards are not accepted. When PayPal is offered at checkout, it charges in US dollars and the dollar amount is shown before paying. The delivery fee is calculated from the destination's straight-line distance from Irbid, capped at the Aqaba distance, using configured minimum and maximum fees. Checkout shows the exact amount.
    Buying (مشترياتي) lists what the user bought, with tracking, confirming receipt, cancelling and feedback. Selling (مبيعاتي) lists orders on the user's own listings, with preparation, pickup and earnings. Both are in the account sidebar. Order history (الطلبات السابقة), also in the sidebar, lists completed and cancelled orders from both sides; a completed order has a PDF there: an invoice for the buyer, a sale statement for the seller. The seller prepares the item and supplies pickup details; a courier collects it using the pickup verification code and delivers it. The buyer confirms receipt and can leave feedback after completion. Never ask the user to share a verification code with the assistant.
    A buyer can cancel from Buying before the seller starts preparation or saves pickup details, while the order is in an eligible initial state. If a payment was already made, cancellation retains a {commission} item-price commission and the remainder, including the delivery fee, is returned to the buyer. PayPal payments go back to the PayPal account automatically. Refer to live order status for eligibility.
    Commission: Nostalgia keeps {commission} of the item price from every completed sale, paid by the seller. Listing an item is free, and the delivery fee is not part of the commission.
    Seller payment: the seller's amount is the item price minus the {commission} commission. It becomes due after the buyer confirms receipt. The seller sees the net amount and payout status on the Selling page. An administrator sends the money outside the site and marks it as paid; the seller then gets a notification with the transfer reference. Do not promise a transfer date.
    To find items, the search box at the top understands a normal sentence in Arabic or English with a price limit or condition, and its camera button searches with a photo.
    To sell an item (كيف أبيع قطعة): open Sell with us (بع معنا) in the top bar, enter item details and photos (Start with a photo lets AI suggest the title, description, category, condition and material from a picture; the seller checks them, corrects the condition if needed and adds the price), select fixed price or auction and submit for admin review. Compare prices beside the price field shows what similar items on Nostalgia ask or sold for and suggests a price when at least two exist; the seller decides. AI price insight on My listings compares the prices of the seller's own fixed-price items with similar items in the same way, for one chosen item or all of them. Manage listings on the My Listings page (إعلاناتي). Active orders restrict editing and deletion. Do not promise approval.
    Browse timed auctions on the Auctions page (المزادات). Every auction has its own live room where prices change instantly. The minimum raise depends on the current price: 1 JOD below 20, 2 below 50, 5 below 200, 10 below 500, then 25. Members can set an automatic bid with a private maximum and the site raises for them only as much as needed. A bid in the last two minutes extends the auction to two more minutes. After closing, the winner has 72 hours to complete checkout. Auction times are shown in Jordan time.
    Account and preferences are available from the profile menu and the Settings page (الإعدادات). Notification preferences include order, listing, auction and news updates. To recover a password, choose Forgot password on the sign-in page and enter the emailed code. Email confirmation may be required for new accounts.
    This chat answers up to 12 questions a minute from each person, each up to 1,000 letters; there is no daily limit.
    In this chat, asking "Where is my order?" shows the order status with a button to its page, and asking to open a page, such as "Open my purchases", opens it. The assistant never changes, cancels or places an order.
    For support use the Contact Us page (تواصل معنا). Feedback about a completed purchase is submitted through the order flow. Contact messages are separate from buyer reviews.
    """;

    // Only what an administrator does. With the shopping guide in front of it, the model told administrators how to buy.
    private const string Administrator = """
    The user is the administrator who runs Nostalgia, a marketplace for pre-owned items. Explain how to run the site, never how to shop. Every page below is in the admin sidebar.
    To approve a listing (الموافقة على قطعة): open Listings (الإعلانات), press Review details (مراجعة التفاصيل) beside the waiting listing, look at the photo, the price and the notes of the automatic check, then press Approve listing (الموافقة على الإعلان). To refuse it, write the reason and press Return to seller (إعادة إلى البائع); the seller sees the reason.
    Users (المستخدمون): search members, verify a member who has a confirmed email and a phone number, remove the verification, suspend an account or activate it again, or delete an account for good (حذف). An account with orders, bids or deliveries cannot be deleted, because they also belong to other people; suspend it instead.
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

    /// <param name="commission">The share Nostalgia keeps now, such as 5%.</param>
    public static string Text(string role, string commission) =>
        (role == "ADMIN" ? Administrator : role == "COURIER" ? Courier : Content).Replace("{commission}", commission);
}
