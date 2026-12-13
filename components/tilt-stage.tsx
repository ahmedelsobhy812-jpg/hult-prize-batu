"use client";

import { animate, motion, useMotionTemplate, useMotionValue, useReducedMotion, useSpring, useTransform } from "framer-motion";
import { Check } from "lucide-react";
import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";

type Celebrate = { title: string; sub: string; foot?: string };
type Ctx = { celebrate: (c: Celebrate) => Promise<void>; shake: () => void };
const StageCtx = createContext<Ctx>({ celebrate: async () => {}, shake: () => {} });
export const useAuthCard = () => useContext(StageCtx);

/**
 * The glass login card. One element is rotated (no preserve-3d) so `backdrop-filter` keeps working:
 * pointer tilt + moving specular glare, a shake on errors, and a 180° flip to a "success" face.
 */
export function AuthStage({ children }: { children: React.ReactNode }) {
  const reduce = useReducedMotion();
  const path = usePathname();
  const admin = path.startsWith("/admin-login");
  const ref = useRef<HTMLDivElement>(null);
  const focused = useRef(false);
  const flipped = useRef(false);

  const px = useMotionValue(0); // -1..1
  const py = useMotionValue(0);
  const sx = useSpring(px, { stiffness: 140, damping: 18, mass: 0.6 });
  const sy = useSpring(py, { stiffness: 140, damping: 18, mass: 0.6 });
  const flip = useMotionValue(0);

  const rotateX = useTransform(sy, (v) => (reduce ? 0 : -v * 8));
  const tiltY = useTransform(sx, (v) => (reduce ? 0 : v * 10));
  const rotateY = useTransform([tiltY, flip], ([a, b]: number[]) => a + b);
  const glareX = useTransform(sx, (v) => 50 + v * 50);
  const glareY = useTransform(sy, (v) => 50 + v * 50);
  const glare = useMotionTemplate`radial-gradient(520px circle at ${glareX}% ${glareY}%, rgba(255,255,255,.34), transparent 55%)`;

  const [face, setFace] = useState<"front" | "back">("front");
  const [msg, setMsg] = useState<Celebrate | null>(null);
  const [shakeKey, setShakeKey] = useState(0);

  useEffect(() => {
    const move = (e: PointerEvent) => {
      if (flipped.current || !ref.current) return;
      const r = ref.current.getBoundingClientRect();
      const damp = focused.current ? 0.35 : 1;
      px.set(Math.max(-1.2, Math.min(1.2, ((e.clientX - (r.left + r.width / 2)) / (window.innerWidth / 2)) * 1.6)) * damp);
      py.set(Math.max(-1.2, Math.min(1.2, ((e.clientY - (r.top + r.height / 2)) / (window.innerHeight / 2)) * 1.6)) * damp);
    };
    window.addEventListener("pointermove", move, { passive: true });
    return () => window.removeEventListener("pointermove", move);
  }, [px, py]);

  const celebrate = useCallback(
    async (c: Celebrate) => {
      flipped.current = true;
      px.set(0);
      py.set(0);
      setMsg(c);
      if (reduce) {
        setFace("back");
        return;
      }
      await animate(flip, 180, {
        duration: 1.05,
        ease: [0.65, 0, 0.2, 1],
        onUpdate: (v) => v >= 90 && setFace("back"),
      });
    },
    [flip, px, py, reduce],
  );
  const shake = useCallback(() => setShakeKey((k) => k + 1), []);

  return (
    <StageCtx.Provider value={{ celebrate, shake }}>
      <div className="w-full max-w-[440px]" style={{ perspective: 1400 }}>
        <div key={shakeKey} className={shakeKey ? "shake" : ""}>
          <motion.div
            ref={ref}
            style={{ rotateX, rotateY, transformPerspective: 1400 }}
            onFocusCapture={() => (focused.current = true)}
            onBlurCapture={() => (focused.current = false)}
            initial={reduce ? false : { opacity: 0, y: 40, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.9, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
            className={`glass relative rounded-[32px] p-7 sm:p-9 ${admin ? "ring-1 ring-[#fb0001]/25" : ""}`}
            data-admin={admin || undefined}
          >
            {/* specular glare + top sheen */}
            <motion.div aria-hidden className="pointer-events-none absolute inset-0 rounded-[inherit] mix-blend-soft-light" style={{ background: glare }} />
            <div aria-hidden className="pointer-events-none absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-white/80 to-transparent" />
            {admin && <div aria-hidden className="pointer-events-none absolute -inset-px rounded-[inherit] bg-gradient-to-br from-[#fb0001]/20 via-transparent to-[#dc2f98]/20 mix-blend-overlay" />}

            <div className="grid relative">
              <div className={`[grid-area:1/1] ${face === "front" ? "" : "invisible pointer-events-none"}`} aria-hidden={face !== "front"}>
                {children}
              </div>
              <div className={`[grid-area:1/1] grid place-items-center text-center -scale-x-100 ${face === "back" ? "" : "invisible pointer-events-none"}`} aria-hidden={face !== "back"} role="status">
                {msg && face === "back" && <SuccessFace {...msg} />}
              </div>
            </div>
          </motion.div>
        </div>
      </div>
    </StageCtx.Provider>
  );
}

function SuccessFace({ title, sub, foot }: Celebrate) {
  return (
    <div className="flex flex-col items-center py-8">
      <div className="relative size-28">
        <motion.span
          className="absolute inset-0 rounded-full border-2 border-[#12a06b]/50"
          initial={{ scale: 0.7, opacity: 0.9 }}
          animate={{ scale: 1.9, opacity: 0 }}
          transition={{ duration: 1.3, delay: 0.35, ease: "easeOut" }}
        />
        <motion.span
          className="absolute inset-0 rounded-full bg-gradient-to-br from-[#2fd69a] to-[#0f7a55] shadow-[0_18px_50px_-8px_rgba(18,160,107,.75),inset_0_2px_0_rgba(255,255,255,.4)]"
          initial={{ scale: 0 }}
          animate={{ scale: 1 }}
          transition={{ type: "spring", stiffness: 260, damping: 16, delay: 0.1 }}
        />
        <svg viewBox="0 0 24 24" className="absolute inset-0 size-full p-7 text-white" fill="none" stroke="currentColor" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <motion.path
            d="M5 12.5l4.5 4.5L19 7.5"
            pathLength={1}
            initial={{ pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: 0.55, delay: 0.45, ease: "easeOut" }}
          />
        </svg>
        <Check className="sr-only" />
      </div>
      <motion.h2 className="mt-7 text-[26px] font-bold" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.6, duration: 0.6 }}>
        {title}
      </motion.h2>
      <motion.p className="mt-1.5 text-ink-2 text-[16px]" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.75, duration: 0.6 }}>
        {sub}
      </motion.p>
      {foot && (
        <motion.div className="mt-6 flex items-center gap-2 text-[13.5px] text-ink-3" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1 }}>
          <span className="size-1.5 rounded-full bg-[#12a06b] animate-pulse" />
          {foot}
        </motion.div>
      )}
    </div>
  );
}
