import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { jsonError } from "@/lib/http";

export async function GET() {
  try {
    const user = await requireUser(["PATIENT"]);
    const invoices = await prisma.invoice.findMany({ where: { patientId: user.id }, include: { items: true, payments: { orderBy: { createdAt: "desc" } } }, orderBy: { issuedAt: "desc" } });
    return NextResponse.json({ invoices });
  } catch (error) {
    return jsonError(error);
  }
}
