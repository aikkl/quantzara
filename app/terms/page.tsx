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
        <li>
          Catalog videos are provided by TradeZara. While you are an approved distributor, TradeZara gives you a non-exclusive,
          non-transferable license to post the catalog videos you claim to social media accounts you own or are authorized to manage,
          with the provided caption or your own.
        </li>
        <li>Each catalog style is worked by one distributor at a time, and each video is claimed by one distributor, so the same video isn&apos;t posted by several people.</li>
        <li>Don&apos;t edit videos in a misleading way, remove branding, or sell them.</li>
        <li>Follow the rules of each platform you post to (Instagram, Facebook, X, TikTok and others), including their community guidelines.</li>
      </ul>

      <h2>Linked accounts and posting</h2>
      <ul>
        <li>Only link accounts you own or are authorized to manage.</li>
        <li>When you link a social account you let QuantZara post the videos you choose to it. We only post when you press <em>Post</em>.</li>
        <li>You can unlink at any time on the Linked accounts page.</li>
      </ul>

      <h2>Posting to TikTok</h2>
      <ul>
        <li>
          You link TikTok by logging in on TikTok and approving QuantZara. Your use of TikTok is covered by TikTok&apos;s own{" "}
          <a href="https://www.tiktok.com/legal/page/global/terms-of-service/en" target="_blank" rel="noopener noreferrer">Terms of Service</a> and{" "}
          <a href="https://www.tiktok.com/community-guidelines" target="_blank" rel="noopener noreferrer">Community Guidelines</a>.
        </li>
        <li>
          Every TikTok post is made by you: before each post you choose who can see it, whether comments, Duet and Stitch are allowed, and whether
          to disclose commercial content. QuantZara never posts to TikTok on its own or on a schedule.
        </li>
        <li>
          By posting to TikTok you agree to TikTok&apos;s{" "}
          <a href="https://www.tiktok.com/legal/page/global/music-usage-confirmation/en" target="_blank" rel="noopener noreferrer">Music Usage Confirmation</a>,
          and, if you mark a post as branded content, TikTok&apos;s{" "}
          <a href="https://www.tiktok.com/legal/page/global/bc-policy/en" target="_blank" rel="noopener noreferrer">Branded Content Policy</a>.
        </li>
        <li>
          You can remove QuantZara&apos;s access at any time with <strong>Unlink</strong> on the Linked accounts page, or in TikTok under
          Settings and privacy → Security &amp; permissions → Manage app permissions.
        </li>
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
