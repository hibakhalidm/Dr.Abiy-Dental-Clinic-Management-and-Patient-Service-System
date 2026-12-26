import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { HttpError, jsonError, readJson, requireSameOrigin } from "@/lib/http";

type Context = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: Context) {
  try {
    requireSameOrigin(request);
    const staff = await requireUser(["RECEPTIONIST", "ADMIN"]);
    const { id } = await context.params;
    const body = await readJson(request);
    const action = body.action;
    if (action !== "confirm" && action !== "reject") throw new HttpError(400, "Choose confirm or reject.");
    const appointment = await prisma.appointment.findUnique({ where: { id }, select: { id: true, status: true, patientId: true, slotId: true, bookingReference: true } });
    if (!appointment) throw new HttpError(404, "Appointment was not found.");
    if (appointment.status !== "PENDING") throw new HttpError(409, "Only pending appointment requests can be reviewed.");
    const updated = await prisma.$transaction(async (tx) => {
      const data = action === "confirm" ? { status: "CONFIRMED" as const } : { status: "CANCELLED" as const, cancelledAt: new Date() };
      const result = await tx.appointment.updateMany({ where: { id, status: "PENDING" }, data });
      if (!result.count) throw new HttpError(409, "This appointment request was already reviewed.");
      if (action === "reject") await tx.appointmentSlot.updateMany({ where: { id: appointment.slotId, bookedCount: { gt: 0 } }, data: { bookedCount: { decrement: 1 } } });
      await tx.notification.create({ data: { userId: appointment.patientId, kind: "appointment", title: action === "confirm" ? "Appointment confirmed" : "Appointment request declined", message: action === "confirm" ? `Booking ${appointment.bookingReference} was confirmed by reception.` : `Booking ${appointment.bookingReference} was declined. Please choose another time or contact the clinic.` } });
      await tx.auditLog.create({ data: { actorId: staff.id, action: action === "confirm" ? "appointment.confirmed" : "appointment.rejected", targetType: "Appointment", targetId: id } });
      return tx.appointment.findUniqueOrThrow({ where: { id } });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    return NextResponse.json({ appointment: updated });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") return NextResponse.json({ error: "This request changed while it was being reviewed. Refresh the page." }, { status: 409 });
    return jsonError(error);
  }
}
