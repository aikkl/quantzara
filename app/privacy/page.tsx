import type { Metadata } from "next";
import LegalPage, { Contact } from "@/components/LegalPage";

export const metadata: Metadata = { title: "Privacy policy · QuantZara" };

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy policy">
      <p>
        QuantZara (quantzara.com) is the distributor portal of TradeZara. Distributors pick trading videos from our catalog, post them to
        their own social media accounts and track each post. This policy explains what we collect, why, and how to delete it.
      </p>

      <h2>What we collect</h2>
      <ul>
        <li><strong>Your QuantZara account:</strong> your email address, the name you give us, and your password (stored hashed by our login provider; we never see it).</li>
        <li><strong>Your activity:</strong> the videos you claim, the post links you add, and view counts you report.</li>
        <li>
          <strong>Linked social accounts (Instagram, Facebook, X):</strong> when you choose to link an account we store its account ID, username,
          profile picture and an access token that lets us post for you. Tokens are encrypted (AES-256-GCM). We never see or store your social media passwords.
        </li>
      </ul>

      <h2>How we use Instagram and Facebook data</h2>
      <ul>
        <li><strong>Profile basics</strong> (instagram_business_basic / instagram_basic): to show which account is linked (username and picture) and to know where to post.</li>
        <li><strong>Publishing</strong> (instagram_business_content_publish / instagram_content_publish): to publish a Reel to the account you pick, only when you press <em>Post</em>. We never post on our own.</li>
        <li><strong>Pages</strong> (pages_show_list, pages_read_engagement, business_management): when you log in with Facebook, to find the Instagram accounts connected to the Facebook Pages you manage. We don&apos;t post to your Pages.</li>
      </ul>
      <p>We don&apos;t read your messages, followers or other content, we don&apos;t use your data for ads, and we never sell it.</p>

      <h2>Who else handles your data</h2>
      <ul>
        <li><strong>Supabase</strong> stores your account and our database.</li>
        <li><strong>Cloudflare R2</strong> stores catalog videos and thumbnails.</li>
        <li><strong>Vercel</strong> hosts the website.</li>
        <li><strong>Instagram, Facebook and X</strong> receive the videos and captions you choose to post.</li>
      </ul>

      <h2>How long we keep it</h2>
      <p>
        Linked account tokens are kept until you unlink the account, then deleted immediately. Your account and activity are kept while your account
        is open. You can ask us to delete everything at any time; see <a href="/data-deletion">Delete your data</a>.
      </p>

      <h2>Your choices</h2>
      <ul>
        <li>Unlink any account on the Linked accounts page; its token is deleted at once.</li>
        <li>Remove QuantZara from Instagram (Settings → Apps and websites) or Facebook (Settings → Business integrations) at any time.</li>
        <li>Ask for a copy of your data, a correction, or deletion by contacting us.</li>
      </ul>

      <h2>Children</h2>
      <p>QuantZara is for adults (18+). We don&apos;t knowingly collect data from anyone under 18.</p>

      <h2>Changes</h2>
      <p>If we change this policy we&apos;ll update the date above.</p>

      <h2>Contact</h2>
      <p>Questions or requests: <Contact />.</p>
    </LegalPage>
  );
}
