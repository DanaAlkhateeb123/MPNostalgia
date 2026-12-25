namespace Nostalgia_MVC.Services;

// Public help content maintained alongside the website workflows.
internal static class AssistantHelpGuide
{
    public const string Content = """
    Nostalgia is a marketplace for pre-owned items, including everyday goods, antiques and collectibles.
    Explore categories and search listings at /legacy/categories/categories.html. Open an item to see its details, seller, price and condition. Signed-in users can save favorites and access /legacy/saved-favorites/saved-favorites.html.
    To buy a fixed-price item, open its details, select Purchase Now and complete checkout with a delivery address. There are two payment choices: cash on delivery (الدفع نقدًا عند الاستلام), paid to the courier when the item arrives, and CliQ (كليك), which is a demo on this site and transfers no real money. Cards such as Visa are not accepted. The delivery fee is calculated from the destination's straight-line distance from Irbid, capped at the Aqaba distance, using configured minimum and maximum fees. Checkout shows the exact amount.
    Buying (/legacy/user-buying/user-buying.html) lists what the user bought, with tracking, confirming receipt, cancelling and feedback. Selling (/legacy/user-selling/user-selling.html) lists orders on the user's own listings, with preparation, pickup and earnings. Both are in the account sidebar. The seller prepares the item and supplies pickup details; a courier collects it using the pickup verification code and delivers it. The buyer confirms receipt and can leave feedback after completion. Never ask the user to share a verification code with the assistant.
    A buyer can cancel from Buying before the seller starts preparation or saves pickup details, while the order is in an eligible initial state. If a payment was already made, cancellation retains a 5% item-price commission and the remainder is handled through the refund process. Refer to live order status for eligibility.
    Commission: Nostalgia keeps 5% of the item price from every completed sale, paid by the seller. Listing an item is free, and the delivery fee is not part of the commission.
    Seller payment: the seller's amount is the item price minus the 5% commission. It becomes due after the buyer confirms receipt. The seller sees the net amount and payout status on the Selling page. Do not promise a transfer date.
    To sell, use /legacy/selling/selling.html, enter item details and photos, select fixed price or auction and submit for admin review. Manage listings at /legacy/user-listings/user-listings.html. Active orders restrict editing and deletion. Do not promise approval.
    Browse timed auctions at /legacy/auctions/auctions.html. Every auction has its own live room where prices change instantly. The minimum raise depends on the current price: 1 JOD below 20, 2 below 50, 5 below 200, 10 below 500, then 25. Members can set an automatic bid with a private maximum and the site raises for them only as much as needed. A bid in the last two minutes extends the auction to two more minutes. After closing, the winner has 72 hours to complete checkout. Auction times are shown in Jordan time.
    Account and preferences are available from the profile menu and /legacy/settings/settings.html. Notification preferences include order, listing, auction and news updates. To recover a password, choose Forgot password on the sign-in page and enter the emailed code. Email confirmation may be required for new accounts.
    Couriers work from their own area: Dashboard, My Deliveries (توصيلاتي), History and Notifications. They accept or decline delivery offers there, and see the full address and phone on the delivery page.
    Administrators find totals on the Admin Dashboard and Reports pages, and review listings on the Listings page.
    For support use /legacy/contact-us/contact-us.html. Feedback about a completed purchase is submitted through the order flow. Contact messages are separate from buyer reviews.
    """;
}
