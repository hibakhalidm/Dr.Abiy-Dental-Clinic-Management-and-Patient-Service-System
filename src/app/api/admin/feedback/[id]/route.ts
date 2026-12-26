import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { HttpError, jsonError, readJson, requireSameOrigin } from "@/lib/http";

type Context = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: Context) {
  try {
    requireSameOrigin(request);
    const admin = await requireUser(["ADMIN"]);
    const { id } = await context.params;
    const body = await readJson(request);
    const status = body.status;
    if (!["PENDING", "REVIEWED", "ARCHIVED"].includes(String(status))) throw new HttpError(400, "Choose a valid feedback status.");
    const feedback = await prisma.feedback.update({ where: { id }, data: { status: String(status), reviewedAt: status === "PENDING" ? null : new Date() } });
    await prisma.auditLog.create({ data: { actorId: admin.id, action: "feedback.reviewed", targetType: "Feedback", targetId: id, metadata: { status: String(status) } } });
    return NextResponse.json({ feedback });
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "P2025") return NextResponse.json({ error: "Feedback was not found." }, { status: 404 });
    return jsonError(error);
  }
}
