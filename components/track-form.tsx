"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import { trackComplaint } from "@/lib/actions";
import { hasSupabase } from "@/lib/config";
import { normalizeIndianPhone } from "@/lib/stability";
import { subscribeToTicketUpdates } from "@/lib/realtime";
import { createClient } from "@/lib/supabase/client";
import type { TrackResult } from "@/lib/types";
import { Alert } from "@/components/alert";
import { EmptyState } from "@/components/empty-state";
import { ErrorState } from "@/components/error-state";
import { SkeletonCard } from "@/components/skeleton";
import {
  CheckIcon,
  ClockIcon,
  MapPinIcon,
  RotateIcon,
  SearchIcon,
} from "@/components/icons";
import { Badge, Button, Field, TextInput } from "@/components/ui";

type Mode = "ticket" | "phone";

const TICKET_PATTERN = /^W-\d{4}-\d{6}$/;

export function TrackForm() {
  const t = useTranslations("track");
  const tCommon = useTranslations("common");
  const locale = useLocale();

  const [mode, setMode] = useState<Mode>("ticket");
  const [ticket, setTicket] = useState("");
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [result, setResult] = useState<TrackResult | null>(null);
  const [errorKey, setErrorKey] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState("");
  const activeTicketRef = useRef<string | null>(null);
  const submitGuard = useRef(false);
  const liveUpdates = hasSupabase();

  const refreshActiveTicket = useCallback(async () => {
    const ticketNo = activeTicketRef.current;
    if (!ticketNo) return;

    const res = await trackComplaint({ ticket: ticketNo });
    if (!res.ok || activeTicketRef.current !== ticketNo) return;

    setResult(res.data);
  }, []);

  useEffect(() => {
    const ticketNo = result?.ticket_no ?? null;
    activeTicketRef.current = ticketNo;
    if (!ticketNo || !hasSupabase()) return;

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

  const validateTicket = (value: string) => {
    return TICKET_PATTERN.test(value.trim().toUpperCase())
      ? ""
      : t("errors.ticketInvalid");
  };

  const validatePhone = (value: string) => {
    return normalizeIndianPhone(value) ? "" : t("errors.phoneInvalid");
  };

  const errorMessage = (key: string) => {
    if (key === "error") return tCommon("error");
    if (key === "notFound") return t("notFound");
    const lookup = t(`errors.${key}`);
    return lookup === `errors.${key}` ? tCommon("error") : lookup;
  };

  const switchMode = (next: Mode) => {
    setMode(next);
    setFieldError("");
    setErrorKey(null);
    setResult(null);
  };

  const search = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitGuard.current) return;

    const normalizedTicket = ticket.trim().toUpperCase();
    const validationError =
      mode === "ticket"
        ? validateTicket(normalizedTicket)
        : validatePhone(phone);
    if (validationError) {
      setFieldError(validationError);
      return;
    }

    submitGuard.current = true;
    setBusy(true);
    setFieldError("");
    setErrorKey(null);
    setResult(null);
    activeTicketRef.current = null;

    const input =
      mode === "ticket"
        ? { ticket: normalizedTicket }
        : { phone: phone.replace(/\D/g, "") };

    try {
      const res = await trackComplaint(input);
      if (!res.ok) {
        setErrorKey(res.error);
        return;
      }
      activeTicketRef.current = res.data.ticket_no;
      setResult(res.data);
    } catch {
      setErrorKey("error");
    } finally {
      submitGuard.current = false;
      setBusy(false);
    }
  };

  const refresh = async () => {
    if (!result || refreshing) return;
    setRefreshing(true);
    try {
      const res = await trackComplaint({ ticket: result.ticket_no });
      if (res.ok) {
        setResult(res.data);
        toast.success(t("updated"));
      } else if (res.error !== "notFound") {
        toast.error(errorMessage(res.error));
      }
    } catch {
      toast.error(tCommon("error"));
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <div className="mt-8 space-y-6">
      <div className="card p-5 sm:p-8">
        <div
          role="group"
          aria-label={t("modeLabel")}
          className="grid grid-cols-2 gap-1 rounded-[var(--radius-control)] border border-line bg-bg p-1"
        >
          {(["ticket", "phone"] as Mode[]).map((m) => {
            const active = mode === m;
            return (
              <button
                key={m}
                type="button"
                aria-pressed={active}
                onClick={() => switchMode(m)}
                className={`min-tap rounded-[calc(var(--radius-control)-2px)] px-3 py-2 text-sm font-semibold transition-[background-color,color,box-shadow] duration-[var(--dur)] ease-[var(--ease)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                  active
                    ? "bg-surface text-primary shadow-sm ring-1 ring-line"
                    : "text-ink-2 hover:bg-surface/70 hover:text-foreground"
                }`}
              >
                {m === "ticket" ? t("ticket") : t("phone")}
              </button>
            );
          })}
        </div>

        <form className="mt-5 space-y-4" onSubmit={search} noValidate>
          {mode === "ticket" ? (
            <Field
              label={t("ticket")}
              htmlFor="ticket"
              hint={t("ticketHint")}
              error={fieldError}
            >
              <TextInput
                id="ticket"
                value={ticket}
                onChange={(e) => {
                  const value = e.target.value.toUpperCase();
                  setTicket(value);
                  if (fieldError) setFieldError(validateTicket(value));
                }}
                onBlur={() => {
                  if (ticket.trim()) setFieldError(validateTicket(ticket));
                }}
                placeholder={t("ticketPlaceholder")}
                autoCapitalize="characters"
                autoCorrect="off"
                spellCheck={false}
                className="font-mono uppercase tracking-wide"
                aria-invalid={Boolean(fieldError)}
              />
            </Field>
          ) : (
            <Field
              label={t("phone")}
              htmlFor="track-phone"
              hint={t("phoneHint")}
              error={fieldError}
            >
              <div className="flex min-h-12 overflow-hidden rounded-[var(--radius-control)] border border-line bg-surface transition focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/15">
                <span className="flex w-16 shrink-0 items-center justify-center border-r border-line bg-bg text-sm font-semibold text-ink-2">
                  +91
                </span>
                <input
                  id="track-phone"
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  autoComplete="tel-national"
                  value={phone}
                  onChange={(e) => {
                    const digits = e.target.value
                      .replace(/\D/g, "")
                      .slice(0, 10);
                    setPhone(digits);
                    if (fieldError) setFieldError(validatePhone(digits));
                  }}
                  onBlur={() => {
                    if (phone.length === 10) setFieldError(validatePhone(phone));
                  }}
                  placeholder="9876543210"
                  aria-invalid={Boolean(fieldError)}
                  className="w-full bg-transparent px-3 py-2.5 text-base text-foreground outline-none placeholder:text-ink-3/70"
                />
              </div>
            </Field>
          )}
          <Button
            type="submit"
            loading={busy}
            loadingText={t("checking")}
            className="min-h-[48px]"
          >
            {t("submit")}
          </Button>
        </form>
      </div>

      {busy && (
        <div aria-hidden="true">
          <SkeletonCard />
          <SkeletonCard className="mt-4" />
        </div>
      )}

      {!busy && errorKey && errorKey !== "notFound" && (
        <ErrorState
          title={errorMessage(errorKey)}
          action={
            <Button
              type="button"
              variant="secondary"
              fullWidth={false}
              onClick={() => setErrorKey(null)}
            >
              {t("tryAgain")}
            </Button>
          }
        />
      )}

      {!busy && errorKey === "notFound" && (
        <EmptyState
          title={t("notFoundTitle")}
          description={t("notFoundHint")}
          icon={<SearchIcon size={24} />}
          action={
            <Button
              type="button"
              variant="secondary"
              fullWidth={false}
              onClick={() => setErrorKey(null)}
            >
              {t("tryAgain")}
            </Button>
          }
        />
      )}

      {!busy && result && (
        <ResultCard
          result={result}
          locale={locale}
          liveUpdates={liveUpdates}
          refreshing={refreshing}
          onRefresh={refresh}
        />
      )}
    </div>
  );
}

function ResultCard({
  result,
  locale,
  liveUpdates,
  refreshing,
  onRefresh,
}: {
  result: TrackResult;
  locale: string;
  liveUpdates: boolean;
  refreshing: boolean;
  onRefresh: () => void;
}) {
  const t = useTranslations("track");
  const tAction = useTranslations("action");
  const tCat = useTranslations("categories");
  const tStatus = useTranslations("status");
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const overdue =
    new Date(result.due_at).getTime() < now &&
    !["RESOLVED", "CLOSED", "REJECTED"].includes(result.status);

  const steps = [
    { action: "filed", label: t("stepFiled"), time: result.created_at },
    {
      action: "assigned",
      label: t("stepAssigned"),
      time: findUpdateTime(result, "assigned"),
    },
    {
      action: "in_progress",
      label: t("stepInProgress"),
      time: findUpdateTime(result, "in_progress"),
    },
    {
      action: "resolved",
      label: t("stepResolved"),
      time: findUpdateTime(result, "resolved"),
    },
    {
      action: "closed",
      label: t("stepClosed"),
      time: findUpdateTime(result, "closed"),
    },
  ];

  const currentStage = {
    NEW: 0,
    ASSIGNED: 1,
    IN_PROGRESS: 2,
    RESOLVED: 3,
    CLOSED: 4,
    REJECTED: 0,
  }[result.status];

  const updates = [...result.updates].reverse();

  return (
    <div className="card animate-rise overflow-hidden">
      <div className="flex flex-col gap-4 border-b border-line bg-bg px-5 py-5 sm:flex-row sm:items-start sm:justify-between sm:px-6">
        <div className="min-w-0">
          <p className="font-mono text-xs font-semibold uppercase tracking-[0.14em] text-ink-3">
            {result.ticket_no}
          </p>
          <p className="mt-1 flex items-center gap-1.5 text-sm text-ink-2">
            <MapPinIcon size={15} className="shrink-0 text-primary" />
            <span>
              {t("ward")}: {result.ward_number} · {result.ward_name_ta}
            </span>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge color={result.status}>{tStatus(result.status)}</Badge>
          {overdue && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-danger-soft px-3 py-1 text-xs font-semibold text-danger ring-1 ring-inset ring-danger/15">
              <ClockIcon size={14} />
              {t("overdue")}
            </span>
          )}
          <Button
            type="button"
            variant="ghost"
            fullWidth={false}
            className="w-auto! px-3"
            onClick={onRefresh}
            loading={refreshing}
            loadingText={t("refreshing")}
          >
            <RotateIcon size={16} />
            <span className="hidden sm:inline">{t("refresh")}</span>
            <span className="sr-only sm:hidden">{t("refresh")}</span>
          </Button>
        </div>
      </div>

      <div className="space-y-6 px-5 py-6 sm:px-6">
        <div
          className={`rounded-xl border px-4 py-3.5 ${
            overdue
              ? "border-danger/20 bg-danger-soft"
              : "border-line bg-bg"
          }`}
        >
          <div className="flex items-start gap-3">
            <span
              className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
                overdue
                  ? "bg-danger/10 text-danger"
                  : "bg-accent-soft text-accent-dark"
              }`}
            >
              <ClockIcon size={18} />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-wide text-ink-3">
                {t("due")}
              </p>
              <p
                className={`font-semibold ${
                  overdue ? "text-danger" : "text-foreground"
                }`}
              >
                {fmt(result.due_at, locale)}
              </p>
              <p
                className={`mt-0.5 text-xs ${
                  overdue ? "text-danger/90" : "text-ink-3"
                }`}
              >
                {overdue ? t("overdueNote") : t("dueHint")}
              </p>
            </div>
          </div>
        </div>

        <dl className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2">
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wide text-ink-3">
              {t("category")}
            </dt>
            <dd className="mt-1 font-medium text-foreground">
              {tCat(result.category)}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wide text-ink-3">
              {t("filedOn")}
            </dt>
            <dd className="mt-1 font-medium text-foreground">
              {fmt(result.created_at, locale)}
            </dd>
          </div>
          <div className="sm:col-span-2">
            <dt className="text-xs font-semibold uppercase tracking-wide text-ink-3">
              {t("description")}
            </dt>
            <dd className="mt-1 whitespace-pre-line text-sm leading-relaxed text-ink-2">
              {result.description}
            </dd>
          </div>
        </dl>

        <div className="border-t border-line pt-6">
          <h3 className="text-sm font-semibold text-foreground">
            {t("statusLabel")}
          </h3>
          {result.status === "REJECTED" ? (
            <Alert tone="danger" className="mt-3">
              {t("rejectedNote")}
            </Alert>
          ) : (
            <ol className="mt-4">
              {steps.map((step, index) => {
                const state =
                  index < currentStage
                    ? "complete"
                    : index === currentStage
                      ? "current"
                      : "pending";
                const isLast = index === steps.length - 1;
                return (
                  <li
                    key={step.action}
                    aria-current={state === "current" ? "step" : undefined}
                    className={`relative flex gap-3 ${isLast ? "" : "pb-5"}`}
                  >
                    {!isLast && (
                      <span
                        aria-hidden="true"
                        className={`absolute bottom-0 left-[15px] top-8 w-px ${
                          index < currentStage ? "bg-primary/40" : "bg-line"
                        }`}
                      />
                    )}
                    <span
                      aria-hidden="true"
                      className={`relative z-10 grid h-8 w-8 shrink-0 place-items-center rounded-full border-2 text-xs font-bold ${
                        state === "current"
                          ? "border-primary bg-primary text-white ring-4 ring-primary/15"
                          : state === "complete"
                            ? "border-primary/40 bg-primary-soft text-primary"
                            : "border-line bg-surface text-ink-3"
                      }`}
                    >
                      {state === "complete" ? (
                        <CheckIcon size={14} />
                      ) : (
                        index + 1
                      )}
                    </span>
                    <div className="min-w-0 pt-1">
                      <p
                        className={`flex flex-wrap items-center gap-2 text-sm font-semibold ${
                          state === "pending"
                            ? "text-ink-3"
                            : "text-foreground"
                        }`}
                      >
                        {step.label}
                        {state === "current" && (
                          <span className="rounded-full bg-primary-soft px-2 py-0.5 text-xs font-semibold uppercase tracking-wide text-primary">
                            {t("current")}
                          </span>
                        )}
                      </p>
                      <p className="mt-0.5 text-xs text-ink-3">
                        {step.time ? fmt(step.time, locale) : t("pending")}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </div>

        <div className="border-t border-line pt-6">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="text-sm font-semibold text-foreground">
              {t("timeline")}
            </h3>
            {liveUpdates && (
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-success">
                <span
                  aria-hidden="true"
                  className="h-1.5 w-1.5 rounded-full bg-success"
                />
                {t("liveUpdates")}
              </span>
            )}
          </div>
          {updates.length === 0 ? (
            <p className="mt-3 text-sm text-ink-3">{t("noActivity")}</p>
          ) : (
            <ol className="mt-4 border-l border-line pl-5">
              {updates.map((update, index) => (
                <li
                  key={`${update.action}-${update.created_at}-${index}`}
                  className="relative pb-5 last:pb-0"
                >
                  <span
                    aria-hidden="true"
                    className={`absolute -left-[27px] top-1.5 h-3.5 w-3.5 rounded-full border-2 border-surface ${
                      index === 0
                        ? "bg-primary ring-2 ring-primary/20"
                        : "bg-primary/35"
                    }`}
                  />
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-semibold text-foreground">
                      {tAction(update.action)}
                    </p>
                    {index === 0 && (
                      <span className="rounded-full bg-primary-soft px-2 py-0.5 text-xs font-semibold uppercase tracking-wide text-primary">
                        {t("latest")}
                      </span>
                    )}
                  </div>
                  {update.note && (
                    <p className="mt-0.5 whitespace-pre-line text-sm leading-relaxed text-ink-2">
                      {update.note}
                    </p>
                  )}
                  <p className="mt-0.5 text-xs text-ink-3">
                    {fmt(update.created_at, locale)}
                  </p>
                </li>
              ))}
            </ol>
          )}
        </div>

        {result.proof_urls.length > 0 && (
          <div className="border-t border-line pt-6">
            <h3 className="text-sm font-semibold text-foreground">
              {t("proofHint")}
            </h3>
            <div className="mt-3 flex flex-wrap gap-3">
              {result.proof_urls.map((url, index) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  key={url}
                  src={url}
                  alt={t("proofAlt", { index: index + 1 })}
                  loading="lazy"
                  className="h-28 w-28 rounded-xl border border-line object-cover"
                />
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function findUpdateTime(result: TrackResult, action: string) {
  return result.updates.find((update) => update.action === action)?.created_at;
}

function fmt(iso: string, locale: string) {
  return new Intl.DateTimeFormat(locale === "ta" ? "ta-IN" : "en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(iso));
}
