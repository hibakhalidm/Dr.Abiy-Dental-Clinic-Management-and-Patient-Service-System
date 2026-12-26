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
    const data: { name?: string; nameAmharic?: string | null; description?: string; descriptionAmharic?: string | null; priceCents?: number; durationMinutes?: number; active?: boolean; demoRecord?: boolean } = {};
    if (typeof body.name === "string") {
      const name = body.name.trim();
      if (name.length < 3 || name.length > 100) throw new HttpError(400, "Enter a valid service name.");
      data.name = name;
    }
    if (typeof body.nameAmharic === "string") {
      const nameAmharic = body.nameAmharic.trim();
      if (nameAmharic.length > 100) throw new HttpError(400, "Amharic service names can be up to 100 characters.");
      data.nameAmharic = nameAmharic || null;
    }
    if (typeof body.description === "string") {
      const description = body.description.trim();
      if (description.length < 8 || description.length > 600) throw new HttpError(400, "Enter a service description between 8 and 600 characters.");
      data.description = description;
    }
    if (typeof body.descriptionAmharic === "string") {
      const descriptionAmharic = body.descriptionAmharic.trim();
      if (descriptionAmharic.length > 600) throw new HttpError(400, "Amharic service descriptions can be up to 600 characters.");
      data.descriptionAmharic = descriptionAmharic || null;
    }
    if (body.priceBirr !== undefined) {
      const priceBirr = Number(body.priceBirr);
      if (!Number.isFinite(priceBirr) || priceBirr < 0 || priceBirr > 1_000_000) throw new HttpError(400, "Enter a valid ETB price.");
      data.priceCents = Math.round(priceBirr * 100);
    }
    if (body.durationMinutes !== undefined) {
      const durationMinutes = Number(body.durationMinutes);
      if (!Number.isInteger(durationMinutes) || durationMinutes < 10 || durationMinutes > 240) throw new HttpError(400, "Choose a duration between 10 and 240 minutes.");
      data.durationMinutes = durationMinutes;
    }
    if (typeof body.active === "boolean") data.active = body.active;
    if (!Object.keys(data).length) throw new HttpError(400, "There are no valid service changes to save.");
    if (data.name !== undefined || data.description !== undefined || data.priceCents !== undefined || data.durationMinutes !== undefined) data.demoRecord = false;
    const service = await prisma.service.update({ where: { id }, data });
    await prisma.auditLog.create({ data: { actorId: admin.id, action: "service.updated", targetType: "Service", targetId: id } });
    return NextResponse.json({ service });
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "P2002") return NextResponse.json({ error: "A service with that name already exists." }, { status: 409 });
    if (error instanceof Error && "code" in error && error.code === "P2025") return NextResponse.json({ error: "Service was not found." }, { status: 404 });
    return jsonError(error);
  }
}
