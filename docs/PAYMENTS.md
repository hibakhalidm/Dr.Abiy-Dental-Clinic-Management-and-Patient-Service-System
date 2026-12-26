# Payments and provider review

## Implemented Chapa flow

Only Chapa is integrated. The payment service keeps an adapter interface and resolves `CHAPA`; SantimPay and ArifPay are documented alternatives but do not have runtime adapters yet.

1. A receptionist can review a patient’s appointment request without online payment. Online appointment fees are off by default. If an administrator enables fees after configuring Chapa, a patient booking creates a short-lived hold, an invoice, and a pending payment from the selected service’s configured price.
2. A cashier can create an invoice with one or more service lines, choose an appointment or patient, and record partial or full manual cash/bank payments. Service prices are copied into invoice items when issued.
3. To create a payment link, the cashier endpoint makes a pending Chapa payment attempt with a unique merchant reference of at most 20 characters and calls `POST /v2/payments/hosted`. The backend sends integer cents (ETB 100 is `10000`), ETB currency, an idempotency key, customer details, and a public return URL.
4. The app stores and returns Chapa’s `data.checkout_url`. It does not build the provider URL itself. A cashier can copy or open the link and share it through a clinic-approved channel. No email or SMS link delivery is configured.
5. On return or webhook, the app calls `GET /v2/payments/{reference}/verify`. The app requires `data.status === "SUCCESS"`, the expected merchant reference, the stored amount, and ETB currency before it updates the payment/invoice and writes a receipt-ready record.
6. For a signed webhook, the app validates lowercase hex `x-chapa-signature` as HMAC-SHA256 of the exact raw request bytes using `CHAPA_WEBHOOK_SECRET` before parsing the JSON. A unique hash of the body prevents duplicate processing.
7. If the appointment hold expired before a verified payment arrived, the payment is recorded but the booking is not confirmed; the patient is told to contact reception. Staff must reconcile any refund or replacement booking.

The integration follows [Chapa v2 hosted checkout](https://docs.chapa.global/docs/v2/integrations/accept-payment), [payment verification](https://docs.chapa.global/docs/v2/integrations/verify-payment), and [webhook authentication](https://docs.chapa.global/docs/v2/integrations/webhooks). Chapa documents a 100-cent minimum for hosted payment initiation and says `10000` represents ETB 100. The clinic must verify its merchant’s enabled methods and limits using [Chapa’s payment methods API](https://docs.chapa.global/docs/v2/integrations/payment-methods).

## Alternatives researched

| Provider | Hosted link / API | Ethiopian payment rails in current docs | Sandbox and production access |
| --- | --- | --- | --- |
| SantimPay | `initiate-payment` returns a checkout link. The merchant API also documents `direct-payment` and transaction status lookup. | Developer materials list Telebirr, CBE Birr, M-PESA, bank payments, and card options. Confirm the business’s live account methods and limits. | Sandbox accepts test keys and moves no money. Production requires account and business approval; live is separate from sandbox. [Developer portal](https://santimpay.com/developers), [going live](https://santimpay.com/docs/gateway/going-live.html). |
| ArifPay | Docs describe hosted C2B checkout, direct wallet/bank payment, and status verification by transaction or session. | Its sandbox lists CBE Birr, Telebirr, M-PESA, and other test rails. Confirm the provider and payment direction available to the clinic in production. | The developer portal documents a sandbox and API key flow. Production credentials and merchant terms need confirmation. [API overview](https://developer.arifpay.net/docs/overview), [sandbox](https://developer.arifpay.net/sandbox). |

These alternatives were evaluated but not added to the code. The Chapa provider is the only accepted online provider in `getPaymentProvider()`.

## Email and SMS research

Resend advertises a free transactional tier of 3,000 emails/month, capped at 100/day. It is used only for optional password reset email after configuring a verified sender domain; the public plan does not establish an Ethiopia-specific delivery guarantee. Review the current [Resend pricing](https://resend.com/pricing).

Ethio telecom’s [developer portal](https://devportal.ethiotelecom.et/devportal/) documents SMS, USSD, voice, and telebirr APIs and offers sandbox keys. It does not provide a universal live-SMS price or entitlement in the public overview. Ask Ethio telecom about API subscriptions, sender requirements, per-message charges, and production enablement before building SMS notices. No SMS provider is integrated.
