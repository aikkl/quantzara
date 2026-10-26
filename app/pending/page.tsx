import Link from "next/link";
import { redirect } from "next/navigation";
import Header from "@/components/Header";
import { getSession } from "@/lib/supabase/server";

export default async function PendingPage() {
  const { user, profile } = await getSession();
  if (!user) redirect("/login");
  if (profile && (profile.status === "approved" || profile.role === "admin")) redirect("/catalog");

  const rejected = profile?.status === "rejected";
  return (
    <>
      <Header />
      <main className="narrow">
        <div className="panel stack">
          <p className="eyebrow">Your application</p>
          <h1 style={{ fontSize: "1.7rem" }}>{rejected ? "Not approved this time" : "Thanks for applying"}</h1>
          <p className="muted">
            {rejected
              ? "We couldn't approve your application right now. Reach out to the TradeZara team if you think this is a mistake."
              : "We're reviewing your application. As soon as you're approved, the catalog unlocks here. Check back soon."}
          </p>
          <span className={`badge ${rejected ? "red" : "amber"}`} style={{ justifySelf: "start" }}>
            {rejected ? "Rejected" : "Pending review"}
          </span>
          <Link className="btn btn-ghost" href="/account">Edit my details</Link>
        </div>
      </main>
    </>
  );
}
