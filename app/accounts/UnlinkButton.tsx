"use client";

import { useTransition } from "react";
import { unlinkAccount } from "@/app/actions";

export function UnlinkButton({ platform }: { platform: "instagram" | "x" }) {
  const [pending, start] = useTransition();
  return (
    <button className="btn btn-danger btn-sm" disabled={pending} onClick={() => start(async () => { await unlinkAccount(platform); })}>
      {pending ? "Unlinking…" : "Unlink"}
    </button>
  );
}
