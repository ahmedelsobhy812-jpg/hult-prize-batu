"use client";

import { useEffect, useState } from "react";
import { fmtClock } from "@/lib/format";

export function ElapsedText({ since }: { since: string }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  return <span className="num font-semibold text-ok" dir="ltr">{fmtClock((now - new Date(since).getTime()) / 1000)}</span>;
}
