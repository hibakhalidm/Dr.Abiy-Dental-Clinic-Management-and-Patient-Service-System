import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { HttpError, jsonError } from "@/lib/http";
import { localDateKey, localTimeToUtc } from "@/lib/time";

export async function GET(request: Request) {
  try {
    const user = await requireUser(["DENTIST"]);
    const dentist = await prisma.doctor.findUnique({ where: { userId: user.id }, select: { id: true } });
    if (!dentist) throw new HttpError(403, "This dentist account is not linked to a clinic profile.");
    const date = new URL(request.url).searchParams.get("date") || localDateKey(new Date());
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new HttpError(400, "Choose a valid date.");
    const startsAt = localTimeToUtc(date, "00:00");
    const endsAt = new Date(startsAt.getTime() + 86_400_000);
    const appointments = await prisma.appointment.findMany({
      where: { doctorId: dentist.id, startsAt: { gte: startsAt, lt: endsAt } },
      include: {
        patient: { select: { id: true, firstName: true, lastName: true } },
        service: true,
        queueEntry: true,
        dentalVisit: true,
      },
      orderBy: { startsAt: "asc" },
    });
    return NextResponse.json({ appointments });
  } catch (error) {
    return jsonError(error);
  }
}
