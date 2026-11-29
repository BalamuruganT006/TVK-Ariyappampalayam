"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

const labels = {
  en: "Auto-updating every 15 seconds",
  ta: "ஒவ்வொரு 15 விநாடிகளுக்கும் தானாகப் புதுப்பிக்கப்படும்",
};

export function DashboardAutoRefresh({ locale }: { locale: string }) {
  const router = useRouter();

  useEffect(() => {
    const intervalId = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        router.refresh();
      }
    }, 15_000);

    return () => window.clearInterval(intervalId);
  }, [router]);

  return (
    <p
      role="status"
      className="inline-flex items-center gap-2 rounded-full border border-zinc-200 bg-surface px-3 py-1.5 text-xs font-medium text-zinc-500"
    >
      <span
        aria-hidden="true"
        className="h-2 w-2 animate-pulse rounded-full bg-success"
      />
      {locale === "ta" ? labels.ta : labels.en}
    </p>
  );
}
