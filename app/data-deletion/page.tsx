import type { Metadata } from "next";
import LegalPage, { Contact } from "@/components/LegalPage";

export const metadata: Metadata = { title: "Delete your data · QuantZara" };

export default function DataDeletionPage() {
  return (
    <LegalPage title="Delete your data">
      <h2>Remove a linked Instagram, Facebook or X account</h2>
      <ol>
        <li>Log in to QuantZara and open <a href="/accounts">Linked accounts</a>.</li>
        <li>Press <strong>Unlink</strong> next to the account. Its access token and details are deleted immediately.</li>
        <li>
          Optionally, also remove QuantZara on the platform: Instagram → Settings → Apps and websites, or Facebook → Settings →
          Business integrations. That stops all access from their side too.
        </li>
      </ol>

      <h2>Delete your whole QuantZara account</h2>
      <p>
        Email <Contact /> from the address you signed up with, with the subject <strong>Delete my data</strong>. We delete your account,
        linked accounts and activity within 30 days and confirm by email.
      </p>
    </LegalPage>
  );
}
