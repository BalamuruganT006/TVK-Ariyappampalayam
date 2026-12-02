"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { trackComplaint } from "@/lib/actions";
import { hasSupabase, isDevMode } from "@/lib/config";
import { getSignedPhotoUrl } from "@/lib/storage";
import { subscribeToTicketUpdates } from "@/lib/realtime";
import { createClient } from "@/lib/supabase/client";
import type { TrackResult } from "@/lib/types";
import { Badge, Button, Field, TextInput } from "@/components/ui";

type Mode = "ticket" | "phone";

export function TrackForm() {
  const t = useTranslations("track");
  const tCommon = useTranslations("common");
  const tAction = useTranslations("action");
  const tCat = useTranslations("categories");
  const tStatus = useTranslations("status");
  const locale = useLocale();

  const [mode, setMode] = useState<Mode>("ticket");
  const [ticket, setTicket] = useState("");
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<TrackResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [proofUrls, setProofUrls] = useState<string[]>([]);
  const activeTicketRef = useRef<string | null>(null);

  const resolveProofUrls = useCallback(async (paths: string[]) => {
    if (paths.length === 0) return [];
    if (isDevMode() || !hasSupabase()) {
      return paths;
    }
    const supabase = createClient();
    const urls = await Promise.all(
      paths.map((path) => getSignedPhotoUrl(supabase, path, "proof"))
    );
    return urls.filter((url): url is string => Boolean(url));
  }, []);

  const refreshActiveTicket = useCallback(async () => {
    const ticketNo = activeTicketRef.current;
    if (!ticketNo) return;

    const res = await trackComplaint({ ticket: ticketNo });
    if (!res.ok || activeTicketRef.current !== ticketNo) return;

    setResult(res.data);
    const urls = await resolveProofUrls(res.data.proof_photos);
    if (activeTicketRef.current === ticketNo) {
      setProofUrls(urls);
    }
  }, [resolveProofUrls]);

  useEffect(() => {
    const ticketNo = result?.ticket_no ?? null;
    activeTicketRef.current = ticketNo;
    if (!ticketNo || isDevMode() || !hasSupabase()) return;

    let refreshTimer: ReturnType<typeof setTimeout> | null = null;

    const scheduleRefresh = () => {
      if (refreshTimer !== null) return;
      refreshTimer = setTimeout(() => {
        refreshTimer = null;
        void refreshActiveTicket();
      }, 200);
    };

    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        scheduleRefresh();
      }
    };

    const unsubscribe = subscribeToTicketUpdates(
      createClient(),
      ticketNo,
      scheduleRefresh,
      true
    );

    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("online", scheduleRefresh);

    return () => {
      if (refreshTimer !== null) clearTimeout(refreshTimer);
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("online", scheduleRefresh);
      unsubscribe();
    };
  }, [result?.ticket_no, refreshActiveTicket]);

  const search = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setResult(null);
    setProofUrls([]);
    activeTicketRef.current = null;

    const input =
      mode === "ticket"
        ? { ticket: ticket.trim().toUpperCase() }
        : { phone: phone.replace(/\D/g, "") };

    const res = await trackComplaint(input);
    setBusy(false);

    if (!res.ok) {
      setError(errorMessage(res.error));
      return;
    }

    activeTicketRef.current = res.data.ticket_no;
    setResult(res.data);
    setProofUrls(await resolveProofUrls(res.data.proof_photos));
  };

  const errorMessage = (key: string) => {
    if (key === "notFound") return t("notFound");
    if (key === "phoneInvalid" || key === "inputRequired") {
      return t(`errors.${key}`);
    }
    if (key === "notConfigured") return t("errors.notConfigured");
    return tCommon("error");
  };

  return (
    <div className="mt-8 space-y-6">
      <div className="card p-6 sm:p-8">
        <div className="mb-4 grid grid-cols-2 divide-x divide-zinc-200 rounded-lg border border-zinc-200">
          {(["ticket", "phone"] as Mode[]).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => {
                setMode(m);
                setResult(null);
                setError(null);
                setProofUrls([]);
              }}
              className={`min-tap rounded-l-lg px-4 py-2 text-sm font-semibold transition-colors ${
                mode === m
                  ? "bg-primary text-background"
                  : "text-zinc-600 hover:bg-zinc-50"
              }`}
            >
              {m === "ticket" ? t("ticket") : `${t("or")} ${t("phone")}`}
            </button>
          ))}
        </div>

        <form className="space-y-4" onSubmit={search}>
          {mode === "ticket" ? (
            <Field label={t("ticket")} htmlFor="ticket">
              <TextInput
                id="ticket"
                value={ticket}
                onChange={(e) => setTicket(e.target.value)}
                placeholder={t("ticketPlaceholder")}
                className="uppercase"
              />
            </Field>
          ) : (
            <Field label={t("phone")} htmlFor="track-phone">
              <TextInput
                id="track-phone"
                inputMode="numeric"
                maxLength={10}
                value={phone}
                onChange={(e) =>
                  setPhone(e.target.value.replace(/\D/g, "").slice(0, 10))
                }
                placeholder="9876543210"
              />
            </Field>
          )}
          <Button
            type="submit"
            disabled={
              busy || (mode === "ticket" ? ticket.trim().length < 4 : phone.length < 10)
            }
          >
            {busy ? tCommon("loading") : t("submit")}
          </Button>
        </form>

        {error && (
          <p className="mt-4 rounded-lg bg-danger/10 px-4 py-3 text-sm font-medium text-danger">
            {error}
          </p>
        )}
      </div>

      {result && (
        <div className="card overflow-hidden">
          <div className="flex items-center justify-between gap-3 border-b border-zinc-100 bg-bg px-6 py-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
                {result.ticket_no}
              </p>
              <p className="text-sm text-zinc-600">
                {t("ward")}: {result.ward_number} · {result.ward_name_ta}
              </p>
            </div>
            <Badge color={result.status}>{tStatus(result.status)}</Badge>
          </div>

          <dl className="grid grid-cols-1 gap-4 px-6 py-5 sm:grid-cols-2">
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
                {t("category")}
              </dt>
              <dd className="mt-1 font-medium text-foreground">
                {tCat(result.category)}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
                {t("filedOn")}
              </dt>
              <dd className="mt-1 font-medium text-foreground">
                {fmt(result.created_at, locale)}
              </dd>
            </div>
            {result.staff_name && (
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
                  {t("staff")}
                </dt>
                <dd className="mt-1 font-medium text-foreground">
                  {result.staff_name}
                </dd>
              </div>
            )}
            <div className="sm:col-span-2">
              <dt className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
                {t("due")}
              </dt>
              <dd className="mt-1 font-medium text-foreground">
                {fmt(result.due_at, locale)}
              </dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
                {t("description")}
              </dt>
              <dd className="mt-1 text-zinc-700">{result.description}</dd>
            </div>
          </dl>

          <div className="px-6 pb-2">
            <h3 className="text-sm font-semibold text-foreground">
              {t("timeline")}
            </h3>
            <ol className="relative mt-4 space-y-4 border-l border-zinc-200 pl-5">
              {result.updates.map((u, i) => (
                <li key={i} className="relative">
                  <span className="absolute -left-px -translate-x-[21px] rounded-full bg-primary ring-4 ring-white" />
                  <p className="text-sm font-semibold text-foreground">
                    {tAction(u.action)}
                  </p>
                  {u.note && (
                    <p className="text-sm text-zinc-600">{u.note}</p>
                  )}
                  <p className="text-xs text-zinc-400">{fmt(u.created_at, locale)}</p>
                </li>
              ))}
            </ol>
          </div>

          {proofUrls.length > 0 && (
            <div className="px-6 py-5">
              <h3 className="text-sm font-semibold text-foreground">
                {t("proofHint")}
              </h3>
              <div className="mt-3 flex flex-wrap gap-3">
                {proofUrls.map((url, i) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    key={i}
                    src={url}
                    alt={t("proofHint")}
                    className="h-28 w-28 rounded-lg object-cover"
                  />
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function fmt(iso: string, locale: string) {
  return new Intl.DateTimeFormat(locale === "ta" ? "ta-IN" : "en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(iso));
}