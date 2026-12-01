import Link from "next/link";
import Header from "@/components/Header";

/** Where privacy and deletion requests go (set NEXT_PUBLIC_CONTACT_EMAIL in Vercel). */
export const CONTACT_EMAIL = process.env.NEXT_PUBLIC_CONTACT_EMAIL || "";
export const UPDATED = "December 1, 2026";

export function Contact() {
  return CONTACT_EMAIL
    ? <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
    : <>the contact address on this page</>;
}

// Shared layout for the public Privacy, Terms and Data deletion pages (no login needed).
export default function LegalPage({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <>
      <Header />
      <main className="container legal">
        <p className="eyebrow">QuantZara</p>
        <h1>{title}</h1>
        <p className="muted small">Last updated {UPDATED}</p>
        {children}
        <p className="legal-links">
          <Link href="/privacy">Privacy policy</Link> · <Link href="/terms">Terms of service</Link> · <Link href="/data-deletion">Delete your data</Link>
        </p>
      </main>
    </>
  );
}
