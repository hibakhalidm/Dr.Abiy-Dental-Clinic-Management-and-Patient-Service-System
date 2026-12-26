"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, CircleAlert, LoaderCircle, ShieldCheck } from "lucide-react";
import { Brand } from "@/components/PortalShell";
import { LocalizedContent } from "@/components/LanguageProvider";

type State = "checking" | "paid" | "pending" | "failed" | "error";

export function PaymentReturn({ reference, token, portalPath }: { reference: string; token?: string; portalPath: string }) {
  const [state, setState] = useState<State>("checking");
  const [message, setMessage] = useState("Checking with Chapa before confirming your appointment.");
  const router = useRouter();
  useEffect(() => {
    let active = true;
    const params = new URLSearchParams({ reference });
    if (token) params.set("token", token);
    fetch("/api/payments/verify?" + params.toString()).then(async (response) => {
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Payment could not be verified.");
      if (!active) return;
      if (data.payment.status === "PAID" && data.payment.appointmentStatus === "CONFIRMED") { setState("paid"); setMessage("Your payment has been verified and your appointment is confirmed."); }
      else if (data.payment.status === "PAID" && (!data.payment.appointmentStatus || ["COMPLETED", "CONFIRMED", "PENDING"].includes(data.payment.appointmentStatus))) { setState("paid"); setMessage("Your payment has been verified and recorded against the invoice."); }
      else if (data.payment.status === "PAID") { setState("error"); setMessage("Your payment was verified, but the appointment hold ended. Please contact clinic reception to review the booking."); }
      else if (data.payment.status === "PENDING") { setState("pending"); setMessage("The payment is still processing. Refresh your appointments in a moment."); }
      else { setState("failed"); setMessage("The payment did not complete. Your appointment may have been released."); }
      router.refresh();
    }).catch((error) => { if (active) { setState("error"); setMessage(error instanceof Error ? error.message : "Payment verification failed."); } });
    return () => { active = false; };
  }, [reference, token, router]);
  const icon = state === "paid" ? <CheckCircle2 size={30} /> : state === "checking" ? <LoaderCircle size={30} className="spin" /> : <CircleAlert size={30} />;
  return <LocalizedContent><main className="auth-page"><div className="panel" style={{ width: "min(470px, 100%)", padding: 28, textAlign: "center" }}><div style={{ display: "flex", justifyContent: "center", marginBottom: 25 }}><Brand /></div><div style={{ color: state === "paid" ? "#2e9875" : state === "checking" ? "#14776f" : "#bb8242", marginBottom: 14 }}>{icon}</div><div className="eyebrow" style={{ margin: "auto" }}><ShieldCheck size={13} /> Server verification</div><h1 style={{ font: "800 22px Manrope, sans-serif", margin: "17px 0 8px" }}>{state === "checking" ? "Verifying your payment" : state === "paid" ? "Payment verified" : state === "pending" ? "Payment processing" : "Payment not confirmed"}</h1><p className="muted" style={{ fontSize: 12, lineHeight: 1.6 }}>{message}</p><div className="demo-box" style={{ textAlign: "left", marginTop: 18 }}>Reference: <strong>{reference}</strong><br />The checkout redirect alone does not confirm payment. This result comes from the server’s provider verification.</div><div style={{ display: "flex", gap: 8, marginTop: 19 }}><Link className="button" href={portalPath} style={{ flex: 1 }}>{portalPath === "/" ? "Return home" : "Return to portal"}</Link><button className="button secondary" onClick={() => { setState("checking"); setMessage("Checking with Chapa before confirming your appointment."); window.location.reload(); }}>Check again</button></div></div></main></LocalizedContent>;
}
