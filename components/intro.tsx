"use client";

import { motion, useReducedMotion } from "framer-motion";
import Image from "next/image";
import { useEffect, useState } from "react";
import { useI18n } from "@/lib/i18n/client";

const KEY = "hp-intro";
const EASE = [0.16, 1, 0.3, 1] as const;

export function Intro() {
  const { t } = useI18n();
  const reduce = useReducedMotion();
  const [active, setActive] = useState(true);
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    const root = document.documentElement;
    if (!root.hasAttribute("data-intro")) {
      setActive(false);
      return;
    }
    const leave = setTimeout(() => setLeaving(true), reduce ? 200 : 3300);
    const key = (e: KeyboardEvent) => e.key === "Escape" && setLeaving(true);
    window.addEventListener("keydown", key);
    return () => {
      clearTimeout(leave);
      window.removeEventListener("keydown", key);
    };
  }, [reduce]);

  const finish = () => {
    try {
      sessionStorage.setItem(KEY, "1");
    } catch {}
    document.documentElement.removeAttribute("data-intro");
    setActive(false);
  };

  if (!active) return null;

  const words = t.brand.name.split(" ");

  return (
    <motion.div
      className="intro fixed inset-0 z-[100] place-items-center overflow-hidden bg-[#05040b] text-white cursor-pointer"
      initial={{ clipPath: "circle(150% at 50% 50%)" }}
      animate={leaving ? { clipPath: "circle(0% at 50% 50%)" } : undefined}
      transition={{ duration: 0.95, ease: [0.76, 0, 0.24, 1] }}
      onAnimationComplete={() => leaving && finish()}
      onClick={() => setLeaving(true)}
      role="presentation"
      dir="ltr"
    >
      {/* colour wash */}
      <motion.div
        aria-hidden
        className="absolute inset-0"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 1.6, delay: 0.3 }}
        style={{
          background:
            "radial-gradient(60vmax 50vmax at 30% 20%, rgba(126,40,139,.55), transparent 65%), radial-gradient(55vmax 45vmax at 78% 82%, rgba(252,50,155,.35), transparent 65%), radial-gradient(50vmax 40vmax at 70% 15%, rgba(70,60,190,.4), transparent 65%)",
        }}
      />

      {/* sweeping brand band */}
      <motion.svg
        aria-hidden
        viewBox="0 0 900 950"
        preserveAspectRatio="none"
        className="absolute inset-y-0 start-0 h-full w-[46%] opacity-90"
        initial={{ clipPath: "inset(0 100% 0 0)" }}
        animate={{ clipPath: "inset(0 0% 0 0)" }}
        transition={{ duration: 1.5, delay: 0.55, ease: EASE }}
      >
        <defs>
          <linearGradient id="intro-band" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#292563" />
            <stop offset=".38" stopColor="#7e288b" />
            <stop offset=".72" stopColor="#dc2f98" />
            <stop offset=".86" stopColor="#fc329b" />
            <stop offset="1" stopColor="#fb0001" />
          </linearGradient>
        </defs>
        <path d="M0 0H900C590 95 412 400 412 950H0Z" fill="url(#intro-band)" />
      </motion.svg>

      {/* opening light line */}
      <motion.span
        aria-hidden
        className="absolute left-1/2 top-1/2 h-px -translate-x-1/2 -translate-y-1/2 bg-gradient-to-r from-transparent via-white to-transparent"
        initial={{ width: 0, opacity: 1 }}
        animate={{ width: "70vw", opacity: [1, 1, 0] }}
        transition={{ duration: 1.1, ease: EASE, times: [0, 0.6, 1] }}
      />

      <div className="relative z-10 flex flex-col items-center text-center px-6">
        <motion.div
          initial={{ opacity: 0, scale: 0.55, filter: "blur(24px)" }}
          animate={{ opacity: 1, scale: 1, filter: "blur(0px)" }}
          transition={{ duration: 1.3, delay: 0.7, ease: EASE }}
          className="relative"
        >
          <motion.span
            aria-hidden
            className="absolute -inset-6 rounded-full border border-white/30"
            initial={{ scale: 0.6, opacity: 0.9 }}
            animate={{ scale: 2.4, opacity: 0 }}
            transition={{ duration: 1.8, delay: 1.1, ease: "easeOut" }}
          />
          <Image src="/brand/emblem.png" alt="" width={104} height={104} priority className="rounded-[26px] shadow-[0_20px_70px_-10px_rgba(220,47,152,.7)]" />
        </motion.div>

        <h1 className="mt-9 flex flex-wrap justify-center gap-x-3 text-[34px] sm:text-[52px] font-extrabold leading-tight" dir={t.brand.name.match(/[؀-ۿ]/) ? "rtl" : "ltr"}>
          {words.map((w, i) => (
            <span key={i} className="overflow-hidden pb-1">
              <motion.span
                className="inline-block"
                initial={{ y: "115%", rotateX: -60, opacity: 0 }}
                animate={{ y: 0, rotateX: 0, opacity: 1 }}
                transition={{ duration: 0.95, delay: 1.35 + i * 0.14, ease: EASE }}
              >
                {w}
              </motion.span>
            </span>
          ))}
        </h1>

        <motion.p
          className="mt-3 max-w-[34ch] text-[15px] sm:text-[17px] text-white/70"
          initial={{ opacity: 0, y: 12, letterSpacing: "0.3em" }}
          animate={{ opacity: 1, y: 0, letterSpacing: "0em" }}
          transition={{ duration: 1.2, delay: 1.9, ease: EASE }}
        >
          {t.brand.full}
        </motion.p>

        <motion.span
          aria-hidden
          className="mt-8 h-[3px] w-40 rounded-full bg-white/15 overflow-hidden"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 1.8 }}
        >
          <motion.span
            className="block h-full w-full origin-left rounded-full bg-gradient-to-r from-[#7e288b] via-[#dc2f98] to-[#fb0001]"
            initial={{ scaleX: 0 }}
            animate={{ scaleX: 1 }}
            transition={{ duration: 1.3, delay: 1.9, ease: [0.5, 0, 0.2, 1] }}
          />
        </motion.span>
      </div>
    </motion.div>
  );
}
