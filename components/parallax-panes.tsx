"use client";

import { motion, useMotionValue, useReducedMotion, useSpring, useTransform } from "framer-motion";
import { useEffect } from "react";

/** Floating glass shards behind the auth card; each drifts at its own depth with the pointer. */
export function ParallaxPanes() {
  const reduce = useReducedMotion();
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const sx = useSpring(x, { stiffness: 60, damping: 20 });
  const sy = useSpring(y, { stiffness: 60, damping: 20 });
  useEffect(() => {
    const m = (e: PointerEvent) => {
      x.set(e.clientX / window.innerWidth - 0.5);
      y.set(e.clientY / window.innerHeight - 0.5);
    };
    window.addEventListener("pointermove", m, { passive: true });
    return () => window.removeEventListener("pointermove", m);
  }, [x, y]);

  const panes = [
    { cls: "top-[14%] end-[8%] size-40 rotate-12 rounded-[36px]", d: 60 },
    { cls: "bottom-[12%] end-[22%] size-28 -rotate-12 rounded-[28px]", d: 90 },
    { cls: "top-[56%] start-[40%] size-20 rotate-45 rounded-[22px] hidden lg:block", d: 120 },
    { cls: "top-[8%] start-[34%] size-24 -rotate-6 rounded-[26px] hidden lg:block", d: 40 },
  ];
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 hidden sm:block">
      {panes.map((p, i) => (
        <Pane key={i} {...p} sx={sx} sy={sy} off={!!reduce} i={i} />
      ))}
    </div>
  );
}

function Pane({ cls, d, sx, sy, off, i }: { cls: string; d: number; sx: ReturnType<typeof useSpring>; sy: ReturnType<typeof useSpring>; off: boolean; i: number }) {
  const tx = useTransform(sx, (v) => (off ? 0 : v * d));
  const ty = useTransform(sy, (v) => (off ? 0 : v * d));
  return (
    <motion.div
      className={`absolute glass ${cls}`}
      style={{ x: tx, y: ty }}
      initial={{ opacity: 0, scale: 0.6 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 1.2, delay: 0.4 + i * 0.12, ease: [0.16, 1, 0.3, 1] }}
    />
  );
}
