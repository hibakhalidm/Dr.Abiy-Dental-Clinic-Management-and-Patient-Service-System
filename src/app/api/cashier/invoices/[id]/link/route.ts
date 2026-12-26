import { randomBytes } from "node:crypto";
import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { HttpError, jsonError, readJson, requireSameOrigin } from "@/lib/http";
import { initializeStoredPayment } from "@/lib/payments/service";

type Context = { params: Promise<{ id: string }> };

function paymentReference() {
  return `DA${Date.now().toString(36).toUpperCase()}${randomBytes(4).toString("hex").toUpperCase()}`.slice(0, 20);
}

export async function POST(request: Request, context: Context) {
  try {
    requireSameOrigin(request);
    const cashier = await requireUser(["CASHIER", "ADMIN"]);
    if (!process.env.CHAPA_SECRET_KEY) throw new HttpError(503, "A Chapa server key is required to generate a hosted payment link.");
    const { id } = await context.params;
    const body = await readJson(request);
    const existing = await prisma.invoice.findUnique({ where: { id }, include: { payments: { where: { status: "PENDING", provider: "CHAPA" }, orderBy: { createdAt: "desc" }, take: 1 } } });
    if (!existing) throw new HttpError(404, "Invoice was not found.");
    if (["PAID", "CANCELLED"].includes(existing.status)) throw new HttpError(409, "This invoice is not open for payment.");
    const balance = existing.totalCents - existing.paidAmountCents;
    const requestedAmount = body.amountBirr === undefined ? balance : Math.round(Number(body.amountBirr) * 100);
    if (!Number.isSafeInteger(requestedAmount) || requestedAmount < 100 || requestedAmount > balance) throw new HttpError(400, "Enter an amount from 1 ETB up to the current invoice balance.");
    let payment = existing.payments[0];
    if (payment && payment.amountCents !== requestedAmount) throw new HttpError(409, "A different payment link is already pending for this invoice.");
    if (!payment) {
      payment = await prisma.$transaction(async (tx) => {
        const invoice = await tx.invoice.findUniqueOrThrow({ where: { id } });
        const pending = await tx.payment.findFirst({ where: { invoiceId: id, provider: "CHAPA", status: "PENDING" } });
        if (pending) {
          if (pending.amountCents !== requestedAmount) throw new HttpError(409, "A different payment link is already pending for this invoice.");
          return pending;
        }
        const currentBalance = invoice.totalCents - invoice.paidAmountCents;
        if (invoice.status === "PAID" || invoice.status === "CANCELLED" || requestedAmount > currentBalance) throw new HttpError(409, "This invoice balance changed. Refresh and try again.");
        const created = await tx.payment.create({
          data: {
            appointmentId: invoice.appointmentId,
            invoiceId: invoice.id,
            amountCents: requestedAmount,
            currency: invoice.currency,
            merchantReference: paymentReference(),
            provider: "CHAPA",
          },
        });
        await tx.auditLog.create({ data: { actorId: cashier.id, action: "invoice.payment_link_created", targetType: "Invoice", targetId: invoice.id } });
        return created;
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    }
    try {
      const initialized = await initializeStoredPayment(payment.id);
      return NextResponse.json({ payment: { id: payment.id, merchantReference: payment.merchantReference, checkoutUrl: initialized.checkoutUrl, amountCents: payment.amountCents } });
    } catch (error) {
      console.warn("Chapa invoice checkout initialization did not complete", error);
      return NextResponse.json({ payment, checkoutPending: true }, { status: 202 });
    }
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") return NextResponse.json({ error: "Another payment link was created during this request. Refresh and try again." }, { status: 409 });
    return jsonError(error);
  }
}
