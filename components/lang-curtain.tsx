"use client";

import { AnimatePresence, motion } from "framer-motion";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";

const YEAR = 60 * 60 * 24 * 365;
const EVENT = "hp:locale";
const STRIPS = 6;
const EASE = [0.76, 0, 0.24, 1] as const;

export type Loc = "ar" | "en";

/** Ask the mounted <LangCurtain/> to run the cinematic switch. Returns false when it isn't mounted. */
export function requestLocale(to: Loc) {
  const ev = new CustomEvent(EVENT, { detail: to, cancelable: true });
  window.dispatchEvent(ev);
  return ev.defaultPrevented;
}

const LABEL: Record<Loc, { big: string; small: string }> = {
  en: { big: "English", small: "Switching language" },
  ar: { big: "العربية", small: "تغيير اللغة" },
};

export function LangCurtain() {
  const router = useRouter();
  const [to, setTo] = useState<Loc | null>(null);
  const [phase, setPhase] = useState<"in" | "hold" | "out">("in");
  const [pending, start] = useTransition();
  const refreshed = useRef(false);
  const covered = useRef(false);

  const begin = useCallback((next: Loc) => {
    refreshed.current = false;
    covered.current = false;
    setPhase("in");
    setTo(next);
  }, []);

  useEffect(() => {
    const on = (e: Event) => {
      const next = (e as CustomEvent<Loc>).detail;
      e.preventDefault();
      setTo((cur) => {
        if (cur) return cur;
        begin(next);
        return next;
      });
    };
    window.addEventListener(EVENT, on);
    return () => window.removeEventListener(EVENT, on);
  }, [begin]);

  // curtain fully closed → flip language under it, refresh server components
  const onCovered = () => {
    if (!to || covered.current) return;
    covered.current = true;
    document.cookie = `locale=${to}; path=/; max-age=${YEAR}; samesite=lax`;
    document.documentElement.lang = to;
    document.documentElement.dir = to === "ar" ? "rtl" : "ltr";
    setPhase("hold");
    refreshed.current = true;
    start(() => router.refresh());
  };

  // once the refresh settled (and we held long enough) → open the curtain
  useEffect(() => {
    if (phase !== "hold" || !refreshed.current || pending) return;
    const id = setTimeout(() => setPhase("out"), 520);
    return () => clearTimeout(id);
  }, [phase, pending]);

  return (
    <AnimatePresence onExitComplete={() => setPhase("in")}>
      {to && (
        <div className="fixed inset-0 z-[90] pointer-events-auto" dir="ltr" aria-hidden>
          <div className="absolute inset-0 flex">
            {Array.from({ length: STRIPS }).map((_, i) => (
              <motion.div
                key={i}
                className="h-full flex-1 bg-brand-gradient"
                style={{ originY: phase === "out" ? 0 : 1, backgroundSize: `${STRIPS * 100}% 100%`, backgroundPosition: `${(i / (STRIPS - 1)) * 100}% 0`, backgroundImage: "linear-gradient(115deg,#292563 0%,#7e288b 35%,#dc2f98 70%,#fb0001 100%)" }}
                initial={{ scaleY: 0 }}
                animate={{ scaleY: phase === "out" ? 0 : 1 }}
                transition={{ duration: 0.65, delay: (phase === "out" ? STRIPS - 1 - i : i) * 0.055, ease: EASE }}
                onAnimationComplete={() => {
                  if (phase === "in" && i === STRIPS - 1) onCovered();
                  if (phase === "out" && i === 0) setTo(null);
                }}
              />
            ))}
          </div>
          <motion.div
            className="absolute inset-0 grid place-items-center text-white"
            initial={{ opacity: 0 }}
            animate={{ opacity: phase === "out" ? 0 : 1 }}
            transition={{ duration: 0.35, delay: phase === "out" ? 0 : 0.45 }}
          >
            <div className="flex flex-col items-center gap-4">
              <motion.div initial={{ scale: 0.6, filter: "blur(14px)" }} animate={{ scale: 1, filter: "blur(0px)" }} transition={{ duration: 0.7, delay: 0.5 }}>
                <Image src="/brand/emblem.png" alt="" width={64} height={64} className="rounded-2xl shadow-2xl" />
              </motion.div>
              <motion.p
                key={to}
                className="text-[44px] sm:text-[60px] font-extrabold leading-none"
                initial={{ y: 30, opacity: 0, filter: "blur(12px)" }}
                animate={{ y: 0, opacity: 1, filter: "blur(0px)" }}
                transition={{ duration: 0.8, delay: 0.55, ease: [0.16, 1, 0.3, 1] }}
                dir={to === "ar" ? "rtl" : "ltr"}
              >
                {LABEL[to].big}
              </motion.p>
              <p className="text-[13px] tracking-[0.3em] uppercase text-white/70">{pending ? "· · ·" : ""}</p>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
