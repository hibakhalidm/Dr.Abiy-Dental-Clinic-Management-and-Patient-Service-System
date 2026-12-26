import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { jsonError } from "@/lib/http";

export async function GET() {
  try {
    const services = await prisma.service.findMany({ where: { active: true }, orderBy: { name: "asc" } });
    return NextResponse.json({ services });
  } catch (error) {
    return jsonError(error);
  }
}
