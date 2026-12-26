import { randomBytes } from "node:crypto";
import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const envPath = join(root, ".env");
const stateDir = join(root, ".local");
const dataDir = join(stateDir, "postgres-data");
const action = process.argv[2];

function fail(message) {
  console.error(message);
  process.exit(1);
}

function envValue(contents, name) {
  const line = contents.split(/\r?\n/).find((entry) => entry.startsWith(name + "="));
  if (!line) return "";
  const value = line.slice(name.length + 1).trim();
  if (value.startsWith('"')) {
    try { return JSON.parse(value); } catch { fail("Invalid quoted value for " + name + " in .env."); }
  }
  if (value.startsWith("'") && value.endsWith("'")) return value.slice(1, -1);
  return value;
}

function ensureEnv() {
  if (existsSync(envPath)) return;
  const password = randomBytes(32).toString("hex");
  const example = readFileSync(join(root, ".env.example"), "utf8");
  const contents = example
    .replace(/^POSTGRES_PASSWORD=.*$/m, 'POSTGRES_PASSWORD="' + password + '"')
    .replace(/^DATABASE_URL=.*$/m, 'DATABASE_URL="postgresql://postgres:' + password + '@127.0.0.1:5432/drabiy_dental?schema=public"');
  writeFileSync(envPath, contents, { mode: 0o600, flag: "wx" });
  chmodSync(envPath, 0o600);
  console.log("Created .env with a random local database password.");
}

function binary(name) {
  return process.env.PG_BIN ? join(process.env.PG_BIN, name) : name;
}

function run(name, args, options = {}) {
  const result = spawnSync(binary(name), args, { cwd: root, encoding: "utf8", ...options });
  if (result.error) fail("Cannot run " + name + ". Install PostgreSQL 16 or set PG_BIN to its bin directory.");
  if (result.status !== 0) {
    if (result.stderr) console.error(result.stderr.trim());
    fail(name + " failed. Check the local PostgreSQL configuration and port 5432.");
  }
  return result.stdout || "";
}

function running() {
  if (!existsSync(join(dataDir, "PG_VERSION"))) return false;
  const result = spawnSync(binary("pg_ctl"), ["-D", dataDir, "status"], { encoding: "utf8" });
  if (result.error) fail("Cannot run pg_ctl. Install PostgreSQL 16 or set PG_BIN.");
  return result.status === 0;
}

if (!["env", "start", "stop", "status"].includes(action)) fail("Use env, start, stop, or status.");
if (action === "env") {
  ensureEnv();
  console.log("Environment file is ready.");
  process.exit(0);
}
if (action === "status") {
  console.log(running() ? "Dedicated local PostgreSQL is running." : "Dedicated local PostgreSQL is stopped.");
  process.exit(0);
}
if (action === "stop") {
  if (running()) run("pg_ctl", ["-D", dataDir, "-w", "stop"], { stdio: "inherit" });
  else console.log("Dedicated local PostgreSQL is already stopped.");
  process.exit(0);
}

ensureEnv();
const contents = readFileSync(envPath, "utf8");
const password = envValue(contents, "POSTGRES_PASSWORD");
let url;
try { url = new URL(envValue(contents, "DATABASE_URL")); } catch { fail("Set a valid DATABASE_URL in .env."); }
if (!password || !/^[a-f0-9]+$/i.test(password) || !["localhost", "127.0.0.1"].includes(url.hostname)
    || url.port !== "5432" || url.username !== "postgres" || decodeURIComponent(url.password) !== password
    || url.pathname !== "/drabiy_dental") {
  fail("Local startup requires matching hex POSTGRES_PASSWORD and DATABASE_URL for postgres at 127.0.0.1:5432/drabiy_dental. See README.");
}
mkdirSync(stateDir, { recursive: true, mode: 0o700 });
if (!existsSync(join(dataDir, "PG_VERSION"))) {
  const tempDir = mkdtempSync(join(tmpdir(), "drabiy-pg-"));
  const passwordFile = join(tempDir, "password");
  let initialized;
  try {
    writeFileSync(passwordFile, password, { mode: 0o600 });
    initialized = spawnSync(binary("initdb"), ["-D", dataDir, "-U", "postgres", "--auth=scram-sha-256", "--pwfile", passwordFile], { stdio: "inherit" });
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
  if (initialized.error || initialized.status !== 0) fail("initdb failed. Install PostgreSQL 16 or set PG_BIN and check the output above.");
}
if (!running()) {
  run("pg_ctl", ["-D", dataDir, "-l", join(stateDir, "postgres.log"), "-o", "-h 127.0.0.1 -p 5432", "-w", "start"], { stdio: "inherit" });
}
const pgEnv = { ...process.env, PGPASSWORD: password };
const connection = ["-h", "127.0.0.1", "-p", "5432", "-U", "postgres"];
const exists = run("psql", [...connection, "-d", "postgres", "-tAc", "SELECT 1 FROM pg_database WHERE datname = 'drabiy_dental'"], { env: pgEnv }).trim();
if (exists !== "1") run("createdb", [...connection, "drabiy_dental"], { env: pgEnv });
console.log("Local PostgreSQL is ready: drabiy_dental on 127.0.0.1:5432.");
