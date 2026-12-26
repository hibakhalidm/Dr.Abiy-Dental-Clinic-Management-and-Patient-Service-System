import { createHash, randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { HttpError, jsonError, rateLimit, readJson, requireSameOrigin } from "@/lib/http";

export async function POST(request: Request) {
  try {
    requireSameOrigin(request);
    rateLimit(request, "password-reset", 5, 60 * 60_000);
    const body = await readJson(request);
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    if (!/^\S+@\S+\.\S+$/.test(email) || email.length > 160) throw new HttpError(400, "Enter a valid email address.");
    const user = await prisma.user.findFirst({ where: { email, active: true }, select: { id: true, email: true } });
    if (user && process.env.RESEND_API_KEY && process.env.RESEND_FROM_EMAIL) {
      const token = randomBytes(32).toString("base64url");
      await prisma.passwordResetToken.deleteMany({ where: { userId: user.id, usedAt: null } });
      await prisma.passwordResetToken.create({ data: { userId: user.id, tokenHash: createHash("sha256").update(token).digest("hex"), expiresAt: new Date(Date.now() + 30 * 60_000) } });
      const appUrl = process.env.APP_URL || "http://localhost:3000";
      const resetUrl = new URL("/reset-password", appUrl);
      resetUrl.searchParams.set("token", token);
      try {
        const response = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
          body: JSON.stringify({
            from: process.env.RESEND_FROM_EMAIL,
            to: [user.email],
            subject: "Reset your Dr. Abiy Dental Clinic portal password",
            text: `Use this secure link within 30 minutes to reset your password: ${resetUrl.toString()}`,
            html: `<p>A password reset was requested for your patient portal account.</p><p><a href="${resetUrl.toString()}">Reset your password</a></p><p>This link expires in 30 minutes. If you did not request it, ignore this email.</p>`,
          }),
        });
        if (response.ok) return NextResponse.json({ message: "If the account is active and email delivery is configured, a password reset link will arrive shortly." }, { status: 202 });
        await prisma.passwordResetToken.deleteMany({ where: { userId: user.id, usedAt: null } });
        console.error("Password reset email was not accepted by the configured provider.");
      } catch {
        await prisma.passwordResetToken.deleteMany({ where: { userId: user.id, usedAt: null } });
        console.error("Password reset email could not be sent by the configured provider.");
      }
    }
    return NextResponse.json({ message: "If the account is active and email delivery is configured, a password reset link will arrive shortly." }, { status: 202 });
  } catch (error) {
    return jsonError(error);
  }
}
