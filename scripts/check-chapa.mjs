const key = process.env.CHAPA_SECRET_KEY;
if (!key) {
  console.error("Chapa is not configured. Run npm run chapa:configure first.");
  process.exit(1);
}

try {
  const response = await fetch("https://api.chapa.global/v2/payments/methods", {
    headers: { Authorization: "Bearer " + key },
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) {
    console.error("Chapa rejected the methods request (HTTP " + response.status + "). Check the key and business environment.");
    process.exit(1);
  }
  const result = await response.json();
  if (!Array.isArray(result.data)) throw new Error("Unexpected response");
  const enabled = result.data.filter((method) => method.can_process_payments).map((method) => method.name || method.slug);
  console.log("Chapa API connection succeeded. Enabled payment methods: " + (enabled.join(", ") || "none returned") + ".");
} catch {
  console.error("Could not reach or read the Chapa API. Check your network connection and try again.");
  process.exit(1);
}
