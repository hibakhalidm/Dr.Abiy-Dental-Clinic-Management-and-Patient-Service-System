import { PasswordResetForm } from "@/components/PasswordResetForm";

type Props = { searchParams: Promise<{ token?: string }> };

export default async function ResetPasswordPage({ searchParams }: Props) {
  const { token } = await searchParams;
  return <PasswordResetForm token={token || ""} />;
}
