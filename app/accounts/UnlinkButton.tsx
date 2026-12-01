"use client";

import { useTransition } from "react";
import { unlinkAccount } from "@/app/actions";

export function UnlinkButton({ accountId, label }: { accountId: string; label: string }) {
  const [pending, start] = useTransition();
  return (
    <button
      className="btn btn-ghost btn-sm"
      disabled={pending}
      aria-label={`Unlink ${label}`}
      onClick={() => { if (confirm(`Unlink ${label}?`)) start(async () => { await unlinkAccount(accountId); }); }}
    >
      {pending ? "Unlinking…" : "Unlink"}
    </button>
  );
}
