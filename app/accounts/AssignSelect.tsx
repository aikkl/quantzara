"use client";

import { useState, useTransition } from "react";
import { LANES } from "@/lib/lanes";
import type { Category } from "@/lib/types";
import { assignAccount } from "./actions";

/** Which catalog a linked account belongs to. An assigned account only shows in that catalog. */
export function AssignSelect({ accountId, label, value }: { accountId: string; label: string; value: Category | null }) {
  const [current, setCurrent] = useState<string>(value ?? "");
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  return (
    <select
      className={`select acct-assign ${current ? "on" : ""}`}
      aria-label={`Catalog for ${label}`}
      title={error ?? (current ? "Only shows in this catalog" : "Shows in every catalog")}
      value={current}
      disabled={pending}
      onChange={(e) => {
        const next = e.target.value, before = current;
        setCurrent(next);
        start(async () => {
          const r = await assignAccount(accountId, (next || null) as Category | null);
          if (!r.ok) { setCurrent(before); setError(r.message); } else setError(null);
        });
      }}
    >
      <option value="">All catalogs</option>
      {LANES.map((l) => <option key={l.id} value={l.id}>{l.title}</option>)}
    </select>
  );
}
