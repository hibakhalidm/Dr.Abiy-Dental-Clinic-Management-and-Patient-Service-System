import { redirect } from "next/navigation";
import { CashierDashboard } from "@/components/CashierDashboard";
import { dashboardPath, getSessionUser } from "@/lib/auth";

type Props = { searchParams: Promise<{ tab?: string }> };

export default async function CashierPage({ searchParams }: Props) {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (user.role !== "CASHIER") redirect(dashboardPath(user.role));
  const { tab } = await searchParams;
  return <CashierDashboard user={user} initialTab={tab} />;
}
