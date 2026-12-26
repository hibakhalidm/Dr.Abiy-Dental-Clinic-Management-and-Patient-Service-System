import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { HttpError, jsonError, readJson, requireSameOrigin } from "@/lib/http";

const publicSettingKeys = ["clinicPhone", "clinicAddress", "clinicOpeningHours", "clinicContactVerified"] as const;

export async function GET() {
  try {
    await requireUser(["ADMIN"]);
    const rows = await prisma.systemSetting.findMany({ where: { key: { in: ["appointmentFeesEnabled", "queueAverageMinutes", ...publicSettingKeys] } } });
    const values = Object.fromEntries(rows.map((row) => [row.key, row.value]));
    return NextResponse.json({
      appointmentFeesEnabled: values.appointmentFeesEnabled === "true",
      queueAverageMinutes: Number(values.queueAverageMinutes || 20),
      clinicPhone: values.clinicPhone || "",
      clinicAddress: values.clinicAddress || "",
      clinicOpeningHours: values.clinicOpeningHours || "",
      clinicContactVerified: values.clinicContactVerified === "true",
      chapaConfigured: Boolean(process.env.CHAPA_SECRET_KEY),
    });
  } catch (error) {
    return jsonError(error);
  }
}

export async function PATCH(request: Request) {
  try {
    requireSameOrigin(request);
    const admin = await requireUser(["ADMIN"]);
    const body = await readJson(request);
    const changes: Array<[string, string]> = [];
    if (body.appointmentFeesEnabled !== undefined) {
      if (typeof body.appointmentFeesEnabled !== "boolean") throw new HttpError(400, "Choose whether appointment fees are enabled.");
      if (body.appointmentFeesEnabled && !process.env.CHAPA_SECRET_KEY) throw new HttpError(409, "Configure the Chapa private key before enabling appointment fees.");
      changes.push(["appointmentFeesEnabled", String(body.appointmentFeesEnabled)]);
    }
    if (body.clinicPhone !== undefined) {
      if (typeof body.clinicPhone !== "string" || body.clinicPhone.trim().length > 30) throw new HttpError(400, "Enter a clinic phone number under 30 characters.");
      const value = body.clinicPhone.trim();
      if (value && !/^\+?[0-9][0-9\s()-]{7,25}$/.test(value)) throw new HttpError(400, "Enter a valid clinic phone number.");
      changes.push(["clinicPhone", value]);
    }
    if (body.clinicAddress !== undefined) {
      if (typeof body.clinicAddress !== "string" || body.clinicAddress.trim().length > 240) throw new HttpError(400, "Enter an address under 240 characters.");
      changes.push(["clinicAddress", body.clinicAddress.trim()]);
    }
    if (body.clinicOpeningHours !== undefined) {
      if (typeof body.clinicOpeningHours !== "string" || body.clinicOpeningHours.trim().length > 240) throw new HttpError(400, "Enter opening hours under 240 characters.");
      changes.push(["clinicOpeningHours", body.clinicOpeningHours.trim()]);
    }
    if (body.clinicContactVerified !== undefined) {
      if (typeof body.clinicContactVerified !== "boolean") throw new HttpError(400, "Choose whether clinic contact details have been verified.");
      changes.push(["clinicContactVerified", String(body.clinicContactVerified)]);
    }
    if (body.queueAverageMinutes !== undefined) {
      const value = Number(body.queueAverageMinutes);
      if (!Number.isInteger(value) || value < 5 || value > 180) throw new HttpError(400, "Queue estimates must be between 5 and 180 minutes.");
      changes.push(["queueAverageMinutes", String(value)]);
    }
    if (!changes.length) throw new HttpError(400, "Choose at least one setting to update.");
    await prisma.$transaction(changes.map(([key, value]) => prisma.systemSetting.upsert({ where: { key }, update: { value }, create: { key, value } })));
    await prisma.auditLog.create({ data: { actorId: admin.id, action: "settings.updated", targetType: "SystemSetting", metadata: { keys: changes.map(([key]) => key) } } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return jsonError(error);
  }
}
