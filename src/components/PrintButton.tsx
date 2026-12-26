"use client";

import { Printer } from "lucide-react";

export function PrintButton() {
  return <button className="button secondary print-hide" onClick={() => window.print()}><Printer size={14} /> Print</button>;
}
