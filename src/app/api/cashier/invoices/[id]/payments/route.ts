import { randomBytes } from "node:crypto";
import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { HttpError, jsonError, readJson, requireSameOrigin } from "@/lib/http";

type Context = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: Context) {
  try {
    requireSameOrigin(request);
    const cashier = await requireUser(["CASHIER", "ADMIN"]);
    const { id } = await context.params;
    const body = await readJson(request);
    const paymentMethod = String(body.paymentMethod);
    const amountCents = Math.round(Number(body.amountBirr) * 100);
    const externalReference = typeof body.externalReference === "string" ? body.externalReference.trim().slice(0, 120) : "";
    if (!["CASH", "BANK"].includes(String(paymentMethod)) || !Number.isSafeInteger(amountCents) || amountCents < 1 || amountCents > 100_000_000) throw new HttpError(400, "Choose cash or bank and enter a valid amount in ETB.");
    const result = await prisma.$transaction(async (tx) => {
      const invoice = await tx.invoice.findUnique({ where: { id } });
      if (!invoice || ["CANCELLED", "PAID"].includes(invoice.status)) throw new HttpError(409, "This invoice is not open for payment.");
      const balance = invoice.totalCents - invoice.paidAmountCents;
      if (amountCents > balance) throw new HttpError(409, "Payment cannot be greater than the outstanding invoice balance.");
      const payment = await tx.payment.create({
        data: {
          appointmentId: invoice.appointmentId,
          invoiceId: invoice.id,
          provider: String(paymentMethod),
          status: "PAID",
          amountCents,
          currency: invoice.currency,
          merchantReference: `MAN${Date.now().toString(36).toUpperCase()}${randomBytes(5).toString("hex").toUpperCase()}`,
          providerReference: externalReference || null,
          verifiedAt: new Date(),
        },
      });
      const paidAmountCents = invoice.paidAmountCents + amountCents;
      const updatedInvoice = await tx.invoice.update({ where: { id }, data: { paidAmountCents, status: paidAmountCents === invoice.totalCents ? "PAID" : "PARTIALLY_PAID" } });
      if (invoice.appointmentId) await tx.appointment.update({ where: { id: invoice.appointmentId }, data: { paymentStatus: paidAmountCents === invoice.totalCents ? "PAID" : "PARTIALLY_PAID" } });
      await tx.notification.create({ data: { userId: invoice.patientId, kind: "payment", title: "Payment recorded", message: `A ${paymentMethod === "CASH" ? "cash" : "bank"} payment was recorded for invoice ${invoice.invoiceNumber}.` } });
      await tx.auditLog.create({ data: { actorId: cashier.id, action: "invoice.manual_payment_recorded", targetType: "Invoice", targetId: invoice.id, metadata: { paymentId: payment.id, amountCents, paymentMethod } } });
      return { payment, invoice: updatedInvoice };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") return NextResponse.json({ error: "The invoice changed during payment entry. Refresh and try again." }, { status: 409 });
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return NextResponse.json({ error: "That external payment reference is already recorded." }, { status: 409 });
    return jsonError(error);
  }
}
