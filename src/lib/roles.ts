import type { Role } from "@prisma/client";

export function dashboardPath(role: Role) {
  if (role === "ADMIN") return "/admin";
  if (role === "RECEPTIONIST") return "/reception";
  if (role === "DENTIST") return "/dentist";
  if (role === "CASHIER") return "/cashier";
  return "/patient";
}
