import { PrismaClient } from "@prisma/client";
import { spawnSync } from "node:child_process";

if (!process.env.DATABASE_URL || !process.env.DEMO_PASSWORD || process.env.DEMO_PASSWORD.length < 24) {
  throw new Error("A database URL and a random demo password are required.");
}
const db = new PrismaClient();
try {
  const [users, services, doctors] = await Promise.all([db.user.count(), db.service.count({ where: { id: { not: "legacy-dental-consultation" } } }), db.doctor.count()]);
  if (users || services || doctors) throw new Error("Hosted demo seeding requires an empty database.");
} finally {
  await db.$disconnect();
}
const seed = spawnSync(process.execPath, ["prisma/seed.mjs"], { stdio: "inherit", env: process.env });
if (seed.status !== 0) process.exit(seed.status || 1);
