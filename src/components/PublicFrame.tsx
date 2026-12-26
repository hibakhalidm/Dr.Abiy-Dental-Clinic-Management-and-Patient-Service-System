import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowRight } from "lucide-react";
import { Brand } from "@/components/PortalShell";
import { getClinicPublicSettings } from "@/lib/clinic-settings";
import { LanguageSwitcher, LocalizedContent } from "@/components/LanguageProvider";

export async function PublicFrame({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  const clinic = await getClinicPublicSettings();
  return <LocalizedContent><main className="marketing"><header className="marketing-header"><Link href="/"><Brand /></Link><nav className="public-nav"><Link href="/services">Services</Link><Link href="/doctors">Dentists</Link><Link href="/about">About</Link><Link href="/care">General dental care</Link></nav><div className="public-actions"><LanguageSwitcher /><Link className="button secondary" href="/login">Log in</Link><Link className="button" href="/register">Book a visit <ArrowRight size={14} /></Link></div></header><section className="public-page"><div className="eyebrow"><span className="eyebrow-dot" /> Dr. Abiy Dental Clinic</div><h1>{title}</h1><p className="public-lede">{subtitle}</p>{children}</section><footer className="footer"><div className="footer-inner"><Brand />{clinic?.phone && <span>Phone: {clinic.phone}</span>}{clinic?.address && <span>{clinic.address}</span>}{clinic?.openingHours && <span>Hours: {clinic.openingHours}</span>}{!clinic && <span>Clinic contact details will be published after verification.</span>}<span>Urgent problems need direct clinic or emergency contact.</span></div></footer></main></LocalizedContent>;
}
