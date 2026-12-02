"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  markWardNotificationRead,
  type WardNotification,
} from "@/lib/admin-actions";

export function WardNotifications({
  notifications,
  locale,
}: {
  notifications: WardNotification[];
  locale: string;
}) {
  const t = useTranslations("admin.notifications");
  const tCat = useTranslations("categories");
  const router = useRouter();
  const [busyId, setBusyId] = useState<string | null>(null);

  if (notifications.length === 0) return null;

  async function dismiss(id: string) {
    setBusyId(id);
    try {
      await markWardNotificationRead(id);
      router.refresh();
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section
      aria-label={t("title")}
      className="card border-primary/25 bg-primary/5 p-4 space-y-3"
    >
      <h2 className="text-sm font-bold text-primary">{t("title")}</h2>
      <ul className="space-y-2">
        {notifications.map((item) => (
          <li
            key={item.id}
            className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-surface px-3 py-2 text-sm shadow-xs"
          >
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono font-semibold text-foreground">
                {item.ticket_no ?? "—"}
              </span>
              {item.category && (
                <span className="text-zinc-600">
                  · {tCat(item.category as Parameters<typeof tCat>[0])}
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              {item.complaint_id && (
                <Link
                  href={`/${locale}/admin/complaints/${item.complaint_id}`}
                  className="rounded-md bg-primary px-3 py-1 text-xs font-semibold text-white hover:bg-primary-dark"
                >
                  {t("open")} →
                </Link>
              )}
              <button
                type="button"
                disabled={busyId === item.id}
                onClick={() => dismiss(item.id)}
                className="rounded-md border border-zinc-200 px-2.5 py-1 text-xs font-medium text-zinc-600 hover:bg-zinc-50 disabled:opacity-50"
              >
                {t("dismiss")}
              </button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
