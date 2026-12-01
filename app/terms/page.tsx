import type { Metadata } from "next";
import LegalPage, { Contact } from "@/components/LegalPage";

export const metadata: Metadata = { title: "Terms of service · QuantZara" };

export default function TermsPage() {
  return (
    <LegalPage title="Terms of service">
      <p>These terms cover your use of QuantZara (quantzara.com), the distributor portal of TradeZara. By creating an account you agree to them.</p>

      <h2>Your account</h2>
      <ul>
        <li>You must be 18 or older and give accurate details when you apply.</li>
        <li>Keep your login safe. You&apos;re responsible for what happens under your account.</li>
        <li>We may approve, pause or close distributor accounts, for example if these terms are broken.</li>
      </ul>

      <h2>Using catalog videos</h2>
      <ul>
        <li>TradeZara lets approved distributors post catalog videos to their own social media accounts, with the provided captions or your own.</li>
        <li>Don&apos;t edit videos in a misleading way, remove branding, or sell them.</li>
        <li>Follow the rules of each platform you post to (Instagram, Facebook, X and others).</li>
      </ul>

      <h2>Linked accounts and posting</h2>
      <ul>
        <li>When you link a social account you let QuantZara post the videos you choose to it. We only post when you press <em>Post</em>.</li>
        <li>You can unlink at any time on the Linked accounts page.</li>
      </ul>

      <h2>Not financial advice</h2>
      <p>All content is educational. Nothing on QuantZara or in catalog videos is financial advice. Trading carries risk.</p>

      <h2>Liability</h2>
      <p>
        QuantZara is provided as is. We aren&apos;t liable for losses from using it, from platform outages, or from posts removed by a platform,
        to the extent the law allows.
      </p>

      <h2>Changes</h2>
      <p>We may update these terms; we&apos;ll change the date above when we do.</p>

      <h2>Contact</h2>
      <p>Questions: <Contact />.</p>
    </LegalPage>
  );
}
