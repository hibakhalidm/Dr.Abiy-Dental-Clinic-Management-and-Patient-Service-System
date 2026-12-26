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
    if (id === admin.id && (body.active === false || (body.role && body.role !== "ADMIN"))) throw new HttpError(409, "Keep your current administrator account active.");
    const data: { active?: boolean; role?: "PATIENT" | "ADMIN" | "RECEPTIONIST" | "DENTIST" | "CASHIER" } = {};
    if (typeof body.active === "boolean") data.active = body.active;
    if (["PATIENT", "ADMIN", "RECEPTIONIST", "DENTIST", "CASHIER"].includes(String(body.role))) data.role = body.role as "PATIENT" | "ADMIN" | "RECEPTIONIST" | "DENTIST" | "CASHIER";
    if (!Object.keys(data).length) throw new HttpError(400, "Choose a valid account change.");
    if (data.role === "DENTIST") {
      const linked = await prisma.doctor.findUnique({ where: { userId: id }, select: { id: true } });
      if (!linked) throw new HttpError(409, "Link a dentist profile before assigning the dentist role.");
    }
    const user = await prisma.$transaction(async (tx) => {
      const updated = await tx.user.update({ where: { id }, data, select: { id: true, firstName: true, lastName: true, email: true, role: true, active: true } });
      if (data.role && data.role !== "DENTIST") await tx.doctor.updateMany({ where: { userId: id }, data: { userId: null } });
      return updated;
    });
    await prisma.auditLog.create({ data: { actorId: admin.id, action: "user.updated", targetType: "User", targetId: user.id, metadata: data } });
    return NextResponse.json({ user });
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "P2025") return NextResponse.json({ error: "Account was not found." }, { status: 404 });
    return jsonError(error);
  }
}
