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
    const slotId = typeof body.slotId === "string" ? body.slotId : "";
    if (!slotId) throw new HttpError(400, "Choose a new available appointment time.");
    const appointment = await prisma.appointment.findUnique({ where: { id }, include: { queueEntry: true, service: true } });
    if (!appointment) throw new HttpError(404, "Appointment was not found.");
    if (!["PENDING", "CONFIRMED"].includes(appointment.status) || appointment.queueEntry) throw new HttpError(409, "Only upcoming appointments without a queue check-in can be rescheduled.");
    if (appointment.startsAt <= new Date()) throw new HttpError(409, "An appointment that has started cannot be rescheduled.");

    const updated = await prisma.$transaction(async (tx) => {
      const current = await tx.appointment.findUniqueOrThrow({ where: { id }, include: { queueEntry: true, service: true } });
      if (!["PENDING", "CONFIRMED"].includes(current.status) || current.queueEntry || current.startsAt <= new Date()) throw new HttpError(409, "This appointment can no longer be rescheduled.");
      const slot = await tx.appointmentSlot.findUnique({ where: { id: slotId }, include: { doctor: { include: { department: true } } } });
      if (!slot || slot.doctorId !== current.doctorId || !slot.doctor.active || !slot.doctor.department.active || slot.startsAt <= new Date()) throw new HttpError(400, "Choose a future time with the same dentist.");
      if (slot.id === current.slotId) throw new HttpError(409, "Choose a different appointment time.");
      if (slot.endsAt.getTime() - slot.startsAt.getTime() < current.service.durationMinutes * 60_000) throw new HttpError(409, "Choose a time long enough for the selected service.");
      const reserved = await tx.appointmentSlot.updateMany({ where: { id: slot.id, bookedCount: { lt: slot.capacity } }, data: { bookedCount: { increment: 1 } } });
      if (!reserved.count) throw new HttpError(409, "That appointment time has just been booked. Refresh the available times.");
      await tx.appointmentSlot.updateMany({ where: { id: current.slotId, bookedCount: { gt: 0 } }, data: { bookedCount: { decrement: 1 } } });
      const result = await tx.appointment.update({ where: { id }, data: { slotId, startsAt: slot.startsAt, endsAt: slot.endsAt } });
      await tx.notification.create({ data: { userId: current.patientId, kind: "appointment", title: "Appointment rescheduled", message: `Booking ${current.bookingReference} has a new time.` } });
      await tx.auditLog.create({ data: { actorId: staff.id, action: "appointment.rescheduled_by_staff", targetType: "Appointment", targetId: id, metadata: { previousStartsAt: current.startsAt.toISOString(), startsAt: slot.startsAt.toISOString() } } });
      return result;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    return NextResponse.json({ appointment: updated });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") return NextResponse.json({ error: "The schedule changed while rescheduling. Refresh the available times and try again." }, { status: 409 });
    return jsonError(error);
  }
}
