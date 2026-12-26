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
    const data: Record<string, unknown> = {};
    if (typeof body.active === "boolean") data.active = body.active;
    if (typeof body.firstName === "string" && body.firstName.trim().length >= 2) data.firstName = body.firstName.trim();
    if (typeof body.lastName === "string" && body.lastName.trim().length >= 2) data.lastName = body.lastName.trim();
    if (typeof body.specialty === "string" && body.specialty.trim().length >= 2) data.specialty = body.specialty.trim();
    if (typeof body.phone === "string") {
      const phone = body.phone.trim().replace(/[\s-]/g, "");
      if (phone && !/^\+?[0-9]{9,16}$/.test(phone)) throw new HttpError(400, "Enter a valid dentist phone number.");
      data.phone = phone || null;
    }
    if (typeof body.imageUrl === "string") {
      const imageUrl = body.imageUrl.trim();
      if (imageUrl && !/^https:\/\//i.test(imageUrl)) throw new HttpError(400, "Profile images must use an HTTPS URL.");
      data.imageUrl = imageUrl || null;
    }
    if (typeof body.bio === "string") data.bio = body.bio.trim().slice(0, 500);
    if (typeof body.departmentId === "string") data.departmentId = body.departmentId;
    if (body.feeInBirr !== undefined) {
      const fee = Number(body.feeInBirr);
      if (!Number.isFinite(fee) || fee < 0 || fee > 100_000) throw new HttpError(400, "Enter a valid fee in birr.");
      data.consultationFeeCents = Math.round(fee * 100);
    }
    if (!Object.keys(data).length) throw new HttpError(400, "There are no valid doctor changes to save.");
    if (data.firstName !== undefined || data.lastName !== undefined || data.specialty !== undefined || data.phone !== undefined || data.imageUrl !== undefined || data.bio !== undefined || data.departmentId !== undefined) data.demoRecord = false;
    const doctor = await prisma.doctor.update({ where: { id }, data });
    await prisma.auditLog.create({ data: { actorId: admin.id, action: "doctor.updated", targetType: "Doctor", targetId: doctor.id } });
    return NextResponse.json({ doctor });
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "P2025") return NextResponse.json({ error: "Doctor was not found." }, { status: 404 });
    return jsonError(error);
  }
}
