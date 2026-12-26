import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { jsonError } from "@/lib/http";
import { localTimeToUtc } from "@/lib/time";

export async function GET(request: Request) {
  try {
    await requireUser(["ADMIN"]);
    const period = new URL(request.url).searchParams.get("period") || "today";
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Addis_Ababa" }).format(new Date());
    const todayStart = localTimeToUtc(today, "00:00");
    const start = period === "month" ? localTimeToUtc(`${today.slice(0, 7)}-01`, "00:00") : period === "week" ? new Date(todayStart.getTime() - 6 * 86_400_000) : todayStart;
    const end = new Date(todayStart.getTime() + 86_400_000);
    const range = { startsAt: { gte: start, lt: end } };
    const dateRange = { gte: start, lt: end };
    const [
      appointmentCount, pending, confirmed, completed, cancelled, noShow, dentistCount, serviceCount, patientCount,
      recentAppointments, payments, revenue, invoiceCount, paidInvoiceCount, unpaidInvoiceCount, feedbackCount, byService,
    ] = await Promise.all([
      prisma.appointment.count({ where: range }),
      prisma.appointment.count({ where: { ...range, status: "PENDING" } }),
      prisma.appointment.count({ where: { ...range, status: "CONFIRMED" } }),
      prisma.appointment.count({ where: { ...range, status: "COMPLETED" } }),
      prisma.appointment.count({ where: { ...range, status: "CANCELLED" } }),
      prisma.appointment.count({ where: { ...range, status: "NO_SHOW" } }),
      prisma.doctor.count({ where: { active: true } }),
      prisma.service.count({ where: { active: true } }),
      prisma.user.count({ where: { role: "PATIENT", active: true } }),
      prisma.appointment.findMany({ where: range, include: { doctor: true, service: true, patient: { select: { id: true, firstName: true, lastName: true } }, queueEntry: true }, orderBy: { startsAt: "asc" }, take: 12 }),
      prisma.payment.findMany({ where: { createdAt: dateRange }, include: { invoice: { include: { patient: { select: { firstName: true, lastName: true } } } }, appointment: { include: { patient: { select: { firstName: true, lastName: true } }, doctor: { select: { firstName: true, lastName: true } } } } }, orderBy: { createdAt: "desc" }, take: 20 }),
      prisma.payment.aggregate({ where: { createdAt: dateRange, status: "PAID" }, _sum: { amountCents: true } }),
      prisma.invoice.count({ where: { issuedAt: dateRange } }),
      prisma.invoice.count({ where: { issuedAt: dateRange, status: "PAID" } }),
      prisma.invoice.count({ where: { issuedAt: dateRange, status: { in: ["UNPAID", "PARTIALLY_PAID"] } } }),
      prisma.feedback.count({ where: { status: "PENDING" } }),
      prisma.appointment.groupBy({ by: ["serviceId"], where: range, _count: { _all: true } }),
    ]);
    const serviceIds = byService.map((item) => item.serviceId);
    const services = serviceIds.length ? await prisma.service.findMany({ where: { id: { in: serviceIds } }, select: { id: true, name: true, nameAmharic: true } }) : [];
    const serviceNames = new Map(services.map((service) => [service.id, service]));
    const serviceStatistics = byService.map((item) => ({ serviceId: item.serviceId, serviceName: serviceNames.get(item.serviceId)?.name || "Archived service", serviceNameAmharic: serviceNames.get(item.serviceId)?.nameAmharic || null, count: item._count._all })).sort((a, b) => b.count - a.count);
    return NextResponse.json({
      period, appointmentCount, pending, confirmed, completed, cancelled, noShow, dentistCount, serviceCount, patientCount,
      recentAppointments, payments, revenueCents: revenue._sum.amountCents || 0, invoiceCount, paidInvoiceCount, unpaidInvoiceCount, feedbackCount, serviceStatistics,
    });
  } catch (error) {
    return jsonError(error);
  }
}
