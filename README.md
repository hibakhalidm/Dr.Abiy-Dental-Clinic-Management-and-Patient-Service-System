# Dr. Abiy Dental Clinic Management and Patient Service System

The coursework implementation is the PHP and MySQL application in [`php-app/`](php-app/). It uses HTML, CSS, Bootstrap, JavaScript, PHP, MySQL, and PDO prepared statements, with dashboards for patients, receptionists, dentists, cashiers, and administrators.

## Start the coursework application

Requirements: Docker Desktop with Compose.

```sh
cd php-app
cp .env.example .env
# Replace the sample database passwords in .env with private values.
docker compose up -d --build
docker compose exec -T db sh -c 'mysql -uroot -p"$MYSQL_ROOT_PASSWORD"' < database.sql
docker compose exec app php seed.php
```

Open [http://127.0.0.1:8080](http://127.0.0.1:8080). Setup details, non-Docker instructions, demo accounts, security notes, and feature descriptions are in [`php-app/README.md`](php-app/README.md).

The SQL schema is [`php-app/database.sql`](php-app/database.sql). Keep `.env` private. Demo identities and service prices are fictional.

## Project history

The repository also retains the earlier Next.js and PostgreSQL prototype. The public Vercel address in the project brief points to that prototype; it does not serve the PHP coursework implementation. Use `php-app/` for the PHP/MySQL source and local coursework demonstration.
