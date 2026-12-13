"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Wifi, WifiOff } from "lucide-react";
import { useEffect, useState } from "react";
import { useI18n } from "@/lib/i18n/client";

export function useOnline() {
  const [online, setOnline] = useState(true);
  useEffect(() => {
    setOnline(navigator.onLine);
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, []);
  return online;
}

export function ConnectionBanner() {
  const { t } = useI18n();
  const online = useOnline();
  const [restored, setRestored] = useState(false);
  const [wasOffline, setWasOffline] = useState(false);

  useEffect(() => {
    if (!online) setWasOffline(true);
    else if (wasOffline) {
      setRestored(true);
      setWasOffline(false);
      const id = setTimeout(() => setRestored(false), 3000);
      return () => clearTimeout(id);
    }
  }, [online, wasOffline]);

  const show = !online || restored;
  return (
    <AnimatePresence>
      {show && (
        <motion.div
          initial={{ height: 0 }}
          animate={{ height: "auto" }}
          exit={{ height: 0 }}
          transition={{ duration: 0.2 }}
          className="sticky top-0 z-[70] overflow-hidden no-print"
          role="status"
        >
          <div className={`flex items-center justify-center gap-2 px-4 py-2.5 text-[14px] font-semibold text-white ${online ? "bg-[#0f7a55]" : "bg-[#c8102e]"}`}>
            {online ? <Wifi className="size-4" /> : <WifiOff className="size-4" />}
            <span>{online ? t.net.online : t.net.offline}</span>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
