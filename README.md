# Dr. Abiy Dental Clinic Management and Patient Service System

A working Next.js and PostgreSQL application for the Addis Ababa University BAIS web development project. It provides public clinic information and separate patient, reception, dentist, cashier, and administrator workflows. Demonstration identities, services, schedules, and prices are fictional; the app does not publish clinic contact details until an administrator enters and verifies them.

## Features

- Patient registration, login, profile editing, password reset, appointment requests, cancellation, and rescheduling.
- Service and dentist directories, weekly dentist schedules, appointment slots, and capacity-safe booking in `Africa/Addis_Ababa`.
- Reception review of appointment requests, walk-in registration, check-in, queue controls, and authorized rescheduling.
- Dentist appointment list and private dental visit notes, with an explicit control for sharing a record with its patient.
- Cashier invoices with multiple service lines, partial or full cash/bank payments, Chapa checkout links, outstanding balances, payment history, and printable receipts.
- Administrator controls for patient and staff accounts, dentists, schedules, service names and prices, public clinic details, payment settings, reports, feedback, and audit history.
- English and Amharic interface switcher. The language choice is saved in the current browser.
- In-app appointment, payment, and queue notices. Email can be enabled for password reset; SMS is not wired up.

## Local setup

Requirements: Node.js 20.9 or newer, npm, and either PostgreSQL 16 or Docker Desktop.

### Option A: Local PostgreSQL

    npm ci
    npm run setup:env
    npm run pg:start
    npm run db:generate
    npm run db:deploy
    npm run db:seed
    npm run dev

The setup command creates a private .env with a random database password if one does not exist. The PostgreSQL helper creates a dedicated data directory under .local, starts it on 127.0.0.1:5432, and creates drabiy_dental. It requires initdb, pg_ctl, psql, and createdb on PATH. If needed, set PG_BIN to the PostgreSQL bin directory when running the helper. Use npm run pg:status or npm run pg:stop to check or stop this instance.

Visit [http://localhost:3000](http://localhost:3000).

### Option B: Docker Desktop

Install [Docker Desktop for Mac](https://docs.docker.com/desktop/setup/install/mac-install/), start it, and wait for the engine to be ready. Stop the local development app first if it is using port 3000. Then:

    npm ci
    npm run setup:env
    npm run pg:stop
    docker compose up -d --build --wait
    docker compose exec app npm run db:seed
    docker compose ps

Compose starts PostgreSQL, applies migrations, and runs the app at [http://localhost:3000](http://localhost:3000). Its database is in a separate Docker volume; native PostgreSQL data is not copied into it. Seeding is for fictional local demos only. To stop containers while keeping the database, run docker compose down. Do not add -v unless you intend to delete the Docker database.

### Connect Chapa test checkout

1. Obtain a v2 test **private** key from your Chapa business dashboard. See [Chapa test and live keys](https://docs.chapa.global/docs/v2/integrations/test-live-mode).
2. In your own terminal, run npm run chapa:configure. Enter the key and, if available, the webhook signing secret at the hidden prompts. The script writes them to the ignored .env file. Do not paste keys into chat or commit them.
3. Provide a publicly reachable HTTPS origin when prompted for the app URL. For a local setup, this requires a controlled HTTPS tunnel or a staging deployment. Protect the app with access control; do not expose the seeded demo accounts publicly. Chapa cannot call localhost.
4. Configure a Chapa payment webhook at https://YOUR-APP/api/webhooks/chapa using the Chapa Signature authentication option and the same signing secret. See [webhook authentication](https://docs.chapa.global/docs/v2/integrations/webhooks).
5. Run npm run chapa:check to verify the key can retrieve enabled payment methods. Restart the app after changing .env. With Docker, run docker compose up -d --force-recreate app to reload its environment.
6. Sign in as the cashier, create a fictional invoice, and choose Pay link. Complete the simulated checkout and verify the invoice and receipt. Appointment fees remain off until an administrator enables them in Settings; enabling them makes new bookings require payment.

The [hosted checkout](https://docs.chapa.global/docs/v2/integrations/accept-payment) and [verification](https://docs.chapa.global/docs/v2/integrations/verify-payment) APIs require matching test or live credentials. Use test mode for coursework. Live payments require the clinic’s approved merchant account and separate production configuration.

Seeded local accounts all use `DrAbiyDemo!2026`:

| Role | Email |
| --- | --- |
| Patient | `patient@drabiy.demo` |
| Receptionist | `reception@drabiy.demo` |
| Dentist | `dentist@drabiy.demo` |
| Cashier | `cashier@drabiy.demo` |
| Administrator | `admin@drabiy.demo` |

These credentials are for a local coursework demonstration. Do not expose a seeded instance publicly. The seed deactivates legacy Yekatit demo accounts, doctors, and departments from the original repository.

## Demonstration data and clinic setup

Seeded dental services and prices are marked as demonstration data. They are not confirmed offerings or fees of Dr. Abiy Dental Clinic. In the administrator portal, edit the English or Amharic service name and description, price, and duration to replace demo values. Editing a service or dentist profile removes its demo label. Deactivate a service or dentist to remove it from booking and public directories.

Clinic phone, address, and hours are initially blank. An administrator can enter the verified values and mark them for public display. Do not enter real patient information into an unprotected coursework instance.

## Payment workflow

Online appointment fees are disabled by default. If the clinic authorizes fees and supplies a Chapa server key, an administrator can enable fees. The server then creates a 15-minute appointment hold, invoice, and payment attempt from the configured service price. Otherwise, patient appointment requests go to reception for review without online payment.

Cashiers can create invoices for patients or appointments, add multiple services, record partial or full cash and approved bank payments, and create hosted Chapa links. The cashier can copy or open the provider URL and share it through a clinic-approved method. No email or SMS payment-link delivery is configured.

The Chapa adapter follows the current [v2 hosted checkout documentation](https://docs.chapa.global/docs/v2/integrations/accept-payment). It sends integer cents (`10000` is ETB 100), a unique idempotency key, ETB amount, customer details, merchant reference, and return URL. The returned checkout URL is stored and used directly. After a redirect or signed webhook, the server calls the [payment verification API](https://docs.chapa.global/docs/v2/integrations/verify-payment) and checks status, reference, amount, and currency. Webhooks are checked against HMAC-SHA256 of the exact raw body using `x-chapa-signature`, then deduplicated by body hash. The redirect alone never marks an invoice paid.

Chapa requires a merchant account and appropriate server credentials. Keep all keys on the server. Set a public HTTPS `APP_URL` for provider callbacks and returns. Actual enabled methods and currency limits depend on the merchant account; query Chapa’s [payment methods API](https://docs.chapa.global/docs/v2/integrations/payment-methods) and confirm them before enabling customer payments. No production transaction has been made from this workspace.

| Provider researched | Current documented capability | Sandbox and onboarding | App status |
| --- | --- | --- | --- |
| Chapa | Hosted checkout returns a provider checkout URL; the docs show ETB and Telebirr as a hosted method example. Methods and limits are merchant-specific. | Test and live keys are separate. Production requires the clinic’s merchant approval and valid credentials. | Integrated as the only configured online provider. |
| SantimPay | `initiate-payment` returns a hosted checkout; its merchant API also documents direct wallet/bank payment. The developer site lists Telebirr, CBE Birr, M-PESA, banks, and card options; each live business must confirm enabled methods. | Public sandbox says no real money moves. Live access follows a merchant go-live approval. | Researched; not integrated. |
| ArifPay | Docs describe hosted C2B checkout, direct payment, and transaction verification. Its sandbox lists CBE Birr, Telebirr, M-PESA, and other rails for testing. | Developer account and sandbox API key are documented; confirm live credentials and method availability with ArifPay. | Researched; not integrated. |

Sources: [Chapa hosted checkout](https://docs.chapa.global/docs/v2/integrations/accept-payment), [Chapa webhooks](https://docs.chapa.global/docs/v2/integrations/webhooks), [SantimPay developer API](https://santimpay.com/developers), [SantimPay going live](https://santimpay.com/docs/gateway/going-live.html), [ArifPay overview](https://developer.arifpay.net/docs/overview), [ArifPay sandbox](https://developer.arifpay.net/sandbox).

## Notifications

Appointment, queue, and payment events create in-app notifications. Password reset links can be emailed with Resend when `RESEND_API_KEY` and a verified `RESEND_FROM_EMAIL` are configured. Resend currently lists a free plan with 3,000 transactional emails per month and a 100-per-day limit; it does not publish an Ethiopia-specific delivery guarantee. See [Resend pricing](https://resend.com/pricing) and test delivery with an address and domain the clinic controls.

Ethio telecom’s developer portal documents SMS, USSD, voice, and telebirr APIs, including sandbox credentials, but public pages do not establish a universal free live-SMS allowance or price for this application. Confirm entitlement and commercial terms with Ethio telecom through its [API developer portal](https://devportal.ethiotelecom.et/devportal/) or customer service 994 before adding SMS. No SMS provider has been purchased or configured.

## Database

The Prisma schema is [prisma/schema.prisma](prisma/schema.prisma). The migrations preserve the proposal’s Patient–Dentist–Service–Schedule–Appointment–Payment–Queue relationships while adding accounts, permissions, visit records, invoices, multiple invoice payments, notifications, feedback, reset tokens, and audit logs. See [docs/DATABASE_SCHEMA.md](docs/DATABASE_SCHEMA.md) for the ER diagram and integrity rules.

Appointment slots are created from recurring weekday schedules and stored in Addis Ababa time. Booking and staff rescheduling use serializable transactions, conditional slot capacity updates, and unique constraints. Cancelled bookings release capacity. Patient routes restrict records to the signed-in patient; dental visit records are visible to patients only after the dentist marks them shareable. Reception and cashier APIs do not return clinical notes.

## Free and student hosting options

Checked on 25 December 2026. A local demo with PostgreSQL in Docker costs nothing beyond the computer and internet connection. No hosted account, domain, or Git remote was supplied, and nothing has been deployed.

| Option | Published price or offer | Constraints and fit for this project |
| --- | --- | --- |
| Local PostgreSQL + app | $0 in service fees. | Best for coursework and fictional records. No public URL; the computer must stay on. |
| Vercel Hobby | $0. | Hosts Next.js and server functions within monthly usage caps. The plan is limited to personal, non-commercial use; this school demo fits that description. Exceeding a Hobby cap generally pauses that feature until its reset rather than letting you buy extra usage. PostgreSQL must be provisioned separately. No Ethiopia-specific availability or card rule is established by the cited public plan page. [Plan and limits](https://vercel.com/docs/plans/hobby), [Hobby terms and pricing](https://vercel.com/pricing). |
| Azure for Students | $100 Azure credit for 12 months plus eligible free services, currently advertised with no card required. Microsoft’s adult offer requires age 18+, full-time enrollment at an accredited degree-granting institution, and academic verification. | A temporary demo option if the account and service region are accepted from Ethiopia. Microsoft’s public eligibility page does not guarantee Ethiopia-specific signup or region availability. Credit exhaustion or expiry decommissions deployed resources unless the student renews while eligible or upgrades. [Eligibility](https://learn.microsoft.com/en-us/azure/education-hub/access-education-hub), [expiry and renewal](https://learn.microsoft.com/en-us/azure/education-hub/faq), [Student Pack offer](https://education.github.com/pack). |
| Render Free | $0 free service types; paid service compute starts at $7/month on its current price page. | Free web services are restricted and can sleep; filesystem changes do not persist. Free PostgreSQL is limited to 1 GB and expires 30 days after creation, with 14 days to upgrade before deletion. Use for short-lived previews only, not as the sole copy of patient data. [Free limits](https://render.com/docs/free), [pricing](https://render.com/pricing). |
| GitHub | GitHub Free source hosting is $0; Student Pack adds partner offers after academic verification. | Useful for source control, not a PostgreSQL-backed Next.js host by itself. Pack terms are per partner and do not guarantee an Ethiopia-specific offer. [Student Pack](https://education.github.com/pack), [GitHub plans](https://docs.github.com/en/get-started/learning-about-github/githubs-plans). |

A $0 student or hobby tier is suitable only for a fictional class demonstration. Do not store actual dental records there without the clinic’s security, access, backup, privacy, and legal requirements being reviewed. Payment processing fees are separate from hosting.

## Environment variables

| Variable | Purpose |
| --- | --- |
| `POSTGRES_PASSWORD` | Local PostgreSQL and Docker database password; use a random hex value. |
| `DATABASE_URL` | PostgreSQL connection string for the app running on the host. Compose overrides the host to `db`. |
| `APP_URL` | Public app origin used to build payment return and reset links. |
| `CHAPA_SECRET_KEY` | Server-only Chapa private key. Keep blank until a merchant account is configured. |
| `CHAPA_BASE_URL` | Chapa API host; defaults to `https://api.chapa.global`. |
| `CHAPA_RETURN_URL` | Optional return path; defaults to `/payment/return`. |
| `CHAPA_WEBHOOK_SECRET` | HMAC secret for the Chapa webhook signature. |
| `APPOINTMENT_FEES_ENABLED` | Optional seed-time setting. Defaults to false and cannot be enabled in the UI without a Chapa key. |
| `RESEND_API_KEY` | Optional server-only Resend API key for password reset email. |
| `RESEND_FROM_EMAIL` | Sender on a domain verified with Resend. |

Never commit `.env` or payment/email credentials.

## Checks

```bash
npm run typecheck
npm test
npm run build
```

The existing unit suite covers date/time rules, booking windows and capacity logic, Chapa reference/amount/currency matching, and webhook signature validation. Run the local setup or Docker instructions above to apply migrations and seed fictional records. Use npm run chapa:check after configuring a test key; a real checkout also requires a reachable HTTPS return URL and webhook.

## Deployment preparation

For a host and PostgreSQL instance you control, set private environment variables, use `npm ci`, run `npm run db:deploy`, build with `npm run build`, then start with `npm run start` behind HTTPS. Do not run `npm run db:seed` on a real clinic database. Arrange backups, staff access controls, monitoring, and an approved patient-record policy before using real patient information.

This project is an academic management-system demonstration. It does not diagnose conditions or prescribe treatment.
