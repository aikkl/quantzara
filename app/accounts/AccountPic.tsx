"use client";

import { useState } from "react";

/** A linked account's picture; the first letter of its name when there is none or its link has expired. */
export function AccountPic({ url, name }: { url: string | null; name: string }) {
  const [broken, setBroken] = useState(false);
  return (
    <span className="acct-pic" aria-hidden="true">
      {url && !broken ? <img src={url} alt="" referrerPolicy="no-referrer" onError={() => setBroken(true)} /> : name.charAt(0).toUpperCase()}
    </span>
  );
}
