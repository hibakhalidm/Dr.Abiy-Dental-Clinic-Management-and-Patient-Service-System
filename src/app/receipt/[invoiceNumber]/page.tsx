import { notFound, redirect } from "next/navigation";
import { PrintButton } from "@/components/PrintButton";
import { ServiceName } from "@/components/ServiceText";
import { dashboardPath, getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { formatAddisDateTime } from "@/lib/time";

type Props = { params: Promise<{ invoiceNumber: string }> };

export default async function ReceiptPage({ params }: Props) {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  const { invoiceNumber } = await params;
  const invoice = await prisma.invoice.findUnique({ where: { invoiceNumber }, include: { patient: { select: { id: true, firstName: true, lastName: true, email: true, phone: true } }, items: true, payments: { orderBy: { createdAt: "asc" } } } });
  if (!invoice) notFound();
  if (user.role === "PATIENT" && invoice.patientId !== user.id) redirect(dashboardPath(user.role));
  if (!["PATIENT", "CASHIER", "ADMIN"].includes(user.role)) redirect(dashboardPath(user.role));
  const outstanding = Math.max(0, invoice.totalCents - invoice.paidAmountCents);
  return <main className="receipt-page"><div className="receipt-tools print-hide"><a className="text-link" href={dashboardPath(user.role)}>← Return to portal</a><PrintButton /></div><article className="receipt"><header className="receipt-header"><div><div className="eyebrow">Dr. Abiy Dental Clinic</div><h1>{invoice.status === "PAID" ? "Payment receipt" : "Invoice"}</h1><p>Dental clinic management and patient service system</p></div><div className="receipt-badge">{invoice.status.replaceAll("_", " ")}</div></header><section className="receipt-meta"><div><small>Invoice number</small><strong>{invoice.invoiceNumber}</strong></div><div><small>Issued</small><strong>{formatAddisDateTime(invoice.issuedAt)}</strong></div><div><small>Patient</small><strong>{invoice.patient.firstName} {invoice.patient.lastName}</strong><span>{invoice.patient.email}{invoice.patient.phone ? ` · ${invoice.patient.phone}` : ""}</span></div></section><table className="receipt-table"><thead><tr><th>Service</th><th>Qty</th><th>Unit price</th><th>Amount</th></tr></thead><tbody>{invoice.items.map((item) => <tr key={item.id}><td><ServiceName name={item.description} nameAmharic={item.descriptionAmharic} /></td><td>{item.quantity}</td><td>{(item.unitPriceCents / 100).toLocaleString("en-ET", { minimumFractionDigits: 2 })} ETB</td><td>{(item.lineTotalCents / 100).toLocaleString("en-ET", { minimumFractionDigits: 2 })} ETB</td></tr>)}</tbody></table><section className="receipt-total"><div><span>Invoice total</span><strong>{(invoice.totalCents / 100).toLocaleString("en-ET", { minimumFractionDigits: 2 })} ETB</strong></div><div><span>Paid</span><strong>{(invoice.paidAmountCents / 100).toLocaleString("en-ET", { minimumFractionDigits: 2 })} ETB</strong></div><div className="receipt-balance"><span>Outstanding balance</span><strong>{(outstanding / 100).toLocaleString("en-ET", { minimumFractionDigits: 2 })} ETB</strong></div></section><section className="receipt-payments"><h2>Payment history</h2>{invoice.payments.length ? <table className="receipt-table"><thead><tr><th>Date</th><th>Method</th><th>Reference</th><th>Amount</th><th>Status</th></tr></thead><tbody>{invoice.payments.map((payment) => <tr key={payment.id}><td>{formatAddisDateTime(payment.createdAt)}</td><td>{payment.provider}</td><td>{payment.merchantReference}</td><td>{(payment.amountCents / 100).toLocaleString("en-ET", { minimumFractionDigits: 2 })} ETB</td><td>{payment.status}</td></tr>)}</tbody></table> : <p>No payment has been recorded yet.</p>}</section><footer className="receipt-footer"><strong>Thank you.</strong><span>This document records invoice and payment information in the clinic system.</span><span>For urgent dental problems, contact the clinic directly or an appropriate emergency service.</span></footer></article></main>;
}
