# Deploy the PHP app on Vercel

Vercel's Container runtime can run this PHP project from its Dockerfile. The runtime is in beta. The existing project currently serves the Next.js prototype, so switch its root directory and framework preset only after the external MySQL database is ready.

## Prepare the database

Use a persistent MySQL 8 or MySQL-compatible service that accepts TLS connections from Vercel. A Vercel container's local files can disappear when an instance stops, so the Docker Compose MySQL volume is for local development only.

1. Create a separate coursework database with a MySQL-compatible provider.
2. Import `database.sql` into that database.
3. Keep the provider's hostname, port, database name, username, password, and CA certificate available for Vercel's Production environment variables.
4. Do not import real patient data or copy the local demo database to a public host.

The schema contains `sessions`. Set `SESSION_HANDLER=database` so the PHP session rows are stored in MySQL and shared across Vercel container instances.

## Configure Vercel

1. In the existing Vercel project, set **Root Directory** to `php-app` and **Framework Preset** to **Container**. This folder contains the production Dockerfile and `vercel.json`.
2. Add these Production environment variables:

   - `DB_HOST`
   - `DB_PORT`
   - `DB_NAME`
   - `DB_USER`
   - `DB_PASSWORD`
   - `APP_URL` set to the public HTTPS PHP deployment URL
   - `CHAPA_SECRET_KEY` set to the Chapa test server key for coursework
   - `SESSION_HANDLER=database`
   - `DB_SSL_CA` when the provider requires a CA file path

3. Confirm that the MySQL service accepts the provider's TLS connection and that its network rules allow the Vercel deployment to connect.
4. Deploy a preview first. Check the home page, login, registration, appointment booking, queue, payment updates, Chapa link creation and return verification, and every role dashboard against fictional data.
5. Promote the preview to Production only after those checks pass.

Do not run `seed.php` against an existing database with real accounts. It is idempotent demo data for a fresh coursework database only. Keep `.env`, `app/config.local.php`, and all production credentials out of Git.

## Deployment status

The latest production deployment is Ready but still uses the root Next.js framework; the PHP container has not replaced it. Production's `DB_HOST` currently points to `127.0.0.1`, and no persistent MySQL service is provisioned. Preview does not have the PHP database variables. The linked Next.js app uses PostgreSQL, which remains separate from this PHP/MySQL database. Keep the linked project's `DATABASE_URL` intact for the separate Next.js app.

The cashier creates a transaction-specific Chapa link at runtime. `APP_URL` must match the public PHP deployment address so Chapa can return the patient to the verification page. The app verifies the payment directly with Chapa before updating the payment row; a webhook is not required for the return flow. Use test credentials for coursework demonstration.

The current Vercel Container runtime is documented in [Vercel's PHP with Docker guide](https://vercel.com/kb/guide/deploy-php-on-vercel-with-docker). Container instances do not provide durable local files; the app uses MySQL for persistent data and sessions.
