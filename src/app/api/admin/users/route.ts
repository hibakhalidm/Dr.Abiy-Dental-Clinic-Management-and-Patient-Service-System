import { randomBytes } from "node:crypto";
import type { Role } from "@prisma/client";
import { NextResponse } from "next/server";
import { hashPassword, requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { HttpError, jsonError, readJson, requireSameOrigin } from "@/lib/http";

export async function GET() {
  try {
    await requireUser(["ADMIN"]);
    const users = await prisma.user.findMany({ select: { id: true, firstName: true, lastName: true, email: true, phone: true, role: true, active: true, createdAt: true, staff: { select: { employeeId: true, title: true } }, dentist: { select: { id: true, specialty: true } } }, orderBy: [{ role: "asc" }, { lastName: "asc" }], take: 200 });
    return NextResponse.json({ users });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    requireSameOrigin(request);
    const admin = await requireUser(["ADMIN"]);
    const body = await readJson(request);
    const firstName = typeof body.firstName === "string" ? body.firstName.trim() : "";
    const lastName = typeof body.lastName === "string" ? body.lastName.trim() : "";
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const phone = typeof body.phone === "string" ? body.phone.trim() : "";
    const role = body.role;
    const doctorId = typeof body.doctorId === "string" ? body.doctorId : "";
    const password = typeof body.password === "string" && body.password ? body.password : `DABIY-${randomBytes(8).toString("hex")}`;
    if (firstName.length < 2 || lastName.length < 2 || !/^\S+@\S+\.\S+$/.test(email) || !["ADMIN", "RECEPTIONIST", "DENTIST", "CASHIER"].includes(String(role)) || password.length < 10 || (role === "DENTIST" && !doctorId)) throw new HttpError(400, "Enter valid staff details, choose a role, and link a dentist profile for dentist accounts.");
    const passwordHash = await hashPassword(password);
    const user = await prisma.$transaction(async (tx) => {
      if (role === "DENTIST") {
        const doctor = await tx.doctor.findUnique({ where: { id: doctorId }, select: { userId: true, active: true } });
        if (!doctor?.active || doctor.userId) throw new HttpError(409, "Choose an active dentist profile that is not linked to another account.");
      }
      const created = await tx.user.create({
        data: {
          firstName, lastName, email, phone: phone ? phone.replace(/[\s-]/g, "") : null, role: role as Role, passwordHash,
          staff: { create: { employeeId: `DABIY-${randomBytes(4).toString("hex").toUpperCase()}`, title: role === "ADMIN" ? "Clinic administrator" : role === "DENTIST" ? "Dental professional" : role === "CASHIER" ? "Billing staff" : "Receptionist" } },
        },
        select: { id: true, firstName: true, lastName: true, email: true, phone: true, role: true, active: true },
      });
      if (role === "DENTIST") await tx.doctor.update({ where: { id: doctorId }, data: { userId: created.id } });
      return created;
    });
    await prisma.auditLog.create({ data: { actorId: admin.id, action: "staff.created", targetType: "User", targetId: user.id, metadata: { role: String(role) } } });
    return NextResponse.json({ user, temporaryPassword: body.password ? null : password }, { status: 201 });
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "P2002") return NextResponse.json({ error: "An account with that email or phone already exists." }, { status: 409 });
    return jsonError(error);
  }
}
