import Link from "next/link";
import { Brush, CalendarHeart, Droplets, Sparkles } from "lucide-react";
import { PublicFrame } from "@/components/PublicFrame";

export const dynamic = "force-dynamic";

export default function DentalCarePage() {
  return <PublicFrame title="Everyday dental care" subtitle="Simple habits can support oral health. A dental professional can tailor advice to your needs.">
    <div className="about-values">
      <article><Brush size={18} /><strong>Brush twice daily</strong><span>Use fluoride toothpaste and brush for about two minutes. Use a soft brush and clean gently along the gumline.</span></article>
      <article><Sparkles size={18} /><strong>Clean between teeth</strong><span>Clean between your teeth each day with floss or another tool that suits your mouth and dexterity.</span></article>
      <article><Droplets size={18} /><strong>Choose water often</strong><span>Drink water regularly and limit frequent sugary drinks and snacks when you can.</span></article>
      <article><CalendarHeart size={18} /><strong>Arrange dental visits</strong><span>Ask a dentist how often you should have check-ups and which home-care steps fit your situation.</span></article>
    </div>
    <div className="form-help" style={{ marginTop: 22 }}>This is general information and does not replace advice from a qualified dental professional. For severe pain, swelling, injury, or another urgent concern, contact the clinic directly or seek appropriate emergency care. Do not wait for an online appointment.</div>
    <div className="source-list"><strong>Further reading</strong><a href="https://www.ada.org/resources/ada-library/oral-health-topics/home-oral-care" target="_blank" rel="noreferrer">American Dental Association: Home oral care</a><a href="https://www.cdc.gov/oral-health/prevention/oral-health-tips-for-adults.html" target="_blank" rel="noreferrer">CDC: Oral health tips for adults</a></div>
    <div className="public-cta"><div><strong>Need a routine visit?</strong><p>Review the clinic services and request an appointment online.</p></div><Link className="button" href="/register">Book a visit</Link></div>
  </PublicFrame>;
}
