import type { Metadata } from "next";
import LegalPage, { Contact } from "@/components/LegalPage";

export const metadata: Metadata = { title: "Delete your data · QuantZara" };

export default function DataDeletionPage() {
  return (
    <LegalPage title="Delete your data">
      <h2>Remove a linked Instagram, Facebook, X or TikTok account</h2>
      <ol>
        <li>Log in to QuantZara and open <a href="/accounts">Linked accounts</a>.</li>
        <li>
          Press <strong>Unlink</strong> next to the account. Its access token and details (for TikTok: your open ID, display name and
          profile picture) are deleted immediately. For TikTok we also ask TikTok to revoke QuantZara&apos;s access.
        </li>
        <li>
          Optionally, also remove QuantZara on the platform: Instagram → Settings → Apps and websites, Facebook → Settings →
          Business integrations, or TikTok → Settings and privacy → Security &amp; permissions → Manage app permissions. That stops all
          access from their side too.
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
