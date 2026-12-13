
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";

export function NavigationProgress() {
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const [visible, setVisible] = useState(false);
  const [progress, setProgress] = useState(0);

  const progressRef = useRef(0);
  const startedRef = useRef(false);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const finishRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const initialRouteRef = useRef(true);

  const start = useCallback(() => {
    if (finishRef.current) clearTimeout(finishRef.current);

    if (intervalRef.current) clearInterval(intervalRef.current);

    startedRef.current = true;
    progressRef.current = 10;
    setProgress(10);
    setVisible(true);

    intervalRef.current = setInterval(() => {
      progressRef.current = Math.min(
        progressRef.current + Math.random() * 8,
        90
      );
      setProgress(progressRef.current);
    }, 180);
  }, []);

  const finish = useCallback(() => {
    if (!startedRef.current) return;

    if (intervalRef.current) clearInterval(intervalRef.current);

    progressRef.current = 100;
    setProgress(100);

    finishRef.current = setTimeout(() => {
      setVisible(false);
      setProgress(0);
      progressRef.current = 0;
      startedRef.current = false;
    }, 300);
  }, []);

  useEffect(() => {
    const handleClick = (event: MouseEvent) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) return;

      const target = event.target as HTMLElement;
      const link = target.closest("a[href]") as HTMLAnchorElement | null;

      if (!link) return;

      if (
        link.target === "_blank" ||
        link.hasAttribute("download") ||
        link.getAttribute("href")?.startsWith("#") ||
        link.getAttribute("href")?.startsWith("mailto:") ||
        link.getAttribute("href")?.startsWith("tel:")
      ) return;

      const destination = new URL(link.href, window.location.href);

      if (destination.origin !== window.location.origin) return;

      if (destination.href === window.location.href) return;

      start();
    };

    document.addEventListener("click", handleClick, true);

    return () => {
      document.removeEventListener("click", handleClick, true);
    };
  }, [start]);

  useEffect(() => {
    if (initialRouteRef.current) {
      initialRouteRef.current = false;
      return;
    }

    finish();
  }, [pathname, searchParams, finish]);

  useEffect(() => {
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
      if (finishRef.current) clearTimeout(finishRef.current);
    };
  }, []);

  if (!visible) return null;

  return (
    <div className="navigation-progress" aria-hidden="true">
      <div
        className="navigation-progress__bar"
        style={{ width: `${progress}%` }}
      />
    </div>
  );
}
