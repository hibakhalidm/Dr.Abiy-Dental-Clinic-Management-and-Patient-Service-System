import type { Metadata } from "next";
import "./globals.css";
import { LanguageProvider } from "@/components/LanguageProvider";

export const metadata: Metadata = {
  title: "Dr. Abiy Dental Clinic | Appointments & Patient Services",
  description: "Explore dental services, request appointments, and keep track of your visit at Dr. Abiy Dental Clinic.",
  applicationName: "Dr. Abiy Dental Clinic",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body><LanguageProvider>{children}</LanguageProvider></body></html>;
}
