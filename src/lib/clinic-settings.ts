import { prisma } from "@/lib/db";

export async function getClinicPublicSettings() {
  const rows = await prisma.systemSetting.findMany({ where: { key: { in: ["clinicPhone", "clinicAddress", "clinicOpeningHours", "clinicContactVerified"] } } });
  const settings = Object.fromEntries(rows.map((row) => [row.key, row.value]));
  if (settings.clinicContactVerified !== "true") return null;
  return {
    phone: settings.clinicPhone || "",
    address: settings.clinicAddress || "",
    openingHours: settings.clinicOpeningHours || "",
  };
}
