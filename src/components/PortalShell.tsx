"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { CalendarDays, ClipboardList, LayoutDashboard, LogOut, Settings, Stethoscope, Users, Activity, Building2, UserRound, CreditCard, Clock3, HeartPulse, FileText, Receipt } from "lucide-react";
import type { SessionUser } from "@/lib/auth";
import { LanguageSwitcher, LocalizedContent, translateText, useLanguage } from "@/components/LanguageProvider";

const shared = [{ label: "Overview", href: "/patient", icon: LayoutDashboard }];
const patientLinks = [
  ...shared,
  { label: "Appointments", href: "/patient?tab=appointments", icon: CalendarDays },
  { label: "Queue tracking", href: "/patient?tab=queue", icon: Clock3 },
  { label: "Treatment history", href: "/patient?tab=records", icon: ClipboardList },
  { label: "Invoices & payments", href: "/patient?tab=billing", icon: CreditCard },
  { label: "Feedback", href: "/patient?tab=feedback", icon: Activity },
  { label: "My profile", href: "/patient?tab=profile", icon: UserRound },
];
const receptionLinks = [
  { label: "Today’s desk", href: "/reception", icon: LayoutDashboard },
  { label: "Appointments", href: "/reception?tab=appointments", icon: CalendarDays },
  { label: "Live queues", href: "/reception?tab=queues", icon: Activity },
];
const adminLinks = [
  { label: "Overview", href: "/admin", icon: LayoutDashboard },
  { label: "Dentists & schedules", href: "/admin?tab=doctors", icon: Stethoscope },
  { label: "Appointments", href: "/admin?tab=appointments", icon: CalendarDays },
  { label: "Service catalog", href: "/admin?tab=services", icon: ClipboardList },
  { label: "Patients & staff", href: "/admin?tab=staff", icon: Users },
  { label: "Audit log", href: "/admin?tab=audit", icon: FileText },
  { label: "Reports & feedback", href: "/admin?tab=reports", icon: Activity },
  { label: "Settings", href: "/admin?tab=settings", icon: Settings },
];

const dentistLinks = [
  { label: "Today's appointments", href: "/dentist", icon: CalendarDays },
  { label: "Visit records", href: "/dentist?tab=records", icon: FileText },
];

const cashierLinks = [
  { label: "Billing desk", href: "/cashier", icon: LayoutDashboard },
  { label: "Invoices", href: "/cashier?tab=invoices", icon: Receipt },
  { label: "Payments", href: "/cashier?tab=payments", icon: CreditCard },
];

function initials(user: SessionUser) {
  return `${user.firstName[0] || ""}${user.lastName[0] || ""}`.toUpperCase();
}

export function Brand() {
  const { language } = useLanguage();
  return <div className="brand"><div className="brand-mark"><HeartPulse size={21} strokeWidth={2.5} /></div><div className="brand-copy">Dr. Abiy<small>{translateText("Dental Clinic", language)}</small></div></div>;
}

export function PortalShell({ user, children }: { user: SessionUser; children: React.ReactNode }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const router = useRouter();
  const { language } = useLanguage();
  const links = user.role === "ADMIN" ? adminLinks : user.role === "RECEPTIONIST" ? receptionLinks : user.role === "DENTIST" ? dentistLinks : user.role === "CASHIER" ? cashierLinks : patientLinks;
  const roleLabel = translateText(user.role === "ADMIN" ? "Administrator" : user.role === "RECEPTIONIST" ? "Reception staff" : user.role === "DENTIST" ? "Dental staff" : user.role === "CASHIER" ? "Billing staff" : "Patient account", language);
  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/");
    router.refresh();
  }
  return <div className="portal-layout">
    <aside className="sidebar">
      <Link href={user.role === "ADMIN" ? "/admin" : user.role === "RECEPTIONIST" ? "/reception" : user.role === "DENTIST" ? "/dentist" : user.role === "CASHIER" ? "/cashier" : "/patient"}><Brand /></Link>
      <div className="side-label">{translateText("Workspace", language)}</div>
      <nav className="side-nav">
        {links.map(({ label, href, icon: Icon }) => {
          const base = href.split("?")[0];
          const linkTab = new URLSearchParams(href.split("?")[1] || "").get("tab");
          const active = pathname === base && (linkTab ? searchParams.get("tab") === linkTab : !searchParams.get("tab"));
          return <Link key={label} className={`side-link ${active ? "active" : ""}`} href={href}><Icon size={17} strokeWidth={1.9} />{translateText(label, language)}</Link>;
        })}
      </nav>
      <div className="sidebar-spacer" />
      <div className="sidebar-help"><strong>{translateText("Need assistance?", language)}</strong>{translateText("Call the outpatient desk or visit reception for help with your booking.", language)}</div>
      <div className="sidebar-user"><div className="avatar">{initials(user)}</div><div><strong>{user.firstName} {user.lastName}</strong><small>{roleLabel}</small></div><button className="logout-button" onClick={logout} title={translateText("Sign out", language)} aria-label={translateText("Sign out", language)}><LogOut size={15} /></button></div>
    </aside>
    <main className="portal-main">
      <header className="topbar"><div className="crumb">Dr. Abiy Dental Clinic <span style={{ color: "#c0cdca", margin: "0 8px" }}>/</span> {roleLabel}</div><div className="topbar-right"><span className="topbar-date">{language === "am" ? "አዲስ አበባ" : "Addis Ababa"} · {new Intl.DateTimeFormat(language === "am" ? "am-ET-u-ca-ethiopic" : "en-ET", { timeZone: "Africa/Addis_Ababa", dateStyle: "medium" }).format(new Date())}</span><LanguageSwitcher /><span className="status confirmed">{translateText("Portal secure", language)}</span></div></header>
      <LocalizedContent>{children}</LocalizedContent>
    </main>
  </div>;
}

export function PageHead({ title, subtitle, action }: { title: string; subtitle?: string; action?: React.ReactNode }) {
  const { language } = useLanguage();
  return <div className="page-head"><div><h1>{translateText(title, language)}</h1>{subtitle && <p>{translateText(subtitle, language)}</p>}</div>{action && <div className="head-actions">{action}</div>}</div>;
}

export function StatusPill({ value }: { value: string }) {
  const { language } = useLanguage();
  const label = value.replaceAll("_", " ").toLowerCase().replace(/^./, (letter) => letter.toUpperCase());
  return <span className={`status ${value.toLowerCase()}`}>{translateText(label, language)}</span>;
}

export function Avatar({ name }: { name: string }) {
  const words = name.split(" ").filter(Boolean);
  return <div className="avatar">{`${words[0]?.[0] || "?"}${words.at(-1)?.[0] || ""}`.toUpperCase()}</div>;
}
