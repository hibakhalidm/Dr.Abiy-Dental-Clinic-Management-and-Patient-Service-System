"use client";

import { FormEvent, useEffect, useState } from "react";
import { ArrowRight, Banknote, CreditCard, Plus, Printer, Receipt, RefreshCw } from "lucide-react";
import { Avatar, PageHead, PortalShell, StatusPill } from "@/components/PortalShell";
import { ServiceName } from "@/components/ServiceText";
import type { SessionUser } from "@/lib/auth";
import { formatAddisDateTime } from "@/lib/time";

type Patient = { id: string; firstName: string; lastName: string; email: string };
type Service = { id: string; name: string; nameAmharic?: string | null; priceCents: number; demoRecord: boolean };
type Appointment = { id: string; bookingReference: string; startsAt: string; patient: Patient; service: Service; doctor: { firstName: string; lastName: string } };
type InvoiceItem = { id: string; description: string; descriptionAmharic?: string | null; quantity: number; unitPriceCents: number; lineTotalCents: number };
type Payment = { id: string; provider: string; status: string; amountCents: number; currency: string; merchantReference: string; checkoutUrl: string | null; createdAt: string };
type Invoice = { id: string; invoiceNumber: string; totalCents: number; paidAmountCents: number; currency: string; status: string; issuedAt: string; patient: Patient; appointment: (Appointment & { doctor: { firstName: string; lastName: string } }) | null; items: InvoiceItem[]; payments: Payment[] };
type Line = { serviceId: string; quantity: string };

function money(cents: number, currency = "ETB") { return `${(cents / 100).toLocaleString("en-ET", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currency}`; }

export function CashierDashboard({ user, initialTab = "overview" }: { user: SessionUser; initialTab?: string }) {
  const [tab, setTab] = useState(["invoices", "payments"].includes(initialTab) ? initialTab : "overview");
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [patients, setPatients] = useState<Patient[]>([]);
  const [appointmentId, setAppointmentId] = useState("");
  const [patientId, setPatientId] = useState("");
  const [lines, setLines] = useState<Line[]>([{ serviceId: "", quantity: "1" }]);
  const [selectedInvoice, setSelectedInvoice] = useState<Invoice | null>(null);
  const [shareLink, setShareLink] = useState<{ invoiceNumber: string; url: string } | null>(null);
  const [paymentMethod, setPaymentMethod] = useState("CASH");
  const [amountBirr, setAmountBirr] = useState("");
  const [externalReference, setExternalReference] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState("");

  async function refresh() {
    setLoading(true);
    try {
      const response = await fetch("/api/cashier/invoices");
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not load invoices.");
      setInvoices(data.invoices);
      setAppointments(data.appointments);
      setServices(data.services);
      setPatients(data.patients);
    } catch (error) { setToast(error instanceof Error ? error.message : "Could not load billing records."); }
    finally { setLoading(false); }
  }

  useEffect(() => { void refresh(); }, []);

  function updateLine(index: number, changes: Partial<Line>) {
    setLines((current) => current.map((line, currentIndex) => currentIndex === index ? { ...line, ...changes } : line));
  }

  async function createInvoice(event: FormEvent) {
    event.preventDefault();
    if (!appointmentId && !patientId) return setToast("Choose a patient or appointment.");
    if (lines.some((line) => !line.serviceId || Number(line.quantity) < 1)) return setToast("Choose a service and quantity for each invoice line.");
    setBusy(true);
    try {
      const response = await fetch("/api/cashier/invoices", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ appointmentId: appointmentId || undefined, patientId: patientId || undefined, items: lines.map((line) => ({ serviceId: line.serviceId, quantity: Number(line.quantity) })) }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not create invoice.");
      setToast(`Invoice ${data.invoice.invoiceNumber} created.`);
      setAppointmentId(""); setPatientId(""); setLines([{ serviceId: "", quantity: "1" }]);
      await refresh();
      setTab("invoices");
    } catch (error) { setToast(error instanceof Error ? error.message : "Could not create invoice."); }
    finally { setBusy(false); }
  }

  async function recordPayment(event: FormEvent) {
    event.preventDefault();
    if (!selectedInvoice) return;
    setBusy(true);
    try {
      const response = await fetch(`/api/cashier/invoices/${selectedInvoice.id}/payments`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ paymentMethod, amountBirr, externalReference }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not record payment.");
      setToast(`Payment recorded for ${selectedInvoice.invoiceNumber}.`);
      setSelectedInvoice(null); setAmountBirr(""); setExternalReference("");
      await refresh();
    } catch (error) { setToast(error instanceof Error ? error.message : "Could not record payment."); }
    finally { setBusy(false); }
  }

  async function createPaymentLink(invoice: Invoice) {
    setBusy(true);
    try {
      const response = await fetch(`/api/cashier/invoices/${invoice.id}/link`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({}) });
      const data = await response.json();
      if (!response.ok && response.status !== 202) throw new Error(data.error || "Could not create a payment link.");
      if (data.payment?.checkoutUrl) { setShareLink({ invoiceNumber: invoice.invoiceNumber, url: data.payment.checkoutUrl }); setToast("Hosted payment link is ready to copy or open."); await refresh(); return; }
      setToast("Payment link is pending provider setup. Check the invoice again shortly.");
      await refresh();
    } catch (error) { setToast(error instanceof Error ? error.message : "Could not create payment link."); }
    finally { setBusy(false); }
  }

  const paidInvoices = invoices.filter((invoice) => invoice.status === "PAID").length;
  const balanceCents = invoices.reduce((sum, invoice) => sum + Math.max(0, invoice.totalCents - invoice.paidAmountCents), 0);
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Africa/Addis_Ababa" });
  const todayPayments = invoices.flatMap((invoice) => invoice.payments).filter((payment) => new Date(payment.createdAt).toLocaleDateString("en-CA", { timeZone: "Africa/Addis_Ababa" }) === today && payment.status === "PAID");
  const todayRevenue = todayPayments.reduce((sum, payment) => sum + payment.amountCents, 0);
  return <PortalShell user={user}><div className="page-content">
    <PageHead title="Billing desk" subtitle="Create invoices, record approved payments, and generate patient receipts." action={<button className="button secondary" onClick={refresh}><RefreshCw size={14} /> Refresh</button>} />
    {shareLink && <section className="panel panel-body" style={{ marginBottom: 16 }}><div className="panel-head"><div><div className="panel-title">Share payment link</div><div className="panel-subtitle">Invoice {shareLink.invoiceNumber}. The patient can use the provider hosted checkout page.</div></div><button className="button small secondary" onClick={() => setShareLink(null)}>Close</button></div><div className="form-row"><div className="field"><label>Hosted checkout URL</label><input readOnly value={shareLink.url} onFocus={(event) => event.currentTarget.select()} /></div><button className="button" type="button" onClick={async () => { try { await navigator.clipboard.writeText(shareLink.url); setToast("Payment link copied."); } catch { setToast("Select the link field and copy the URL."); } }}>Copy link</button><a className="button secondary" href={shareLink.url} target="_blank" rel="noreferrer">Open checkout</a></div><div className="form-help">Send this URL using a clinic approved communication method. No message is sent automatically.</div></section>}
    <div className="grid stats"><div className="stat-card"><div className="stat-top">Outstanding balance <div className="stat-icon"><Receipt size={16} /></div></div><div className="stat-value" style={{ fontSize: 20 }}>{money(balanceCents)}</div><div className="stat-caption">Across unpaid invoices</div></div><div className="stat-card"><div className="stat-top">Paid invoices <div className="stat-icon"><CreditCard size={16} /></div></div><div className="stat-value">{paidInvoices}</div><div className="stat-caption">Recorded as paid</div></div><div className="stat-card"><div className="stat-top">Today’s recorded revenue <div className="stat-icon"><Banknote size={16} /></div></div><div className="stat-value" style={{ fontSize: 20 }}>{money(todayRevenue)}</div><div className="stat-caption">Cash, bank, and verified online payments</div></div></div>
    <div className="columns" style={{ marginTop: 16 }}><section className="panel panel-body"><div className="panel-title" style={{ marginBottom: 14 }}>Create an invoice</div><form className="form-stack" onSubmit={createInvoice}><div className="field"><label htmlFor="invoice-appointment">Appointment <span className="muted">(optional)</span></label><select id="invoice-appointment" value={appointmentId} onChange={(event) => { const selected = appointments.find((item) => item.id === event.target.value); setAppointmentId(event.target.value); if (selected) { setPatientId(selected.patient.id); setLines([{ serviceId: selected.service.id, quantity: "1" }]); } }}><option value="">No linked appointment</option>{appointments.map((item) => <option key={item.id} value={item.id}>{item.bookingReference} · {item.patient.firstName} {item.patient.lastName} · <ServiceName name={item.service.name} nameAmharic={item.service.nameAmharic} /></option>)}</select></div><div className="field"><label htmlFor="invoice-patient">Patient</label><select id="invoice-patient" required value={patientId} disabled={Boolean(appointmentId)} onChange={(event) => setPatientId(event.target.value)}><option value="">Choose patient</option>{patients.map((patient) => <option key={patient.id} value={patient.id}>{patient.firstName} {patient.lastName} · {patient.email}</option>)}</select></div>{lines.map((line, index) => <div key={index} className="form-row"><div className="field"><label>Service {index + 1}</label><select required value={line.serviceId} onChange={(event) => updateLine(index, { serviceId: event.target.value })}><option value="">Choose service</option>{services.map((service) => <option key={service.id} value={service.id}><ServiceName name={service.name} nameAmharic={service.nameAmharic} /> · {service.demoRecord ? "demo price" : money(service.priceCents)}</option>)}</select></div><div className="field" style={{ maxWidth: 110 }}><label>Quantity</label><input type="number" min="1" max="50" value={line.quantity} onChange={(event) => updateLine(index, { quantity: event.target.value })} /></div><button className="button small secondary" type="button" disabled={lines.length === 1} onClick={() => setLines((current) => current.filter((_, currentIndex) => currentIndex !== index))}>Remove</button></div>)}<button className="button small secondary" type="button" onClick={() => setLines((current) => [...current, { serviceId: "", quantity: "1" }])}><Plus size={13} /> Add another service</button><div className="form-help">Service prices are copied into the invoice at the time it is created. Clinic staff must verify demonstration prices before use.</div><button className="button" disabled={busy}><Receipt size={14} /> Create invoice</button></form></section>
      <section className="panel"><div className="panel-head"><div><div className="panel-title">Recent invoices</div><div className="panel-subtitle">Current balances and payment records.</div></div></div>{loading ? <div className="loading-line">Loading invoices…</div> : <div className="table-wrap"><table><thead><tr><th>Invoice</th><th>Patient</th><th>Amount</th><th>Balance</th><th>Status</th></tr></thead><tbody>{invoices.slice(0, 8).map((invoice) => <tr key={invoice.id}><td><strong>{invoice.invoiceNumber}</strong></td><td>{invoice.patient.firstName} {invoice.patient.lastName}</td><td>{money(invoice.totalCents)}</td><td>{money(Math.max(0, invoice.totalCents - invoice.paidAmountCents))}</td><td><StatusPill value={invoice.status} /></td></tr>)}{!invoices.length && <tr><td colSpan={5} className="muted">No invoices have been created.</td></tr>}</tbody></table></div>}</section></div>
    <section className="panel" style={{ marginTop: 16 }}><div className="panel-head"><div><div className="panel-title">Invoices and payment actions</div><div className="panel-subtitle">A patient receipt is available after a payment is recorded.</div></div><button className="button secondary small" onClick={() => setTab("payments")}>View payment history <ArrowRight size={12} /></button></div><div className="table-wrap"><table><thead><tr><th>Invoice</th><th>Patient</th><th>Services</th><th>Total / paid</th><th>Balance</th><th>Status</th><th>Actions</th></tr></thead><tbody>{invoices.map((invoice) => <tr key={invoice.id}><td><strong>{invoice.invoiceNumber}</strong><div className="form-help">{formatAddisDateTime(new Date(invoice.issuedAt))}</div></td><td><div className="person-line"><Avatar name={`${invoice.patient.firstName} ${invoice.patient.lastName}`} /><div className="person-info"><strong>{invoice.patient.firstName} {invoice.patient.lastName}</strong><small>{invoice.patient.email}</small></div></div></td><td>{invoice.items.map((item) => <div key={item.id}><ServiceName name={item.description} nameAmharic={item.descriptionAmharic} /> × {item.quantity}</div>)}</td><td>{money(invoice.totalCents)}<div className="form-help">Paid {money(invoice.paidAmountCents)}</div></td><td>{money(Math.max(0, invoice.totalCents - invoice.paidAmountCents))}</td><td><StatusPill value={invoice.status} /></td><td><div className="row-actions">{invoice.status !== "PAID" && invoice.status !== "CANCELLED" && <><button className="button small" disabled={busy} onClick={() => { setSelectedInvoice(invoice); setAmountBirr(((invoice.totalCents - invoice.paidAmountCents) / 100).toFixed(2)); }}>Record payment</button><button className="button small secondary" disabled={busy} onClick={() => createPaymentLink(invoice)}><CreditCard size={12} /> Pay link</button></>}<a className="button small ghost" href={`/receipt/${encodeURIComponent(invoice.invoiceNumber)}`} target="_blank" rel="noreferrer"><Printer size={12} /> Receipt</a></div></td></tr>)}{!invoices.length && <tr><td colSpan={7} className="muted">No invoices yet.</td></tr>}</tbody></table></div></section>
    {tab === "payments" && <section className="panel" style={{ marginTop: 16 }}><div className="panel-head"><div><div className="panel-title">Payment history</div><div className="panel-subtitle">Manual payments are recorded by authorized billing staff; Chapa payments are server verified.</div></div></div><div className="table-wrap"><table><thead><tr><th>Reference</th><th>Invoice</th><th>Patient</th><th>Amount</th><th>Method</th><th>Status</th><th>Date</th></tr></thead><tbody>{invoices.flatMap((invoice) => invoice.payments.map((payment) => <tr key={payment.id}><td>{payment.merchantReference}</td><td>{invoice.invoiceNumber}</td><td>{invoice.patient.firstName} {invoice.patient.lastName}</td><td>{money(payment.amountCents, payment.currency)}</td><td>{payment.provider}</td><td><StatusPill value={payment.status} /></td><td>{formatAddisDateTime(new Date(payment.createdAt))}</td></tr>))}{!invoices.some((invoice) => invoice.payments.length) && <tr><td colSpan={7} className="muted">No payments have been recorded.</td></tr>}</tbody></table></div></section>}
    {selectedInvoice && <div className="modal-backdrop"><section className="modal panel panel-body" role="dialog" aria-modal="true" aria-labelledby="record-payment-title"><div className="panel-head"><div><div id="record-payment-title" className="panel-title">Record invoice payment</div><div className="panel-subtitle">{selectedInvoice.invoiceNumber} · outstanding {money(selectedInvoice.totalCents - selectedInvoice.paidAmountCents)}</div></div><button className="button small secondary" onClick={() => setSelectedInvoice(null)}>Close</button></div><form className="form-stack" onSubmit={recordPayment}><div className="field"><label>Payment method</label><select value={paymentMethod} onChange={(event) => setPaymentMethod(event.target.value)}><option value="CASH">Cash</option><option value="BANK">Bank / approved manual payment</option></select></div><div className="field"><label>Amount (ETB)</label><input type="number" min="0.01" max={(selectedInvoice.totalCents - selectedInvoice.paidAmountCents) / 100} step="0.01" required value={amountBirr} onChange={(event) => setAmountBirr(event.target.value)} /></div><div className="field"><label>External reference <span className="muted">(optional for bank payments)</span></label><input maxLength={120} value={externalReference} onChange={(event) => setExternalReference(event.target.value)} /></div><div className="form-help">Recording a manual payment confirms that billing staff received or verified it according to clinic policy.</div><button className="button" disabled={busy}><Banknote size={14} /> Save payment and update invoice</button></form></section></div>}
    {toast && <div className="toast" role="status" onClick={() => setToast("")}>{toast}</div>}
  </div></PortalShell>;
}
