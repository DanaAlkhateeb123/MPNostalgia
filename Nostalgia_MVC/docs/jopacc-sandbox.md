# Online payments

The checkout page offers three ways to pay: CliQ through the JoPACC sandbox, PayPal (sandbox) and cash on delivery.
Both online options are test environments and move no real money.

## CliQ (JoPACC sandbox)

Needs no keys. The settings are in `appsettings.json` under `JoPacc` (`Enabled`, `BaseUrl`, `InitiationPath`, `ConfirmationPath`).

| Step | JoPACC endpoint |
| --- | --- |
| 1. Request the payment | `POST …/PIS/initiation` |
| 2. Check its result, amount and currency | `GET …/PIS/initiation/{messageId}` |
| 3. Confirm it | `POST …/PIS/instruction/confirmation` |

The server does all three. An order becomes paid only after step 3 returns `Accepted` with a confirmation ID.
"Accepted" is the sandbox's answer to the confirmation; it is not proof that a bank settled the money.

CliQ is a bank transfer, not a card gateway. The card form beside it is a demonstration: it is checked in the browser,
accepts only the test numbers shown on the page, and its values are never sent, saved or logged.
Real cards would need a card provider's hosted fields.

## PayPal

1. Sign in at https://developer.paypal.com, open **Apps & Credentials**, choose **Sandbox** and create an app.
2. Save its keys in user secrets. Never put them in `appsettings.json`. In Visual Studio: right-click the project, **Manage User Secrets**, and add:

   ```json
   "PayPal:ClientId": "…",
   "PayPal:ClientSecret": "…"
   ```

3. Restart the site. Until both keys are there, PayPal is shown as "Not available yet".
4. Pay with the personal account from **Testing Tools > Sandbox Accounts**, not with a real PayPal account.

PayPal does not support the Jordanian dinar, so it charges US dollars at `PayPal:JodPerDollar` (0.709).

## Site endpoints

| Endpoint | Use |
| --- | --- |
| `GET /api/payments/methods` | Which options are on |
| `POST /api/payments/orders/{id}/pay` | CliQ: pay, or continue an unfinished payment |
| `POST /api/payments/orders/{id}/paypal` | Create the PayPal order |
| `POST /api/payments/orders/{id}/paypal/capture` | Take the payment the buyer approved |
| `GET /api/admin/payments` | Payment history for the administrator |

## Records

Every attempt is a row in `PaymentTransactions`: provider, reference, amount, currency, status, message ID, confirmation ID and dates.
A unique index allows one open or successful attempt per order, and each request carries a fixed idempotency key, so repeated clicks do not pay twice.
If the provider does not answer, the order stays unpaid and the buyer can try again from Buying.
The administrator sees all attempts on the Payments page.
