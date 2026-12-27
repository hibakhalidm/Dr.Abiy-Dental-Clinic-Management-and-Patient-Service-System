# Final project submission

- Editable and PDF reports document the PHP/MySQL implementation, course coverage, verification status, deployment status, and optional Chapa hosted-payment-link bonus.
- `Source_Code.zip` contains the PHP/MySQL implementation, including the Chapa hosted link and server-side payment verification flow.
- `database.sql` creates the nine PHP/MySQL tables, including the hosted-checkout fields.

**Hosted demo:** [dr-abiy-dental-clinic.vercel.app](https://dr-abiy-dental-clinic.vercel.app) — the redeployed production site currently serves the separate Next.js/PostgreSQL version, including Chapa test-mode checkout.

**GitHub project:** [Dr.Abiy Dental Clinic Management and Patient Service System](https://github.com/hibakhalidm/Dr.Abiy-Dental-Clinic-Management-and-Patient-Service-System).

The PHP/MySQL build is prepared in the source archive but has not replaced the hosted app. The latest production deploy still builds the Next.js root and uses PostgreSQL. Production's `DB_HOST` currently points to `127.0.0.1`, no persistent MySQL service is provisioned, and Preview has no PHP database variables. For local setup, extract the source archive and follow `php-app/README.md`.
