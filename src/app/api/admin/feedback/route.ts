import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { jsonError } from "@/lib/http";

export async function GET() {
  try {
    await requireUser(["ADMIN"]);
    const feedback = await prisma.feedback.findMany({ include: { patient: { select: { firstName: true, lastName: true } }, appointment: { include: { service: { select: { name: true, nameAmharic: true } } } } }, orderBy: { createdAt: "desc" } });
    return NextResponse.json({ feedback });
  } catch (error) {
    return jsonError(error);
  }
}
