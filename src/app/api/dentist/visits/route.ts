import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { HttpError, jsonError, readJson, requireSameOrigin } from "@/lib/http";

export async function GET() {
  try {
    const user = await requireUser(["DENTIST"]);
    const dentist = await prisma.doctor.findUnique({ where: { userId: user.id }, select: { id: true } });
    if (!dentist) throw new HttpError(403, "This dentist account is not linked to a clinic profile.");
    const visits = await prisma.dentalVisit.findMany({ where: { dentistId: dentist.id }, include: { patient: { select: { firstName: true, lastName: true } }, appointment: { include: { service: true } } }, orderBy: { visitDate: "desc" }, take: 100 });
    return NextResponse.json({ visits });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    requireSameOrigin(request);
    const user = await requireUser(["DENTIST"]);
    const dentist = await prisma.doctor.findUnique({ where: { userId: user.id }, select: { id: true } });
    if (!dentist) throw new HttpError(403, "This dentist account is not linked to a clinic profile.");
    const body = await readJson(request);
    const appointmentId = typeof body.appointmentId === "string" ? body.appointmentId : "";
    const notes = typeof body.notes === "string" ? body.notes.trim() : "";
    const treatmentPerformed = typeof body.treatmentPerformed === "string" ? body.treatmentPerformed.trim() : "";
    const observations = typeof body.observations === "string" ? body.observations.trim() : "";
    const visibleToPatient = body.visibleToPatient === true;
    const followUpText = typeof body.followUpAt === "string" && body.followUpAt ? body.followUpAt : "";
    const followUpAt = followUpText ? new Date(followUpText) : null;
    if (!appointmentId || notes.length > 6000 || treatmentPerformed.length > 3000 || observations.length > 3000 || (followUpAt && Number.isNaN(followUpAt.getTime()))) {
      throw new HttpError(400, "Enter a valid appointment and visit record.");
    }
    const appointment = await prisma.appointment.findUnique({ where: { id: appointmentId }, select: { id: true, patientId: true, doctorId: true, status: true } });
    if (!appointment || appointment.doctorId !== dentist.id) throw new HttpError(404, "This appointment is not assigned to your dentist profile.");
    if (!["CONFIRMED", "COMPLETED"].includes(appointment.status)) throw new HttpError(409, "Visit notes can only be recorded for a confirmed or completed appointment.");
    const visit = await prisma.$transaction(async (tx) => {
      const record = await tx.dentalVisit.upsert({
        where: { appointmentId },
        update: { notes, treatmentPerformed, observations, followUpAt, visibleToPatient },
        create: { appointmentId, patientId: appointment.patientId, dentistId: dentist.id, createdById: user.id, notes, treatmentPerformed, observations, followUpAt, visibleToPatient },
      });
      await tx.auditLog.create({ data: { actorId: user.id, action: "dental_visit.saved", targetType: "DentalVisit", targetId: record.id, metadata: { visibleToPatient } } });
      return record;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    return NextResponse.json({ visit }, { status: 201 });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") return NextResponse.json({ error: "The visit record changed. Refresh and try again." }, { status: 409 });
    return jsonError(error);
  }
}
