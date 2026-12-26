"use client";

import { FormEvent, useEffect, useState } from "react";
import { ArrowRight, CalendarDays, Check, FileText, RefreshCw, Save, Stethoscope } from "lucide-react";
import { Avatar, PageHead, PortalShell, StatusPill } from "@/components/PortalShell";
import { ServiceName } from "@/components/ServiceText";
import type { SessionUser } from "@/lib/auth";
import { formatAddisDateTime, localDateKey } from "@/lib/time";

type Visit = { id: string; notes: string; treatmentPerformed: string; observations: string; followUpAt: string | null; visibleToPatient: boolean };
type Appointment = {
  id: string;
  doctorId: string;
  bookingReference: string;
  startsAt: string;
  endsAt: string;
  status: string;
  service: { name: string; nameAmharic?: string | null };
  patient: { id: string; firstName: string; lastName: string };
  queueEntry: { id: string; queueNumber: number; status: string } | null;
  dentalVisit: Visit | null;
};

const emptyRecord = { notes: "", treatmentPerformed: "", observations: "", followUpAt: "", visibleToPatient: false };

export function DentistDashboard({ user, initialTab = "today" }: { user: SessionUser; initialTab?: string }) {
  const [tab, setTab] = useState(initialTab === "records" ? "records" : "today");
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [selected, setSelected] = useState<Appointment | null>(null);
  const [record, setRecord] = useState(emptyRecord);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState("");

  async function refresh() {
    setLoading(true);
    try {
      const [appointmentResponse, visitResponse] = await Promise.all([fetch("/api/dentist/appointments"), fetch("/api/dentist/visits")]);
      const [appointmentData, visitData] = await Promise.all([appointmentResponse.json(), visitResponse.json()]);
      if (!appointmentResponse.ok) throw new Error(appointmentData.error || "Could not load today’s appointments.");
      if (!visitResponse.ok) throw new Error(visitData.error || "Could not load visit records.");
      const byAppointment = new Map<string, Visit>(visitData.visits.map((visit: Visit & { appointmentId: string }) => [visit.appointmentId, visit]));
      setAppointments(appointmentData.appointments.map((appointment: Appointment) => ({ ...appointment, dentalVisit: byAppointment.get(appointment.id) || appointment.dentalVisit })));
    } catch (error) { setToast(error instanceof Error ? error.message : "Could not refresh the dentist dashboard."); }
    finally { setLoading(false); }
  }

  useEffect(() => { void refresh(); }, []);

  function openRecord(appointment: Appointment) {
    setSelected(appointment);
    setRecord(appointment.dentalVisit ? {
      notes: appointment.dentalVisit.notes,
      treatmentPerformed: appointment.dentalVisit.treatmentPerformed,
      observations: appointment.dentalVisit.observations,
      followUpAt: appointment.dentalVisit.followUpAt ? new Date(appointment.dentalVisit.followUpAt).toISOString().slice(0, 10) : "",
      visibleToPatient: appointment.dentalVisit.visibleToPatient,
    } : emptyRecord);
  }

  async function saveVisit(event: FormEvent) {
    event.preventDefault();
    if (!selected) return;
    setBusy(true);
    try {
      const response = await fetch("/api/dentist/visits", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...record, appointmentId: selected.id, followUpAt: record.followUpAt || null }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not save the visit record.");
      setToast("Dental visit record saved.");
      setSelected(null);
      await refresh();
    } catch (error) { setToast(error instanceof Error ? error.message : "Could not save the visit record."); }
    finally { setBusy(false); }
  }

  const today = localDateKey(new Date());
  const waiting = appointments.filter((item) => item.queueEntry && ["WAITING", "CALLED", "IN_CONSULTATION"].includes(item.queueEntry.status));
  const completed = appointments.filter((item) => item.status === "COMPLETED").length;
  return <PortalShell user={user}><div className="page-content">
    <PageHead title={`Good day, Dr. ${user.lastName}`} subtitle={`Your assigned appointments for ${today} · Africa/Addis_Ababa`} action={<button className="button secondary" onClick={refresh}><RefreshCw size={14} /> Refresh</button>} />
    <div className="grid stats"><div className="stat-card"><div className="stat-top">Today’s appointments <div className="stat-icon"><CalendarDays size={16} /></div></div><div className="stat-value">{appointments.length}</div><div className="stat-caption">Assigned to your dentist profile</div></div><div className="stat-card"><div className="stat-top">Active queue <div className="stat-icon"><Stethoscope size={16} /></div></div><div className="stat-value">{waiting.length}</div><div className="stat-caption">Checked-in patients</div></div><div className="stat-card"><div className="stat-top">Completed visits <div className="stat-icon"><Check size={16} /></div></div><div className="stat-value">{completed}</div><div className="stat-caption">Today’s completed appointments</div></div></div>
    {tab === "records" ? <><PageHead title="Visit records" subtitle="Clinical notes are visible to patients only when you approve access." /><div className="panel"><div className="table-wrap"><table><thead><tr><th>Patient</th><th>Service</th><th>Visit time</th><th>Patient access</th><th></th></tr></thead><tbody>{appointments.filter((item) => item.dentalVisit).map((item) => <tr key={item.id}><td>{item.patient.firstName} {item.patient.lastName}</td><td><ServiceName name={item.service.name} nameAmharic={item.service.nameAmharic} /></td><td>{formatAddisDateTime(new Date(item.startsAt))}</td><td><StatusPill value={item.dentalVisit?.visibleToPatient ? "visible" : "private"} /></td><td><button className="button small secondary" onClick={() => openRecord(item)}>Open record</button></td></tr>)}{!appointments.some((item) => item.dentalVisit) && <tr><td colSpan={5} className="muted">No visit records for today’s appointments.</td></tr>}</tbody></table></div></div></> : <>
      {loading ? <div className="panel loading-line">Loading today’s appointments…</div> : appointments.length ? <div className="panel"><div className="table-wrap"><table><thead><tr><th>Time</th><th>Patient</th><th>Service</th><th>Queue</th><th>Appointment</th><th>Visit record</th></tr></thead><tbody>{appointments.map((appointment) => <tr key={appointment.id}><td>{formatAddisDateTime(new Date(appointment.startsAt))}</td><td><div className="person-line"><Avatar name={`${appointment.patient.firstName} ${appointment.patient.lastName}`} /><div className="person-info"><strong>{appointment.patient.firstName} {appointment.patient.lastName}</strong><small>{appointment.bookingReference}</small></div></div></td><td><ServiceName name={appointment.service.name} nameAmharic={appointment.service.nameAmharic} /></td><td>{appointment.queueEntry ? <><strong>#{String(appointment.queueEntry.queueNumber).padStart(2, "0")}</strong><div className="form-help"><StatusPill value={appointment.queueEntry.status} /></div></> : <span className="muted">Not checked in</span>}</td><td><StatusPill value={appointment.status} /></td><td><button className="button small" disabled={! ["CONFIRMED", "COMPLETED"].includes(appointment.status)} onClick={() => openRecord(appointment)}><FileText size={13} /> {appointment.dentalVisit ? "Edit notes" : "Record visit"}</button></td></tr>)}</tbody></table></div></div> : <div className="panel empty-state"><CalendarDays size={22} /><div>No appointments are assigned to your profile today.</div></div>}
      <section className="panel panel-body" style={{ marginTop: 16 }}><div className="panel-head" style={{ padding: 0, marginBottom: 14 }}><div><div className="panel-title">Your live queue</div><div className="panel-subtitle">Queue controls update only your assigned dentist queue.</div></div></div>{waiting.length ? waiting.map((appointment) => <div key={appointment.id} className="setting-row"><div><strong>#{String(appointment.queueEntry?.queueNumber).padStart(2, "0")} · {appointment.patient.firstName} {appointment.patient.lastName}</strong><p><ServiceName name={appointment.service.name} nameAmharic={appointment.service.nameAmharic} /> · {appointment.queueEntry?.status.toLowerCase().replaceAll("_", " ")}</p></div><button className="button small" disabled={busy} onClick={async () => { const response = await fetch("/api/staff/queue/advance", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ doctorId: appointment.doctorId }) }); const data = await response.json(); if (!response.ok) setToast(data.error || "Could not advance the queue."); else { setToast("Queue updated."); await refresh(); } }}>{appointment.queueEntry?.status === "WAITING" ? "Call next" : appointment.queueEntry?.status === "CALLED" ? "Start visit" : "Complete visit"}<ArrowRight size={12} /></button></div>) : <div className="empty-state">No active queue entries.</div>}</section>
    </>}
    {selected && <div className="modal-backdrop" role="presentation"><section className="modal panel panel-body" role="dialog" aria-modal="true" aria-labelledby="visit-title"><div className="panel-head"><div><div id="visit-title" className="panel-title">Dental visit record</div><div className="panel-subtitle">{selected.patient.firstName} {selected.patient.lastName} · <ServiceName name={selected.service.name} nameAmharic={selected.service.nameAmharic} /></div></div><button className="button small secondary" onClick={() => setSelected(null)}>Close</button></div><form className="form-stack" onSubmit={saveVisit}><div className="field"><label htmlFor="visit-notes">Visit notes</label><textarea id="visit-notes" rows={4} maxLength={6000} value={record.notes} onChange={(event) => setRecord({ ...record, notes: event.target.value })} /></div><div className="field"><label htmlFor="visit-treatment">Treatment performed</label><textarea id="visit-treatment" rows={3} maxLength={3000} value={record.treatmentPerformed} onChange={(event) => setRecord({ ...record, treatmentPerformed: event.target.value })} /></div><div className="field"><label htmlFor="visit-observations">Relevant observations</label><textarea id="visit-observations" rows={3} maxLength={3000} value={record.observations} onChange={(event) => setRecord({ ...record, observations: event.target.value })} /></div><div className="field"><label htmlFor="follow-up">Follow-up date</label><input id="follow-up" type="date" value={record.followUpAt} onChange={(event) => setRecord({ ...record, followUpAt: event.target.value })} /></div><label className="check-row"><input type="checkbox" checked={record.visibleToPatient} onChange={(event) => setRecord({ ...record, visibleToPatient: event.target.checked })} /> Approve these notes for patient access</label><div className="form-help">This records information entered by the dental professional. It does not generate diagnoses or treatment recommendations.</div><button className="button" disabled={busy}><Save size={14} /> Save visit record</button></form></section></div>}
    {toast && <div className="toast" role="status" onClick={() => setToast("")}>{toast}</div>}
  </div></PortalShell>;
}
