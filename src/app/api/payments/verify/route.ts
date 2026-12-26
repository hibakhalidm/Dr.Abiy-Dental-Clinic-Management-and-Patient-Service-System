import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { jsonError, HttpError } from "@/lib/http";
import { validPaymentReturnToken, verifyStoredPayment } from "@/lib/payments/service";

export async function GET(request: Request) {
  try {
    const params = new URL(request.url).searchParams;
    const reference = params.get("reference");
    if (!reference || reference.length > 100) throw new HttpError(400, "Payment reference is required.");
    const authorizedReturn = validPaymentReturnToken(reference, params.get("token"));
    const user = authorizedReturn ? null : await getSessionUser();
    if (!authorizedReturn && (!user || !["PATIENT", "CASHIER", "ADMIN"].includes(user.role))) throw new HttpError(401, "Please sign in to continue.");
    const payment = await verifyStoredPayment(reference, user?.role === "PATIENT" ? user.id : undefined);
    const appointment = payment.appointmentId ? await prisma.appointment.findUnique({ where: { id: payment.appointmentId }, select: { status: true } }) : null;
    const invoice = payment.invoiceId ? await prisma.invoice.findUnique({ where: { id: payment.invoiceId }, select: { status: true } }) : null;
    return NextResponse.json({ payment: { id: payment.id, status: payment.status, appointmentStatus: appointment?.status, invoiceStatus: invoice?.status, currency: payment.currency, amountCents: payment.amountCents, merchantReference: payment.merchantReference } });
  } catch (error) {
    return jsonError(error);
  }
}
