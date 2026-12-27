# Vercel demo deployment

The demo is hosted at https://dr-abiy-dental-clinic.vercel.app. It uses a dedicated Neon PostgreSQL database and Chapa test credentials stored in Vercel environment variables. The Docker database remains separate.

## Demo sign-in

The fictional accounts use the addresses listed in the README. Their hosted password is randomly generated and stored only in the ignored local file .env.vercel. To display it in your own terminal, run

    node --env-file=.env.vercel -e 'console.log(process.env.DEMO_PASSWORD)'

Keep that file private. It also contains database credentials. The local Docker demo uses its original password.

## Deployment and migrations

The project is linked to Vercel through the local CLI. Run these commands from the project directory to deploy changes

    npx vercel deploy --prod

For schema changes, apply migrations to the hosted database before deploying. The direct connection is stored in .env.vercel and the app uses the pooled connection. Run

    node --env-file=.env.vercel --input-type=module -e 'import {spawnSync} from "node:child_process"; const r=spawnSync("node",["node_modules/prisma/build/index.js","migrate","deploy"],{stdio:"inherit",env:{...process.env,DATABASE_URL:process.env.DIRECT_DATABASE_URL}});process.exit(r.status ?? 1)'

The hosted seed runs once on the new database. Do not run the local demo seed against a database with existing users.

## Chapa webhooks

The deployment uses a Chapa test key. To receive webhooks, configure a Chapa Signature payment webhook at https://dr-abiy-dental-clinic.vercel.app/api/webhooks/chapa and set the matching CHAPA_WEBHOOK_SECRET in Vercel. Redeploy after changing environment variables. The signing secret is currently unconfigured.

Use fictional data for testing. Live clinic use requires a separate review of access controls, privacy, backups, and payment configuration.
