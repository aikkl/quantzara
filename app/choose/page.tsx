import { redirect } from "next/navigation";
import Header from "@/components/Header";
import { requireApproved } from "@/lib/supabase/server";
import StylePicker from "./StylePicker";

export default async function ChoosePage() {
  const { profile } = await requireApproved();
  if (profile.content_style) redirect("/catalog");

  return (
    <>
      <Header />
      <main className="container" style={{ paddingTop: 40 }}>
        <p className="eyebrow">You&apos;re approved</p>
        <h1 style={{ fontSize: "clamp(1.8rem, 3.4vw, 2.6rem)" }}>Pick your content style</h1>
        <p className="section-blurb">
          You&apos;ll post one style at a time. Once you pick, your catalog shows only that style until you opt out.
        </p>
        <StylePicker />
      </main>
    </>
  );
}
