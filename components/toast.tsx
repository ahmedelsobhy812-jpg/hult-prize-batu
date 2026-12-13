"use client";

import { AnimatePresence, motion } from "framer-motion";
import { CheckCircle2, AlertCircle, Info } from "lucide-react";
import { useEffect, useState } from "react";

type Toast = { id: number; text: string; tone: "ok" | "danger" | "info" };
const listeners = new Set<(t: Toast) => void>();
let seq = 0;

export function toast(text: string, tone: Toast["tone"] = "ok") {
  const t = { id: ++seq, text, tone };
  listeners.forEach((l) => l(t));
}

export function Toaster() {
  const [items, setItems] = useState<Toast[]>([]);
  useEffect(() => {
    const l = (t: Toast) => {
      setItems((s) => [...s, t]);
      setTimeout(() => setItems((s) => s.filter((x) => x.id !== t.id)), 4000);
    };
    listeners.add(l);
    return () => void listeners.delete(l);
  }, []);
  const Icon = { ok: CheckCircle2, danger: AlertCircle, info: Info };
  return (
    <div className="fixed bottom-4 inset-x-4 sm:inset-x-auto sm:end-4 z-[60] flex flex-col gap-2 items-stretch sm:items-end pointer-events-none" aria-live="polite">
      <AnimatePresence>
        {items.map((t) => {
          const I = Icon[t.tone];
          return (
            <motion.div
              key={t.id}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              className="pointer-events-auto flex items-center gap-2.5 rounded-xl bg-ink text-bg px-4 py-3 text-[14px] shadow-lg max-w-sm"
            >
              <I className={`size-[18px] shrink-0 ${t.tone === "danger" ? "text-[#ff8a9a]" : t.tone === "ok" ? "text-[#5fd3a2]" : ""}`} />
              {t.text}
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
