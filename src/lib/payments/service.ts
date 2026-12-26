import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { PaymentStatus, Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { HttpError } from "@/lib/http";
import { chapaProvider } from "@/lib/payments/chapa";
import type { InitializedPayment } from "@/lib/payments/types";

export function verifiedPaymentMatches(expected: { amountCents: number; currency: string; merchantReference: string }, data: Record<string, unknown>) {
  return data.merchant_reference === expected.merchantReference
    && Number(data.amount) === expected.amountCents
    && data.currency === expected.currency;
}

export function getPaymentProvider(provider: string) {
  if (provider === "CHAPA") return chapaProvider;
  throw new HttpError(400, "This payment provider is not supported.");
}

export function paymentReturnToken(reference: string) {
  const secret = process.env.CHAPA_SECRET_KEY;
  if (!secret) throw new HttpError(503, "Chapa is not configured.");
  return createHmac("sha256", secret).update("drabiy-payment-return-v1:" + reference).digest("hex");
}

export function validPaymentReturnToken(reference: string, token: string | null) {
  if (!process.env.CHAPA_SECRET_KEY || !token || !/^[a-f0-9]{64}$/.test(token)) return false;
  return timingSafeEqual(Buffer.from(paymentReturnToken(reference), "hex"), Buffer.from(token, "hex"));
}

export async function initializeStoredPayment(paymentId: string): Promise<InitializedPayment> {
  const payment = await prisma.payment.findUnique({
    where: { id: paymentId },
    include: {
      appointment: { include: { patient: { include: { patient: true } }, doctor: true, service: true } },
      invoice: { include: { patient: { include: { patient: true } } } },
    },
  });
  if (!payment) throw new HttpError(404, "Payment was not found.");
  if (payment.status !== "PENDING") throw new HttpError(409, "This payment is no longer pending.");
  if (!payment.appointment && !payment.invoice) throw new HttpError(409, "This payment is not attached to an appointment or invoice.");
  if (payment.appointment?.status === "PENDING_PAYMENT" && (!payment.appointment.reservationExpiresAt || payment.appointment.reservationExpiresAt <= new Date())) throw new HttpError(409, "The appointment payment hold has ended. Choose another appointment time.");
  if (payment.appointment && ["CANCELLED", "NO_SHOW"].includes(payment.appointment.status)) throw new HttpError(409, "This appointment is closed and cannot accept payment.");
  if (payment.invoice && (payment.invoice.status === "PAID" || payment.invoice.status === "CANCELLED" || payment.amountCents > payment.invoice.totalCents - payment.invoice.paidAmountCents)) throw new HttpError(409, "This invoice no longer has this amount outstanding.");
  if (payment.checkoutUrl) return { checkoutUrl: payment.checkoutUrl, providerReference: payment.providerReference };
  const customer = payment.appointment?.patient ?? payment.invoice?.patient;
  if (!customer) throw new HttpError(409, "The payment customer is unavailable.");
  const result = await getPaymentProvider(payment.provider).initializePayment({
    amountCents: payment.amountCents,
    merchantReference: payment.merchantReference,
    customer: {
      firstName: customer.firstName,
      lastName: customer.lastName,
      email: customer.email,
      phoneNumber: customer.phone || customer.patient?.walkInPhone,
    },
    returnUrl: (() => {
      const appUrl = process.env.APP_URL || "http://localhost:3000";
      const returnUrl = new URL(process.env.CHAPA_RETURN_URL || "/payment/return", appUrl);
      returnUrl.searchParams.set("reference", payment.merchantReference);
      returnUrl.searchParams.set("token", paymentReturnToken(payment.merchantReference));
      return returnUrl.toString();
    })(),
    description: payment.appointment
      ? `${payment.appointment.service.name} appointment with Dr. ${payment.appointment.doctor.firstName} ${payment.appointment.doctor.lastName}`
      : `Dental clinic invoice ${payment.invoice?.invoiceNumber}`,
  });
  await prisma.payment.update({ where: { id: payment.id }, data: { checkoutUrl: result.checkoutUrl, providerReference: result.providerReference } });
  return result;
}

export async function verifyStoredPayment(reference: string, patientId?: string) {
  const payment = await prisma.payment.findFirst({
    where: {
      AND: [
        { OR: [{ merchantReference: reference }, { providerReference: reference }] },
        ...(patientId ? [{ OR: [{ appointment: { patientId } }, { invoice: { patientId } }] }] : []),
      ],
    },
    include: { appointment: true, invoice: true },
  });
  if (!payment) throw new HttpError(404, "Payment was not found.");
  if (payment.status === "PAID") return payment;
  if (payment.provider !== "CHAPA") throw new HttpError(400, "Only hosted checkout payments can be verified with Chapa.");
  const response = await getPaymentProvider(payment.provider).verifyPayment(payment.providerReference || payment.merchantReference) as Record<string, unknown>;
  const data = response.data as Record<string, unknown> | undefined;
  if (!data) throw new HttpError(502, "Chapa returned an invalid verification response.");
  const matches = verifiedPaymentMatches(payment, data);
  if (!matches) throw new HttpError(409, "Verified payment details do not match the appointment record.");
  if (data.status === "SUCCESS" && matches) {
    await prisma.$transaction(async (tx) => {
      const current = await tx.payment.findUnique({ where: { id: payment.id } });
      if (!current || current.status === "PAID") return;
      await tx.payment.update({ where: { id: current.id }, data: { status: "PAID", verifiedAt: new Date() } });
      let invoicePatientId: string | null = null;
      let invoiceStatus: "PAID" | "PARTIALLY_PAID" | null = null;
      if (current.invoiceId) {
        const invoice = await tx.invoice.findUniqueOrThrow({ where: { id: current.invoiceId } });
        invoicePatientId = invoice.patientId;
        const paidAmountCents = Math.min(invoice.totalCents, invoice.paidAmountCents + current.amountCents);
        invoiceStatus = paidAmountCents >= invoice.totalCents ? "PAID" : "PARTIALLY_PAID";
        await tx.invoice.update({ where: { id: invoice.id }, data: { paidAmountCents, status: invoiceStatus } });
      }
      if (current.appointmentId) {
        const appointment = await tx.appointment.findUniqueOrThrow({ where: { id: current.appointmentId }, include: { doctor: true } });
        const reservationValid = appointment.status === "PENDING_PAYMENT" && appointment.reservationExpiresAt && appointment.reservationExpiresAt > new Date();
        if (reservationValid) {
          await tx.appointment.update({ where: { id: appointment.id }, data: { status: "CONFIRMED", paymentStatus: "PAID", reservationExpiresAt: null } });
          await tx.notification.create({ data: { userId: appointment.patientId, kind: "appointment", title: "Payment confirmed", message: `Your appointment with Dr. ${appointment.doctor.firstName} ${appointment.doctor.lastName} is confirmed.` } });
        } else if (appointment.status === "PENDING_PAYMENT") {
            await tx.appointment.update({ where: { id: appointment.id }, data: { status: "CANCELLED", paymentStatus: "PAID", cancelledAt: new Date(), reservationExpiresAt: null } });
            await tx.appointmentSlot.updateMany({ where: { id: appointment.slotId, bookedCount: { gt: 0 } }, data: { bookedCount: { decrement: 1 } } });
          await tx.notification.create({ data: { userId: appointment.patientId, kind: "payment", title: "Payment verified", message: "Payment was received after the appointment hold ended. Please contact clinic reception to review your booking." } });
        } else {
          if (invoiceStatus) await tx.appointment.update({ where: { id: appointment.id }, data: { paymentStatus: invoiceStatus } });
          await tx.notification.create({ data: { userId: appointment.patientId, kind: "payment", title: "Invoice payment verified", message: `Payment for invoice ${current.invoiceId || current.merchantReference} was verified.` } });
        }
      } else if (invoicePatientId) {
        const invoice = await tx.invoice.findUniqueOrThrow({ where: { id: current.invoiceId! }, select: { invoiceNumber: true } });
        await tx.notification.create({ data: { userId: invoicePatientId, kind: "payment", title: "Invoice payment verified", message: `Payment for invoice ${invoice.invoiceNumber} was verified.` } });
      }
      await tx.auditLog.create({ data: { action: "payment.verified", targetType: "Payment", targetId: current.id, metadata: { merchantReference: current.merchantReference } } });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    return prisma.payment.findUniqueOrThrow({ where: { id: payment.id } });
  }
  if (data.status === "FAILED" || data.status === "CANCELLED") {
    const status: PaymentStatus = data.status === "FAILED" ? "FAILED" : "CANCELLED";
    await prisma.$transaction(async (tx) => {
      const current = await tx.payment.findUnique({ where: { id: payment.id } });
      if (!current || current.status === "PAID") return;
      await tx.payment.update({ where: { id: current.id }, data: { status } });
      if (current.appointmentId) {
        const appointment = await tx.appointment.findUnique({ where: { id: current.appointmentId }, select: { slotId: true } });
        const changed = await tx.appointment.updateMany({ where: { id: current.appointmentId, status: "PENDING_PAYMENT" }, data: { status: "CANCELLED", paymentStatus: status, cancelledAt: new Date(), reservationExpiresAt: null } });
        if (changed.count && appointment) await tx.appointmentSlot.updateMany({ where: { id: appointment.slotId, bookedCount: { gt: 0 } }, data: { bookedCount: { decrement: 1 } } });
      }
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  }
  return prisma.payment.findUniqueOrThrow({ where: { id: payment.id } });
}

export function validChapaSignature(rawBody: Buffer, supplied: string | null) {
  const secret = process.env.CHAPA_WEBHOOK_SECRET;
  if (!secret || !supplied || !/^[a-f0-9]{64}$/i.test(supplied)) return false;
  const expected = createHmac("sha256", secret).update(rawBody).digest();
  const received = Buffer.from(supplied, "hex");
  return received.length === expected.length && timingSafeEqual(received, expected);
}

export async function processChapaWebhook(rawBody: Buffer) {
  let payload: Record<string, unknown>;
  try {
    payload = JSON.parse(rawBody.toString("utf8"));
  } catch {
    throw new HttpError(400, "Invalid webhook payload.");
  }
  if (payload.webhook_type !== "payment" || typeof payload.merchant_reference !== "string") return { received: true, ignored: true };
  const payment = await prisma.payment.findUnique({ where: { merchantReference: payload.merchant_reference } });
  if (!payment) return { received: true, ignored: true };
  const deliveryHash = createHash("sha256").update(rawBody).digest("hex");
  const eventType = typeof payload.event === "string" ? payload.event : "payment.unknown";
  try {
    await prisma.paymentEvent.create({ data: { paymentId: payment.id, provider: "CHAPA", eventType, deliveryHash, rawPayload: payload as Prisma.InputJsonValue } });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return { received: true, duplicate: true };
    throw error;
  }
  await verifyStoredPayment(payment.merchantReference);
  await prisma.paymentEvent.update({ where: { deliveryHash }, data: { processedAt: new Date() } });
  return { received: true, processed: true };
}
