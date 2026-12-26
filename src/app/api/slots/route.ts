import { NextResponse } from "next/server";
import { ensureSlotsForDate } from "@/lib/scheduling";
import { jsonError, HttpError } from "@/lib/http";
import { prisma } from "@/lib/db";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const doctorId = searchParams.get("doctorId");
    const date = searchParams.get("date");
    const serviceId = searchParams.get("serviceId");
    if (!doctorId || !date) throw new HttpError(400, "Choose a doctor and date.");
    let requiredMinutes = 0;
    if (serviceId) {
      const service = await prisma.service.findUnique({ where: { id: serviceId }, select: { active: true, durationMinutes: true } });
      if (!service?.active) throw new HttpError(400, "Choose a currently available clinic service.");
      requiredMinutes = service.durationMinutes;
    }
    return NextResponse.json({ slots: await ensureSlotsForDate(doctorId, date, requiredMinutes) });
  } catch (error) {
    return jsonError(error);
  }
}
