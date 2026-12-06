"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";

const DELAY_MS = 120;

export function NavigationProgress({ label }: { label: string }) {
  const pathname = usePathname();
  const [pendingPath, setPendingPath] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const visible = pendingPath === pathname;

  useEffect(() => {
    const clear = () => {
      if (timer.current) {
        clearTimeout(timer.current);
        timer.current = null;
      }
    };

    const start = () => {
      if (timer.current) return;
      timer.current = setTimeout(() => {
        timer.current = null;
        setPendingPath(pathname);
      }, DELAY_MS);
    };

    const onClick = (event: MouseEvent) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }

      const anchor = (event.target as Element | null)?.closest("a[href]");
      if (!anchor) return;

      const link = anchor as HTMLAnchorElement;
      if (link.target === "_blank" || link.hasAttribute("download")) return;

      const url = new URL(link.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      if (
        url.pathname === window.location.pathname &&
        url.search === window.location.search
      ) {
        return;
      }

      start();
    };

    document.addEventListener("click", onClick, true);
    window.addEventListener("popstate", start);
    return () => {
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("popstate", start);
      clear();
    };
  }, [pathname]);

  return (
    <div aria-hidden={!visible} className="nav-progress">
      {visible && (
        <>
          <div className="nav-progress__bar" />
          <span role="status" aria-live="polite" className="sr-only">
            {label}
          </span>
        </>
      )}
    </div>
  );
}
