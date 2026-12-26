import Link from "next/link";
import { ArrowRight, CalendarCheck2, Clock3, ShieldCheck, Stethoscope, Sparkles, HeartPulse, Smile } from "lucide-react";
import { prisma } from "@/lib/db";
import { dashboardPath, getSessionUser } from "@/lib/auth";
import { redirect } from "next/navigation";
import { Brand } from "@/components/PortalShell";
import { getClinicPublicSettings } from "@/lib/clinic-settings";
import { LanguageSwitcher, LocalizedContent } from "@/components/LanguageProvider";
import { ServiceDescription, ServiceName } from "@/components/ServiceText";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const user = await getSessionUser();
  if (user) redirect(dashboardPath(user.role));
  const [services, dentists, clinic] = await Promise.all([
    prisma.service.findMany({ where: { active: true }, orderBy: { name: "asc" }, take: 3 }),
    prisma.doctor.findMany({ where: { active: true }, include: { department: true }, orderBy: { lastName: "asc" }, take: 3 }),
    getClinicPublicSettings(),
  ]);
  return <LocalizedContent><main className="marketing">
    <header className="marketing-header"><Link href="/"><Brand /></Link><nav className="public-nav"><Link href="/services">Services</Link><Link href="/doctors">Dentists</Link><Link href="/about">About</Link><Link href="/care">General dental care</Link></nav><div className="public-actions"><LanguageSwitcher /><Link className="button secondary" href="/login">Log in</Link><Link className="button" href="/register">Book a visit <ArrowRight size={15} /></Link></div></header>
    <section className="hero">
      <div className="hero-copy"><div className="eyebrow"><span className="eyebrow-dot" /> Dental care, made easier</div><h1>A healthier smile<br /><span>starts with a visit.</span></h1><p>Review clinic services, request an appointment with a dentist, and follow your check-in queue from your patient account.</p><div className="hero-actions"><Link className="button" href="/register">Request an appointment <ArrowRight size={16} /></Link><Link className="button secondary" href="/services">Explore services</Link></div><div className="hero-note"><ShieldCheck size={15} color="#398a7d" /> Your appointments and records stay private</div></div>
      <div className="hero-art"><div className="hero-float"><i><Clock3 size={15} /></i> Check your queue online</div><div className="hero-card"><div className="hero-card-top"><span>Patient visit</span><span style={{ color: "#51a690" }}>● organized</span></div><div className="hero-doctor"><div className="doctor-photo"><Smile size={23} /></div><div><strong>Dental care, in one place</strong><small>Appointments · visits · billing</small></div></div><div className="hero-date"><div><strong>Plan your next visit</strong><small>Choose a service and an available time</small></div><div className="hero-date-mark"><CalendarCheck2 size={19} /></div></div><div className="hero-slot-row"><span className="hero-slot active">Services</span><span className="hero-slot">Dentists</span><span className="hero-slot">Appointments</span></div></div></div>
    </section>
    <div className="trust-row"><strong>Care coordination for your visit</strong><span className="trust-item"><CalendarCheck2 size={15} /> Appointment requests</span><span className="trust-item"><Clock3 size={15} /> Queue updates</span><span className="trust-item"><Stethoscope size={15} /> Dental visit records</span></div>
    <section className="section"><div className="section-heading"><div><div className="eyebrow">Clinic services</div><h2 style={{ marginTop: 12 }}>Find the care you need</h2><p>See services and prices configured by clinic staff.</p></div><Link className="text-link" href="/services">All services <ArrowRight size={13} style={{ verticalAlign: "middle" }} /></Link></div><div className="dept-grid">{services.map((service) => <article key={service.id} className="dept-card"><div className="dept-icon"><Sparkles size={19} /></div><h3><ServiceName name={service.name} nameAmharic={service.nameAmharic} /></h3><p><ServiceDescription description={service.description} descriptionAmharic={service.descriptionAmharic} /></p><div className="form-help">{service.demoRecord ? "Demonstration service · clinic price not verified" : `${(service.priceCents / 100).toFixed(2)} ETB · ${service.durationMinutes} min`}</div></article>)}{!services.length && <div className="dept-card"><h3>Service list is being prepared</h3><p>Clinic approved services will appear here when staff publish them.</p></div>}</div></section>
    <section className="section" style={{ paddingTop: 20 }}><div className="section-heading"><div><div className="eyebrow">Dental team</div><h2 style={{ marginTop: 12 }}>Meet the dentists</h2><p>Profiles and availability are managed by the clinic.</p></div><Link className="text-link" href="/doctors">View dentist directory <ArrowRight size={13} style={{ verticalAlign: "middle" }} /></Link></div><div className="public-card-grid">{dentists.map((dentist) => <article className="doctor-card" key={dentist.id}><div className="doctor-photo">{`${dentist.firstName[0]}${dentist.lastName[0]}`}</div><div className="doctor-card-main"><div className="doctor-card-title"><div><h2>Dr. {dentist.firstName} {dentist.lastName}</h2><span>{dentist.specialty}</span></div>{dentist.demoRecord && <span className="status pending">Demo profile</span>}</div><p>{dentist.bio || "Dentist profile details will be provided by the clinic."}</p></div></article>)}{!dentists.length && <div className="dept-card"><h3>Dentist profiles are being prepared</h3><p>The public directory will show information after the clinic adds approved profiles.</p></div>}</div></section>
    <section className="public-cta" style={{ margin: "24px auto 36px", maxWidth: 1140 }}><div><strong>Need urgent dental attention?</strong><p>Do not wait for an online appointment. Contact the clinic directly or an appropriate emergency service.</p></div><Link className="button" href="/register">Request a routine visit <ArrowRight size={14} /></Link></section>
    <footer className="footer"><div className="footer-inner"><Brand />{clinic?.phone && <span>Phone: {clinic.phone}</span>}{clinic?.address && <span>{clinic.address}</span>}{clinic?.openingHours && <span>Hours: {clinic.openingHours}</span>}{!clinic && <span>Clinic contact details will be published after verification.</span>}</div></footer>
  </main></LocalizedContent>;
}
