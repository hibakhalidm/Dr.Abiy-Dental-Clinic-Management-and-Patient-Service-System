import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { hashPassword } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { HttpError, jsonError, rateLimit, readJson, requireSameOrigin } from "@/lib/http";

export async function POST(request: Request) {
  try {
    requireSameOrigin(request);
    rateLimit(request, "password-reset-complete", 8, 60 * 60_000);
    const body = await readJson(request);
    const token = typeof body.token === "string" ? body.token : "";
    const password = typeof body.password === "string" ? body.password : "";
    if (token.length < 32 || token.length > 200 || password.length < 10 || password.length > 100) throw new HttpError(400, "Use the reset link and choose a password with at least 10 characters.");
    const tokenHash = createHash("sha256").update(token).digest("hex");
    const passwordHash = await hashPassword(password);
    await prisma.$transaction(async (tx) => {
      const resetToken = await tx.passwordResetToken.findUnique({ where: { tokenHash } });
      if (!resetToken || resetToken.usedAt || resetToken.expiresAt <= new Date()) throw new HttpError(400, "This password reset link is invalid or expired.");
      const now = new Date();
      const claimed = await tx.passwordResetToken.updateMany({ where: { id: resetToken.id, usedAt: null, expiresAt: { gt: now } }, data: { usedAt: now } });
      if (claimed.count !== 1) throw new HttpError(400, "This password reset link is invalid or expired.");
      await tx.user.update({ where: { id: resetToken.userId }, data: { passwordHash } });
      await tx.passwordResetToken.deleteMany({ where: { userId: resetToken.userId } });
      await tx.session.deleteMany({ where: { userId: resetToken.userId } });
    });
    return NextResponse.json({ message: "Password updated. Sign in with your new password." });
  } catch (error) {
    return jsonError(error);
  }
}
