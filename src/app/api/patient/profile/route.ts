import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { HttpError, jsonError, readJson, requireSameOrigin } from "@/lib/http";

export async function GET() {
  try {
    const user = await requireUser(["PATIENT"]);
    const profile = await prisma.patientProfile.findUnique({ where: { userId: user.id } });
    return NextResponse.json({ user, profile });
  } catch (error) {
    return jsonError(error);
  }
}

export async function PATCH(request: Request) {
  try {
    requireSameOrigin(request);
    const user = await requireUser(["PATIENT"]);
    const body = await readJson(request);
    const firstName = typeof body.firstName === "string" ? body.firstName.trim() : "";
    const lastName = typeof body.lastName === "string" ? body.lastName.trim() : "";
    const phone = typeof body.phone === "string" ? body.phone.trim() : "";
    const address = typeof body.address === "string" ? body.address.trim().slice(0, 240) : "";
    const dateOfBirthText = typeof body.dateOfBirth === "string" ? body.dateOfBirth.trim() : "";
    const gender = typeof body.gender === "string" ? body.gender.trim() : "";
    const emergencyContact = typeof body.emergencyContact === "string" ? body.emergencyContact.trim().slice(0, 120) : "";
    if (firstName.length < 2 || firstName.length > 60 || lastName.length < 2 || lastName.length > 60) throw new HttpError(400, "Enter your first and last name.");
    if (phone && !/^\+?[0-9\s-]{9,20}$/.test(phone)) throw new HttpError(400, "Enter a valid phone number.");
    let dateOfBirth: Date | null = null;
    if (dateOfBirthText) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dateOfBirthText)) throw new HttpError(400, "Enter a valid date of birth.");
      dateOfBirth = new Date(`${dateOfBirthText}T00:00:00.000Z`);
      if (Number.isNaN(dateOfBirth.getTime()) || dateOfBirth > new Date()) throw new HttpError(400, "Date of birth cannot be in the future.");
    }
    if (gender && !["FEMALE", "MALE", "NON_BINARY", "PREFER_NOT_TO_SAY"].includes(gender)) throw new HttpError(400, "Choose a valid optional gender value.");
    if (emergencyContact && !/^\+?[0-9\s()-]{9,30}$/.test(emergencyContact)) throw new HttpError(400, "Enter a valid emergency contact number.");
    const updated = await prisma.$transaction(async (tx) => {
      const userRow = await tx.user.update({ where: { id: user.id }, data: { firstName, lastName, phone: phone ? phone.replace(/[\s-]/g, "") : null }, select: { id: true, email: true, phone: true, firstName: true, lastName: true, role: true } });
      const profile = await tx.patientProfile.upsert({ where: { userId: user.id }, create: { userId: user.id, address: address || null, dateOfBirth, gender: gender || null, emergencyContact: emergencyContact || null }, update: { address: address || null, dateOfBirth, gender: gender || null, emergencyContact: emergencyContact || null } });
      return { user: userRow, profile };
    });
    return NextResponse.json(updated);
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "P2002") return NextResponse.json({ error: "That phone number is already linked to another account." }, { status: 409 });
    return jsonError(error);
  }
}
