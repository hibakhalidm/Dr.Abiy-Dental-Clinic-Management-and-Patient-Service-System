import { randomBytes } from "node:crypto";
import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { HttpError, jsonError, readJson, requireSameOrigin } from "@/lib/http";

function invoiceReference() {
  return `DABIY-INV-${Date.now().toString(36).toUpperCase()}-${randomBytes(3).toString("hex").toUpperCase()}`;
}

export async function GET() {
  try {
    await requireUser(["CASHIER", "ADMIN"]);
    const invoices = await prisma.invoice.findMany({
      include: {
        patient: { select: { id: true, firstName: true, lastName: true, email: true, phone: true } },
        appointment: { include: { doctor: { select: { firstName: true, lastName: true } }, service: { select: { name: true, nameAmharic: true } } } },
        items: true,
        payments: { orderBy: { createdAt: "desc" } },
      },
      orderBy: { issuedAt: "desc" },
      take: 200,
    });
    const appointments = await prisma.appointment.findMany({
      where: { status: { in: ["CONFIRMED", "COMPLETED"] }, invoice: null },
      include: { patient: { select: { id: true, firstName: true, lastName: true } }, service: true, doctor: { select: { firstName: true, lastName: true } } },
      orderBy: { startsAt: "desc" },
      take: 100,
    });
    const services = await prisma.service.findMany({ where: { active: true }, orderBy: { name: "asc" } });
    const patients = await prisma.user.findMany({ where: { role: "PATIENT", active: true }, select: { id: true, firstName: true, lastName: true, email: true }, orderBy: { lastName: "asc" }, take: 200 });
    return NextResponse.json({ invoices, appointments, services, patients });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    requireSameOrigin(request);
    const cashier = await requireUser(["CASHIER", "ADMIN"]);
    const body = await readJson(request);
    const appointmentId = typeof body.appointmentId === "string" ? body.appointmentId : "";
    const patientId = typeof body.patientId === "string" ? body.patientId : "";
    if (!appointmentId && !patientId) throw new HttpError(400, "Choose an appointment or patient.");
    if (!Array.isArray(body.items) || !body.items.length || body.items.length > 10) throw new HttpError(400, "Add between one and ten invoice items.");
    const items = body.items.map((raw) => {
      if (!raw || typeof raw !== "object") throw new HttpError(400, "Enter valid invoice items.");
      const item = raw as Record<string, unknown>;
      const serviceId = typeof item.serviceId === "string" ? item.serviceId : "";
      const description = typeof item.description === "string" ? item.description.trim() : "";
      const quantity = Number(item.quantity ?? 1);
      const priceBirr = Number(item.priceBirr);
      if (!Number.isInteger(quantity) || quantity < 1 || quantity > 50 || (!serviceId && (description.length < 2 || description.length > 160 || !Number.isFinite(priceBirr) || priceBirr < 0 || priceBirr > 1_000_000))) throw new HttpError(400, "Enter a valid invoice item, quantity, and price.");
      return { serviceId, description, quantity, priceBirr };
    });
    const invoice = await prisma.$transaction(async (tx) => {
      const appointment = appointmentId ? await tx.appointment.findUnique({ where: { id: appointmentId }, include: { service: true } }) : null;
      if (appointmentId && (!appointment || ["CANCELLED", "NO_SHOW"].includes(appointment.status))) throw new HttpError(404, "Choose an active appointment.");
      const resolvedPatientId = appointment?.patientId || patientId;
      const patient = await tx.user.findFirst({ where: { id: resolvedPatientId, role: "PATIENT", active: true }, select: { id: true } });
      if (!patient) throw new HttpError(404, "Choose an active patient account.");
      const resolvedItems = [];
      for (const input of items) {
        if (input.serviceId) {
          const service = await tx.service.findFirst({ where: { id: input.serviceId, active: true } });
          if (!service) throw new HttpError(400, "Choose a currently active clinic service.");
          resolvedItems.push({ serviceId: service.id, description: service.name, descriptionAmharic: service.nameAmharic, quantity: input.quantity, unitPriceCents: service.priceCents, lineTotalCents: service.priceCents * input.quantity });
        } else {
          const unitPriceCents = Math.round(input.priceBirr * 100);
          resolvedItems.push({ serviceId: null, description: input.description, descriptionAmharic: null, quantity: input.quantity, unitPriceCents, lineTotalCents: unitPriceCents * input.quantity });
        }
      }
      if (appointment && !resolvedItems.length) resolvedItems.push({ serviceId: appointment.serviceId, description: appointment.service.name, descriptionAmharic: appointment.service.nameAmharic, quantity: 1, unitPriceCents: appointment.service.priceCents, lineTotalCents: appointment.service.priceCents });
      const totalCents = resolvedItems.reduce((sum, item) => sum + item.lineTotalCents, 0);
      if (!Number.isSafeInteger(totalCents) || totalCents < 0 || totalCents > 100_000_000) throw new HttpError(400, "Invoice total is outside the permitted range.");
      const created = await tx.invoice.create({
        data: {
          invoiceNumber: invoiceReference(), patientId: patient.id, appointmentId: appointment?.id || null, createdById: cashier.id,
          totalCents, currency: "ETB", status: "UNPAID", note: typeof body.note === "string" ? body.note.trim().slice(0, 500) : null,
          items: { create: resolvedItems },
        },
        include: { items: true, patient: { select: { firstName: true, lastName: true } } },
      });
      await tx.auditLog.create({ data: { actorId: cashier.id, action: "invoice.created", targetType: "Invoice", targetId: created.id, metadata: { totalCents, itemCount: resolvedItems.length } } });
      return created;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    return NextResponse.json({ invoice }, { status: 201 });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return NextResponse.json({ error: "An invoice already exists for that appointment." }, { status: 409 });
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") return NextResponse.json({ error: "The invoice changed during creation. Try again." }, { status: 409 });
    return jsonError(error);
  }
}
