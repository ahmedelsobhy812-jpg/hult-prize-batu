"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion, useMotionTemplate, useMotionValue, useReducedMotion, useSpring, useTransform } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import {
  ChartNoAxesCombined, CircleUserRound, ClipboardCheck, FileChartColumn, FilePlus2, Gauge, LayoutDashboard, LogOut, Menu,
  PanelLeftClose, PanelLeftOpen, ScanEye, SlidersHorizontal, UsersRound, X, Megaphone, Inbox, ListChecks, CalendarDays, Bell, FolderKanban, ContactRound, Send,
} from "lucide-react";
import { useI18n } from "@/lib/i18n/client";
import { Emblem } from "./brand";
import { LanguageSwitch, ThemeSwitch } from "./prefs";
import { logoutAction } from "@/app/(auth)/actions";

/** Each section gets an icon that looks like what it does, and its own hue from the brand palette. */
const icons = {
  dashboard: { I: LayoutDashboard, hue: "#7e288b" },
  register: { I: FilePlus2, hue: "#dc2f98" },
  profile: { I: CircleUserRound, hue: "#5b4bd6" },
  settings: { I: SlidersHorizontal, hue: "#6b6f9c" },
  overview: { I: Gauge, hue: "#7e288b" },
  users: { I: UsersRound, hue: "#3d6fe0" },
  monitoring: { I: ScanEye, hue: "#12a06b" },
  registrations: { I: ClipboardCheck, hue: "#dc2f98" },
  analytics: { I: ChartNoAxesCombined, hue: "#e8742a" },
  reports: { I: FileChartColumn, hue: "#fb0001" },
  announcements: { I: Megaphone, hue: "#dc2f98" },
  inbox: { I: Inbox, hue: "#3d6fe0" },
  requirements: { I: ListChecks, hue: "#12a06b" },
  schedule: { I: CalendarDays, hue: "#e8742a" },
  notifications: { I: Bell, hue: "#fb0001" },
  projects: { I: FolderKanban, hue: "#7e288b" },
  startups: { I: ContactRound, hue: "#5b4bd6" },
  messages: { I: Send, hue: "#dc2f98" },
};
export type NavIcon = keyof typeof icons;
export type NavItem = { href: string; label: string; icon: NavIcon; exact?: boolean };

export function AppShell({
  nav, name, roleLabel, topExtra, loginHref = "/login", children,
}: { nav: NavItem[]; name: string; roleLabel: string; topExtra?: React.ReactNode; loginHref?: string; children: React.ReactNode }) {
  const { t } = useI18n();
  const path = usePathname();
  const router = useRouter();
  const [collapsed, setCollapsed] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    try {
      setCollapsed(localStorage.getItem("hp-sidebar") === "1");
    } catch {}
  }, []);
  useEffect(() => setOpen(false), [path]);

  const toggle = () => {
    setCollapsed((c) => {
      try {
        localStorage.setItem("hp-sidebar", c ? "0" : "1");
      } catch {}
      return !c;
    });
  };

  const isActive = (i: NavItem) => (i.exact ? path === i.href : path === i.href || path.startsWith(i.href + "/"));

  const logout = async () => {
    await logoutAction();
    router.replace(loginHref);
    router.refresh();
  };

  const navList = (mini: boolean, idPrefix: string) => (
    <nav className="flex flex-col gap-1 px-3">
      {nav.map((i) => (
        <NavLink key={i.href} item={i} active={isActive(i)} mini={mini} idPrefix={idPrefix} />
      ))}
    </nav>
  );

  const footer = (mini: boolean) => (
    <div className={`border-t border-line p-3 flex shrink-0 ${mini ? "flex-col items-center gap-2" : "items-center gap-3"}`}>
      {!mini && (
        <div className="min-w-0 flex-1 ps-1.5">
          <p className="truncate text-[14px] font-semibold">{name}</p>
          <p className="text-[12.5px] text-ink-3">{roleLabel}</p>
        </div>
      )}
      <button onClick={logout} title={t.common.logout} aria-label={t.common.logout} className="size-9 grid place-items-center rounded-[10px] text-ink-3 hover:text-danger hover:bg-danger-soft transition-colors">
        <LogOut className="size-[18px] flip-rtl" />
      </button>
    </div>
  );

  return (
    <div className="min-h-dvh flex">
      <motion.div
        initial={false}
        animate={{ width: collapsed ? 96 : 272 }}
        transition={{ duration: 0.45, ease: [0.32, 0.72, 0, 1] }}
        className="hidden lg:block shrink-0 sticky top-0 h-dvh p-3 no-print"
        style={{ perspective: 1100 }}
      >
        <TiltPanel className="h-full flex flex-col rounded-[28px] glass overflow-hidden">
          <div className={`h-[72px] flex items-center shrink-0 ${collapsed ? "justify-center" : "px-5 gap-3"}`}>
            <motion.span whileHover={{ rotate: -8, scale: 1.08 }} transition={{ type: "spring", stiffness: 300, damping: 14 }}>
              <Emblem size={36} className="shadow-[0_8px_20px_-6px_rgba(220,47,152,.6)]" />
            </motion.span>
            {!collapsed && <span className="font-bold text-[15px] truncate leading-tight">{t.brand.name}</span>}
          </div>
          <div className="flex-1 overflow-y-auto overflow-x-hidden pt-1 [scrollbar-width:none]">{navList(collapsed, "d")}</div>
          <div className={`px-3 pb-2 ${collapsed ? "flex justify-center" : ""}`}>
            <button
              onClick={toggle}
              aria-label={collapsed ? t.nav.expand : t.nav.collapse}
              title={collapsed ? t.nav.expand : t.nav.collapse}
              className={`h-10 rounded-[14px] text-ink-3 hover:text-ink hover:bg-surface-2 flex items-center gap-3 text-[13.5px] font-semibold transition-colors ${collapsed ? "w-10 justify-center" : "w-full px-3.5"}`}
            >
              {collapsed ? <PanelLeftOpen className="size-[18px] flip-rtl" /> : <PanelLeftClose className="size-[18px] flip-rtl" />}
              {!collapsed && t.nav.collapse}
            </button>
          </div>
          {footer(collapsed)}
        </TiltPanel>
      </motion.div>

      <AnimatePresence>
        {open && (
          <>
            <motion.div
              key="backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              className="fixed inset-0 z-40 bg-black/45 backdrop-blur-sm lg:hidden"
              onClick={() => setOpen(false)}
            />
            <motion.aside
              key="drawer"
              initial={{ x: "var(--drawer-from)" }}
              animate={{ x: 0 }}
              exit={{ x: "var(--drawer-from)" }}
              transition={{ duration: 0.4, ease: [0.32, 0.72, 0, 1] }}
              className="fixed inset-y-0 start-0 z-50 w-[280px] max-w-[85vw] flex flex-col glass rounded-e-[28px] lg:hidden [--drawer-from:-100%] rtl:[--drawer-from:100%]"
              role="dialog"
              aria-modal="true"
              aria-label={t.nav.menu}
            >
              <div className="h-16 flex items-center justify-between px-4">
                <span className="flex items-center gap-2.5"><Emblem size={30} /><span className="font-bold">{t.brand.name}</span></span>
                <button onClick={() => setOpen(false)} aria-label={t.common.close} className="size-9 grid place-items-center rounded-[10px] hover:bg-surface"><X className="size-5" /></button>
              </div>
              <div className="flex-1 overflow-y-auto pt-2">{navList(false, "m")}</div>
              <div className="px-4 py-3 flex items-center gap-2 border-t border-line"><ThemeSwitch /><LanguageSwitch /></div>
              {footer(false)}
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-16 flex items-center gap-3 px-4 sm:px-6 border-b border-line bg-bg/50 backdrop-blur-2xl backdrop-saturate-150 no-print">
          <button onClick={() => setOpen(true)} aria-label={t.nav.menu} className="lg:hidden size-9 -ms-1 grid place-items-center rounded-[10px] hover:bg-surface">
            <Menu className="size-5" />
          </button>
          <div className="flex-1" />
          {topExtra}
          <div className="hidden lg:flex items-center gap-2">
            <ThemeSwitch />
            <LanguageSwitch />
          </div>
        </header>
        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 lg:py-8">{children}</main>
      </div>
    </div>
  );
}

export function PageHeader({ title, lead, actions }: { title: string; lead?: string; actions?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
      <div className="min-w-0">
        <h1 className="text-[24px] sm:text-[28px] font-bold leading-tight">{title}</h1>
        {lead && <p className="mt-1.5 text-ink-2 max-w-[70ch]">{lead}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

/** Glass panel that leans toward the pointer and carries a moving specular highlight. */
function TiltPanel({ className = "", children }: { className?: string; children: React.ReactNode }) {
  const reduce = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const sx = useSpring(x, { stiffness: 160, damping: 20 });
  const sy = useSpring(y, { stiffness: 160, damping: 20 });
  const rotateY = useTransform(sx, (v) => (reduce ? 0 : v * 7));
  const rotateX = useTransform(sy, (v) => (reduce ? 0 : -v * 4));
  const gx = useTransform(sx, (v) => 50 + v * 60);
  const gy = useTransform(sy, (v) => 50 + v * 60);
  const sheen = useMotionTemplate`radial-gradient(380px circle at ${gx}% ${gy}%, rgba(255,255,255,.22), transparent 60%)`;
  return (
    <motion.div
      ref={ref}
      className={`relative ${className}`}
      style={{ rotateX, rotateY, transformPerspective: 1100, transformOrigin: "center" }}
      onPointerMove={(e) => {
        const r = ref.current!.getBoundingClientRect();
        x.set(((e.clientX - r.left) / r.width - 0.5) * 2);
        y.set(((e.clientY - r.top) / r.height - 0.5) * 2);
      }}
      onPointerLeave={() => {
        x.set(0);
        y.set(0);
      }}
    >
      <motion.div aria-hidden className="pointer-events-none absolute inset-0 rounded-[inherit] mix-blend-soft-light z-10" style={{ background: sheen }} />
      {children}
    </motion.div>
  );
}

function NavLink({ item, active, mini, idPrefix }: { item: NavItem; active: boolean; mini: boolean; idPrefix: string }) {
  const { I, hue } = icons[item.icon];
  const reduce = useReducedMotion();
  const mx = useMotionValue(0);
  const my = useMotionValue(0);
  const nx = useSpring(mx, { stiffness: 300, damping: 22 });
  const ny = useSpring(my, { stiffness: 300, damping: 22 });
  const spx = useTransform(nx, (v) => 50 + v * 50);
  const spy = useTransform(ny, (v) => 50 + v * 50);
  const spot = useMotionTemplate`radial-gradient(120px circle at ${spx}% ${spy}%, color-mix(in srgb, ${hue} 22%, transparent), transparent 70%)`;
  const dx = useTransform(nx, (v) => (reduce ? 0 : v * 4));
  const dy = useTransform(ny, (v) => (reduce ? 0 : v * 3));
  return (
    <motion.div
      style={{ x: dx, y: dy }}
      onPointerMove={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        mx.set(((e.clientX - r.left) / r.width - 0.5) * 2);
        my.set(((e.clientY - r.top) / r.height - 0.5) * 2);
      }}
      onPointerLeave={() => {
        mx.set(0);
        my.set(0);
      }}
      whileTap={{ scale: 0.97 }}
    >
      <Link
        href={item.href}
        title={mini ? item.label : undefined}
        aria-current={active ? "page" : undefined}
        className={`group relative flex items-center gap-3 h-[52px] rounded-[18px] text-[14.5px] font-semibold transition-colors duration-200 ${mini ? "justify-center px-0" : "px-2.5"} ${active ? "text-ink" : "text-ink-2 hover:text-ink"}`}
      >
        {active && (
          <motion.span
            layoutId={`nav-active-${idPrefix}`}
            className="absolute inset-0 rounded-[18px] bg-surface-2 shadow-[inset_0_1px_0_rgba(255,255,255,.35),0_6px_18px_-8px_rgba(41,37,99,.35)] ring-1 ring-line-strong"
            transition={{ type: "spring", stiffness: 420, damping: 34 }}
          />
        )}
        {!active && <motion.span aria-hidden className="absolute inset-0 rounded-[18px] opacity-0 group-hover:opacity-100 transition-opacity" style={{ background: spot }} />}
        <motion.span
          className="relative size-9 shrink-0 grid place-items-center rounded-[12px] text-white"
          style={{
            background: active ? `linear-gradient(145deg, color-mix(in srgb, ${hue} 80%, white), ${hue})` : `color-mix(in srgb, ${hue} 14%, transparent)`,
            color: active ? "#fff" : hue,
            boxShadow: active ? `0 8px 18px -6px ${hue}, inset 0 1px 0 rgba(255,255,255,.45)` : "inset 0 1px 0 rgba(255,255,255,.25)",
          }}
          whileHover={reduce ? undefined : { scale: 1.12, rotate: -6 }}
          transition={{ type: "spring", stiffness: 380, damping: 16 }}
        >
          <I className="size-[19px]" strokeWidth={2} />
        </motion.span>
        {!mini && <span className="relative truncate">{item.label}</span>}
      </Link>
    </motion.div>
  );
}
