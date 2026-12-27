# Dr. Abiy Dental Clinic Management System

This is the PHP and MySQL course implementation. Its pages use Bootstrap, HTML, CSS, and JavaScript. PHP handles authentication, role checks, validation, and database changes through PDO prepared statements.

The layout follows the supplied project report: a teal navigation bar, pale mint page background, white content cards, and compact responsive forms and tables.

## Requirements

- PHP 8.1 or newer with PDO and `pdo_mysql` enabled
- MySQL 8.0 or MariaDB 10.6 or newer
- Apache, Nginx, or PHP's built-in development server
- Internet access for the Bootstrap 5.3.3 CDN assets, unless you vendor Bootstrap locally

## Install with Docker

1. Copy `.env.example` to `.env` in this directory and replace both sample passwords with long random values.

2. Build and start the PHP and MySQL services:

   ```sh
   docker compose up -d --build
   ```

3. Import the database schema:

   ```sh
   docker compose exec -T db sh -c 'mysql -uroot -p"$MYSQL_ROOT_PASSWORD"' < database.sql
   ```

   The script creates the `dental_clinic` database and its relational tables. It does not seed accounts or sample appointments.

4. Add fictional demo users, services, and appointment slots:

   ```sh
   docker compose exec app php seed.php
   ```

5. Open [http://127.0.0.1:8080](http://127.0.0.1:8080).

Stop the app with `docker compose down`. The MySQL volume remains so the demo data is available after restart. To remove the local demo database, `docker compose down -v` deletes that Docker volume.

## Install without Docker

1. Create/import the database from this directory:

   ```sh
   mysql -u root -p < database.sql
   ```

2. Copy `app/config.local.php.example` to `app/config.local.php` and set the MySQL username and password. The local config file is ignored by Git. Environment variables named `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, and `DB_PASSWORD` take precedence.

3. Seed demo data and start the built-in server:

   ```sh
   php seed.php
   php -S 127.0.0.1:8000 -t public
   ```

4. Open [http://127.0.0.1:8000](http://127.0.0.1:8000).

For Apache or Nginx, set the document root to `php-app/public`. Keep `app`, `database.sql`, and `seed.php` outside the public document root.

## Demo accounts

Run `php seed.php` first. All sample accounts use the same fictional password, `DrAbiyDemo!2026`.

| Role | Email |
| --- | --- |
| Patient | `patient@drabiy.demo` |
| Receptionist | `reception@drabiy.demo` |
| Dentist | `dentist@drabiy.demo` |
| Cashier | `cashier@drabiy.demo` |
| Admin | `admin@drabiy.demo` |

These accounts and the ETB service prices are for coursework demonstrations only. Replace or remove them before exposing a copy beyond a protected demo environment. Do not enter real patient records.

## Roles and workflows

- **Patient:** register, sign in, request and cancel appointments, check appointment and queue status, and view a completed visit note.
- **Receptionist:** book for existing patients, confirm or decline requests, check patients in, and update queue status.
- **Dentist:** see assigned visits, record treatment notes, and complete check-ins.
- **Cashier:** record cash and bank transfers, create a Chapa hosted link for an outstanding balance, and review payment status and reports. Patients can open an active hosted link from their dashboard.
- **Admin:** manage users, dentist profiles, services, schedule slots, and reports.

Appointment booking creates the appointment and its payment record inside one transaction. Check-in creates the queue row and updates the appointment in a transaction. A unique schedule reference and a row lock prevent two concurrent bookings for the same slot. Schedule overlap checks prevent an administrator from offering overlapping slots for one dentist.

The system includes appointment search, status filtering, sorting, and pagination. The reports page groups appointment totals by status and service bookings and paid revenue by date range.

## Database tables

`users`, `dentists`, `services`, `schedules`, `appointments`, `queue_counters`, `queue`, `payments`, and `sessions` are related with primary keys, foreign keys, unique constraints, indexes, and suitable types. `queue_counters` serializes queue-number assignment for each visit date. `sessions` stores shared PHP sessions when `SESSION_HANDLER=database` is enabled for Vercel.

## Security

- Passwords are stored using PHP `password_hash()` and checked with `password_verify()`.
- Application queries with user values use PDO prepared statements.
- Dynamic HTML output passes through `htmlspecialchars()` via the `h()` helper.
- Each protected page checks the signed-in user's role on the server.
- Login and registration regenerate the session ID.
- Session cookies are HttpOnly, SameSite=Lax, and Secure when HTTPS is active.
- Sessions expire after 30 minutes without activity.
- Every POST form requires a session-bound CSRF token.
- Database exceptions go to the server error log; visitors receive friendly messages.

## Vercel deployment

Vercel can run this PHP app through its Container runtime, which is currently in beta. Set the existing Vercel project's root directory to `php-app` and its framework preset to **Container**. The `Dockerfile` serves the `public` document root on port 80. See [`VERCEL.md`](VERCEL.md) for the deployment steps.

Vercel container files are temporary and are not shared between instances. The app therefore needs a separate, persistent MySQL-compatible service. Set `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, and `DB_PASSWORD` in Vercel's Production environment, set `DB_SSL_CA` when the provider supplies a CA bundle, and set `SESSION_HANDLER=database`. The schema includes a `sessions` table so signed-in users keep their sessions across Vercel instances. Import the schema into that external database before deploying. Never use the local Docker database from a public deployment.

The current Vercel production deployment still uses the Next.js framework and its PostgreSQL `DATABASE_URL`; it has not switched to this PHP app. Production's `DB_HOST` currently points to `127.0.0.1`, so it does not identify a persistent MySQL service. Preview does not have the PHP database variables. The PHP/MySQL project keeps its own database separate from the Next.js PostgreSQL database. Demo accounts, patient data, and ETB prices in this project are fictional.

Chapa checkout is an optional bonus. Set `CHAPA_SECRET_KEY` to the merchant's server key and set `APP_URL` to the public PHP deployment address. Cashiers can generate one hosted link for the current balance; the patient opens it from the dashboard. The return page asks Chapa to verify the result server-to-server and checks the reference, amount, and ETB currency before recording payment. The return link does not mark an invoice paid by itself. A transaction-specific checkout URL is created at runtime and must not be placed in a static report. Use the merchant's test key for coursework demonstration and never commit it. If an existing database is used, apply [`migrations/20261226_add_chapa_checkout.sql`](migrations/20261226_add_chapa_checkout.sql) before deploying this code.
