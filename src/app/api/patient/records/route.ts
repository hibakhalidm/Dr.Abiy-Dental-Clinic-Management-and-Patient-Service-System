import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { jsonError } from "@/lib/http";

export async function GET() {
  try {
    const user = await requireUser(["PATIENT"]);
    const records = await prisma.dentalVisit.findMany({ where: { patientId: user.id, visibleToPatient: true }, include: { dentist: { select: { firstName: true, lastName: true } }, appointment: { include: { service: { select: { name: true } } } } }, orderBy: { visitDate: "desc" } });
    return NextResponse.json({ records });
  } catch (error) {
    return jsonError(error);
  }
}
