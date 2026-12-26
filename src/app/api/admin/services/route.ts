import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { HttpError, jsonError, readJson, requireSameOrigin } from "@/lib/http";

export async function GET() {
  try {
    await requireUser(["ADMIN"]);
    const services = await prisma.service.findMany({ orderBy: { name: "asc" } });
    return NextResponse.json({ services });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    requireSameOrigin(request);
    const admin = await requireUser(["ADMIN"]);
    const body = await readJson(request);
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const nameAmharic = typeof body.nameAmharic === "string" ? body.nameAmharic.trim() : "";
    const description = typeof body.description === "string" ? body.description.trim() : "";
    const descriptionAmharic = typeof body.descriptionAmharic === "string" ? body.descriptionAmharic.trim() : "";
    const priceBirr = Number(body.priceBirr);
    const durationMinutes = Number(body.durationMinutes);
    if (name.length < 3 || name.length > 100 || nameAmharic.length > 100 || description.length < 8 || description.length > 600 || descriptionAmharic.length > 600 || !Number.isFinite(priceBirr) || priceBirr < 0 || priceBirr > 1_000_000 || !Number.isInteger(durationMinutes) || durationMinutes < 10 || durationMinutes > 240) {
      throw new HttpError(400, "Enter a service name, description, ETB price, and duration between 10 and 240 minutes.");
    }
    const service = await prisma.service.create({ data: { name, nameAmharic: nameAmharic || null, description, descriptionAmharic: descriptionAmharic || null, priceCents: Math.round(priceBirr * 100), durationMinutes, demoRecord: false } });
    await prisma.auditLog.create({ data: { actorId: admin.id, action: "service.created", targetType: "Service", targetId: service.id } });
    return NextResponse.json({ service }, { status: 201 });
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "P2002") return NextResponse.json({ error: "A service with that name already exists." }, { status: 409 });
    return jsonError(error);
  }
}
