import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { dashboardPath } from "@/lib/roles";
import { PaymentReturn } from "@/components/PaymentReturn";

type Props = { searchParams: Promise<{ reference?: string; token?: string }> };

export default async function PaymentReturnPage({ searchParams }: Props) {
  const user = await getSessionUser();
  const { reference, token } = await searchParams;
  if (!user && !token) redirect("/login");
  return <PaymentReturn reference={reference || ""} token={token} portalPath={user ? dashboardPath(user.role) : "/"} />;
}
