import { randomBytes } from "node:crypto";
import { chmodSync, existsSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { createInterface } from "node:readline";
import { Writable } from "node:stream";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const envPath = join(root, ".env");
if (!process.stdin.isTTY || !process.stdout.isTTY) {
  console.error("Run this command in your own terminal so secrets can be entered privately.");
  process.exit(1);
}
if (!existsSync(envPath)) {
  console.error("Run npm run setup:env first.");
  process.exit(1);
}

let muted = false;
const output = new Writable({
  write(chunk, _encoding, callback) {
    if (!muted) process.stdout.write(chunk);
    callback();
  },
});
const readline = createInterface({ input: process.stdin, output, terminal: true });
readline.on("SIGINT", () => { readline.close(); process.exit(130); });
function ask(label, hidden = false) {
  return new Promise((resolveAnswer) => {
    process.stdout.write(label);
    muted = hidden;
    readline.question("", (answer) => {
      muted = false;
      if (hidden) process.stdout.write("\n");
      resolveAnswer(answer.trim());
    });
  });
}

const webhookMode = process.argv.includes("--webhook");
let key = "";
let webhookSecret = "";
let publicUrl = "";
if (webhookMode) {
  webhookSecret = await ask("Webhook signing secret (hidden): ", true);
  publicUrl = await ask("Public HTTPS app URL: ");
  if (!webhookSecret || !publicUrl) {
    readline.close();
    console.error("Both the signing secret and HTTPS URL are required. No changes were made.");
    process.exit(1);
  }
} else {
  key = await ask("Chapa v2 test private key (hidden): ", true);
  if (!/^CHAPA_TEST_[A-Za-z0-9_-]+$/.test(key)) {
    readline.close();
    console.error("Expected a CHAPA_TEST_ private key. No changes were made.");
    process.exit(1);
  }
}
readline.close();
if (publicUrl) {
  let url;
  try { url = new URL(publicUrl); } catch { /* validated below */ }
  if (!url || url.protocol !== "https:" || url.hostname === "localhost" || url.hostname === "127.0.0.1" || url.username || url.password || url.search || url.hash || url.pathname !== "/") {
    console.error("Enter an HTTPS origin such as https://your-app.example, without a path. No changes were made.");
    process.exit(1);
  }
}

let contents = readFileSync(envPath, "utf8");
function setValue(name, value) {
  const line = name + "=" + JSON.stringify(value);
  const lines = contents.split(/\r?\n/);
  const index = lines.findIndex((entry) => entry.startsWith(name + "="));
  if (index >= 0) lines[index] = line;
  else lines.push(line);
  contents = lines.join("\n");
}
if (key) setValue("CHAPA_SECRET_KEY", key);
if (webhookSecret) setValue("CHAPA_WEBHOOK_SECRET", webhookSecret);
if (publicUrl) setValue("APP_URL", new URL(publicUrl).origin);
const temporary = envPath + "." + randomBytes(8).toString("hex") + ".tmp";
try {
  writeFileSync(temporary, contents, { mode: 0o600, flag: "wx" });
  renameSync(temporary, envPath);
  chmodSync(envPath, 0o600);
} finally {
  rmSync(temporary, { force: true });
}
console.log("Chapa test configuration saved to .env. Restart the app to load it.");
