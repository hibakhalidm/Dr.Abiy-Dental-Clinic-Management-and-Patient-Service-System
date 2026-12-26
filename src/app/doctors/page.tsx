import Link from "next/link";
import { CalendarDays, Clock3, Stethoscope } from "lucide-react";
import { prisma } from "@/lib/db";
import { PublicFrame } from "@/components/PublicFrame";

export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<{ department?: string }> };

export default async function DoctorsPage({ searchParams }: Props) {
  const { department } = await searchParams;
  const doctors = await prisma.doctor.findMany({ where: { active: true, ...(department ? { departmentId: department } : {}) }, include: { department: true, schedules: { where: { active: true }, orderBy: { weekday: "asc" } } }, orderBy: [{ department: { name: "asc" } }, { lastName: "asc" }] });
  const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  return <PublicFrame title="Meet the dental team" subtitle="Browse dentist profiles and the schedule information published by clinic staff. Demonstration profiles are labeled."><div className="doctor-directory">{doctors.map((doctor) => <article className="doctor-card" key={doctor.id}><div className="doctor-photo">{doctor.imageUrl ? <img src={doctor.imageUrl} alt={`Dr. ${doctor.firstName} ${doctor.lastName}`} /> : `${doctor.firstName[0]}${doctor.lastName[0]}`}</div><div className="doctor-card-main"><div className="doctor-card-title"><div><h2>Dr. {doctor.firstName} {doctor.lastName}</h2><span>{doctor.specialty}</span></div>{doctor.demoRecord && <span className="status pending">Demo profile</span>}</div><p>{doctor.bio || "Dentist profile details will be provided by the clinic."}</p>{doctor.phone && !doctor.demoRecord && <div className="form-help">Clinic contact: {doctor.phone}</div>}<div className="schedule-tags">{doctor.schedules.map((schedule) => <span key={schedule.id}><CalendarDays size={12} /> {days[schedule.weekday]} · {schedule.startTime}–{schedule.endTime}</span>)}{!doctor.schedules.length && <span><Clock3 size={12} /> Schedule not published</span>}</div></div><Link className="button small ghost" href="/register">Request visit <Stethoscope size={13} /></Link></article>)}</div>{!doctors.length && <div className="panel empty-state">Dentist profiles will appear here after clinic staff publish them.</div>}<div className="public-cta"><div><strong>Choose an available appointment time</strong><p>Available slots reflect current dentist schedules.</p></div><Link className="button" href="/register">Start booking <CalendarDays size={14} /></Link></div></PublicFrame>;
}
