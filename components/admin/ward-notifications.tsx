"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  markWardNotificationRead,
  type WardNotification,
} from "@/lib/admin-actions";
import { ArrowRightIcon } from "@/components/icons";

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
      className="card-flat border-primary/25 bg-primary/5 p-4 space-y-3"
    >
      <h2 className="text-sm font-bold text-primary">{t("title")}</h2>
      <ul className="space-y-2">
        {notifications.map((item) => (
          <li
            key={item.id}
            className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-control)] bg-surface px-3 py-2 text-sm"
          >
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono font-semibold text-foreground">
                {item.ticket_no ?? "—"}
              </span>
              {item.category && (
                <span className="text-ink-2">
                  · {tCat(item.category as Parameters<typeof tCat>[0])}
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              {item.complaint_id && (
                <Link
                  href={`/${locale}/admin/complaints/${item.complaint_id}`}
                  className="min-tap inline-flex items-center gap-1 rounded-[var(--radius-control)] bg-primary px-3 text-sm font-semibold text-white hover:bg-primary-dark"
                >
                  {t("open")}\n                  <ArrowRightIcon className="h-4 w-4" />
                </Link>
              )}
              <button
                type="button"
                disabled={busyId === item.id}
                onClick={() => dismiss(item.id)}
                className="min-tap rounded-[var(--radius-control)] border border-line px-3 text-sm font-medium text-ink-2 hover:bg-primary-soft/30 disabled:opacity-50"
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
