namespace Nostalgia_MVC.Services;

// Public help content maintained alongside the website workflows.
internal static class AssistantHelpGuide
{
    public const string Content = """
    Nostalgia is a marketplace for pre-owned items, including everyday goods, antiques and collectibles.
    Explore categories and search listings at /legacy/categories/categories.html. Open an item to see its details, seller, price and condition. Signed-in users can save favorites and access /legacy/saved-favorites/saved-favorites.html.
    To buy a fixed-price item, open its details, select Purchase Now and complete checkout with a delivery address. Cash on delivery is available. Do not promise card payments. The delivery fee is calculated from the destination's straight-line distance from Irbid, capped at the Aqaba distance, using configured minimum and maximum fees. Checkout shows the exact amount.
    Orders and tracking are available in /legacy/user-orders/user-orders.html. The seller prepares the item and supplies pickup details; a courier collects it using the pickup verification code and delivers it. The buyer confirms receipt and can leave feedback after completion. Never ask the user to share a verification code with the assistant.
    A buyer can cancel from Orders before the seller starts preparation or saves pickup details, while the order is in an eligible initial state. If a payment was already made, cancellation retains a 5% item-price commission and the remainder is handled through the refund process. Refer to live order status for eligibility.
    To sell, use /legacy/selling/selling.html, enter item details and photos, select fixed price or auction and submit for admin review. Manage listings at /legacy/user-listings/user-listings.html. Active orders restrict editing and deletion. Do not promise approval.
    Browse timed auctions at /legacy/auctions/auctions.html. Bids must meet the minimum increment supplied by the system. After closing, the winner can proceed to checkout and arrange delivery. Auction times are shown in Jordan time.
    Account and preferences are available from the profile menu and /legacy/settings/settings.html. Notification preferences include order, listing, auction and news updates. Use the sign-in page for account access and password recovery where offered. Email confirmation may be required for new accounts.
    For support use /legacy/contact-us/contact-us.html. Feedback about a completed purchase is submitted through the order flow. Contact messages are separate from buyer reviews.
    """;
}
