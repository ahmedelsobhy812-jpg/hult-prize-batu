"use client";

import { useEffect, useRef, useState } from "react";
import { Cctv } from "lucide-react";
import { useI18n } from "@/lib/i18n/client";
import { startMonitoringAction, stopMonitoringAction } from "../../actions";

export function MonitorSession({ id }: { id: string }) {
  const { t } = useI18n();
  const [active, setActive] = useState(false);
  const started = useRef(false);

  useEffect(() => {
    let cancelled = false;
    startMonitoringAction(id).then((r) => {
      if (!cancelled && r.ok) {
        started.current = true;
        setActive(true);
      }
    });
    const stop = () => {
      if (started.current) {
        started.current = false;
        stopMonitoringAction(id);
      }
    };
    const ping = setInterval(() => startMonitoringAction(id), 30000);
    window.addEventListener("pagehide", stop);
    return () => {
      cancelled = true;
      clearInterval(ping);
      window.removeEventListener("pagehide", stop);
      stop();
    };
  }, [id]);

  return active ? (
    <span className="inline-flex items-center gap-2 h-10 px-4 rounded-[10px] bg-[#12a06b] text-white text-[14px] font-semibold">
      <Cctv className="size-[18px]" />
      {t.admin.viewing}
    </span>
  ) : null;
}
