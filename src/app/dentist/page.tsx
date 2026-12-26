import { redirect } from "next/navigation";
import { DentistDashboard } from "@/components/DentistDashboard";
import { dashboardPath, getSessionUser } from "@/lib/auth";

type Props = { searchParams: Promise<{ tab?: string }> };

export default async function DentistPage({ searchParams }: Props) {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (user.role !== "DENTIST") redirect(dashboardPath(user.role));
  const { tab } = await searchParams;
  return <DentistDashboard user={user} initialTab={tab} />;
}
