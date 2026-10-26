import { redirect } from "next/navigation";
import Header from "@/components/Header";
import { getSession } from "@/lib/supabase/server";
import AccountForm from "./AccountForm";

export default async function AccountPage() {
  const { user, profile } = await getSession();
  if (!user || !profile) redirect("/login");
  return (
    <>
      <Header />
      <main className="narrow">
        <AccountForm profile={profile} />
      </main>
    </>
  );
}
