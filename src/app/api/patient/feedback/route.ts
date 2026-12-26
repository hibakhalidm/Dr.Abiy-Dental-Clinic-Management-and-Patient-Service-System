import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { HttpError, jsonError, readJson, requireSameOrigin } from "@/lib/http";

export async function GET() {
  try {
    const user = await requireUser(["PATIENT"]);
    const feedback = await prisma.feedback.findMany({ where: { patientId: user.id }, orderBy: { createdAt: "desc" } });
    return NextResponse.json({ feedback });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    requireSameOrigin(request);
    const user = await requireUser(["PATIENT"]);
    const body = await readJson(request);
    const appointmentId = typeof body.appointmentId === "string" ? body.appointmentId : "";
    const rating = Number(body.rating);
    const comment = typeof body.comment === "string" ? body.comment.trim() : "";
    if (!appointmentId || !Number.isInteger(rating) || rating < 1 || rating > 5 || comment.length > 2000) throw new HttpError(400, "Choose an appointment, a rating from 1 to 5, and a comment under 2,000 characters.");
    const appointment = await prisma.appointment.findFirst({ where: { id: appointmentId, patientId: user.id, status: "COMPLETED" }, select: { id: true } });
    if (!appointment) throw new HttpError(403, "Feedback can be submitted only for your completed appointments.");
    const feedback = await prisma.feedback.create({ data: { patientId: user.id, appointmentId, rating, comment } });
    return NextResponse.json({ feedback }, { status: 201 });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return NextResponse.json({ error: "You have already sent feedback for this visit." }, { status: 409 });
    return jsonError(error);
  }
}
