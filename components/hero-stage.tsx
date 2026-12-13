"use client";

import { motion, useMotionValue, useReducedMotion, useSpring, useTransform } from "framer-motion";
import { Logo } from "./brand";

type Step = [string, string];

/** Landing hero: the logo poster on a glass slab, three step cards floating at different depths. */
export function HeroStage({ steps }: { steps: Step[] }) {
  const reduce = useReducedMotion();
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const sx = useSpring(x, { stiffness: 90, damping: 18 });
  const sy = useSpring(y, { stiffness: 90, damping: 18 });
  const rotY = useTransform(sx, (v) => (reduce ? 0 : v * 12));
  const rotX = useTransform(sy, (v) => (reduce ? 0 : -v * 9));
  const t = (d: number) => ({
    x: useTransform(sx, (v) => (reduce ? 0 : v * d)),
    y: useTransform(sy, (v) => (reduce ? 0 : v * d * 0.8)),
  });
  const l1 = t(26), l2 = t(52), l3 = t(80);

  return (
    <div
      className="relative mx-auto w-full max-w-[600px] aspect-[1.05] sm:aspect-[1.12]"
      style={{ perspective: 1300 }}
      onPointerMove={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        x.set((e.clientX - r.left) / r.width - 0.5);
        y.set((e.clientY - r.top) / r.height - 0.5);
      }}
      onPointerLeave={() => {
        x.set(0);
        y.set(0);
      }}
    >
      <motion.div
        className="absolute inset-[4%_4%_24%_4%] glass rounded-[36px] overflow-hidden flex items-center justify-center bg-white"
        style={{ rotateX: rotX, rotateY: rotY, transformPerspective: 1300, ...l1 }}
        initial={reduce ? false : { opacity: 0, y: 60, rotateX: 18 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 1.1, delay: 0.2, ease: [0.16, 1, 0.3, 1] }}
      >
        <div className="absolute inset-0 bg-white" aria-hidden />
        <Logo className="relative w-full h-auto" />
      </motion.div>

      {steps.slice(0, 3).map(([title, body], i) => {
        const pos = [
          "start-[-2%] bottom-[0%] w-[47%]",
          "end-[-3%] bottom-[6%] w-[47%]",
          "end-[2%] top-[-5%] w-[38%] hidden sm:block",
        ][i];
        const layer = [l2, l3, l2][i];
        return (
          <motion.div
            key={title}
            className={`absolute ${pos}`}
            style={layer}
            initial={reduce ? false : { opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.9, delay: 0.7 + i * 0.15, ease: [0.16, 1, 0.3, 1] }}
          >
            <motion.div
              className="glass rounded-[22px] p-3.5 sm:p-4"
              animate={reduce ? undefined : { y: [0, -8, 0] }}
              transition={{ duration: 5 + i, repeat: Infinity, ease: "easeInOut", delay: i * 0.6 }}
            >
              <span className="num inline-grid size-6 place-items-center rounded-full bg-action text-white text-[12px] font-bold">{i + 1}</span>
              <p className="mt-2 text-[14px] font-bold leading-snug">{title}</p>
              <p className="mt-0.5 text-[12.5px] leading-5 text-ink-2 line-clamp-2">{body}</p>
            </motion.div>
          </motion.div>
        );
      })}
    </div>
  );
}
