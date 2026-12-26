import Link from "next/link";
import { Clock3, Sparkles } from "lucide-react";
import { PublicFrame } from "@/components/PublicFrame";
import { prisma } from "@/lib/db";
import { ServiceDescription, ServiceName } from "@/components/ServiceText";

export const dynamic = "force-dynamic";

export default async function ServicesPage() {
  const services = await prisma.service.findMany({ where: { active: true }, orderBy: { name: "asc" } });
  return <PublicFrame title="Dental services" subtitle="Browse services published by the clinic. Demonstration prices are labeled and are not confirmed clinic charges."><div className="public-card-grid">{services.map((service) => <article className="dept-card" key={service.id}><div className="dept-icon"><Sparkles size={20} /></div><h3><ServiceName name={service.name} nameAmharic={service.nameAmharic} /></h3><p><ServiceDescription description={service.description} descriptionAmharic={service.descriptionAmharic} /></p><div className="directory-foot"><span><Clock3 size={13} /> About {service.durationMinutes} minutes</span><strong>{service.demoRecord ? "Demo price · unverified" : `${(service.priceCents / 100).toLocaleString("en-ET", { minimumFractionDigits: 2 })} ETB`}</strong></div></article>)}</div>{!services.length && <div className="panel empty-state">The clinic has not published its dental services yet.</div>}<div className="public-cta"><div><strong>Request an appointment</strong><p>Available dates depend on dentist schedules and clinic capacity.</p></div><Link className="button" href="/register">Create a patient account</Link></div></PublicFrame>;
}
