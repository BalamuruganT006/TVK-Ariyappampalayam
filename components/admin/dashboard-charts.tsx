import type { ReactNode } from "react";

export const CATEGORY_COLORS: Record<string, string> = {
  garbage: "#7a5c00",
  water: "#1a55a0",
  street_light: "#a85f00",
  road: "#5a4a42",
  drainage: "#00695c",
  electricity: "#6a3d9a",
  other: "#71717a",
};

const SLA_COLORS = {
  withinSla: "#1e8e3e",
  breached: "#d93025",
  completed: "#1a55a0",
  rejected: "#71717a",
};

function ChartShell({
  title,
  subtitle,
  action,
  children,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="card-flat p-5">
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-base font-semibold text-foreground">{title}</h2>
          {subtitle && <p className="mt-0.5 text-xs text-ink-2">{subtitle}</p>}
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </header>
      {children}
    </section>
  );
}

export interface ChartDatum {
  key: string;
  label: string;
  value: number;
  color?: string;
}

export function CategoryBarChart({
  title,
  subtitle,
  items,
  emptyLabel,
}: {
  title: string;
  subtitle?: string;
  items: ChartDatum[];
  emptyLabel: string;
}) {
  const total = items.reduce((sum, item) => sum + item.value, 0);
  const max = Math.max(1, ...items.map((item) => item.value));

  return (
    <ChartShell title={title} subtitle={subtitle}>
      {items.length === 0 ? (
        <p className="mt-4 text-sm text-ink-3">{emptyLabel}</p>
      ) : (
        <ul className="mt-4 space-y-3">
          {items.map((item) => {
            const share = total > 0 ? Math.round((item.value / total) * 100) : 0;
            const width = Math.max(
              item.value > 0 ? 4 : 0,
              Math.round((item.value / max) * 100)
            );
            return (
              <li key={item.key}>
                <div className="flex items-center justify-between gap-3 text-sm">
                  <span className="flex min-w-0 items-center gap-2 font-medium text-ink-2">
                    <span
                      aria-hidden="true"
                      className="h-2.5 w-2.5 shrink-0 rounded-sm"
                      style={{
                        backgroundColor:
                          item.color ??
                          CATEGORY_COLORS[item.key] ??
                          CATEGORY_COLORS.other,
                      }}
                    />
                    <span className="truncate">{item.label}</span>
                  </span>
                  <span className="shrink-0 tabular-nums text-ink-3">
                    <span className="font-bold text-foreground">
                      {item.value}
                    </span>{" "}
                    · {share}%
                  </span>
                </div>
                <div
                  className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-bg"
                  role="presentation"
                >
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${width}%`,
                      backgroundColor:
                        item.color ??
                        CATEGORY_COLORS[item.key] ??
                        CATEGORY_COLORS.other,
                    }}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </ChartShell>
  );
}

export function SlaHealthBar({
  title,
  subtitle,
  withinSla,
  breached,
  completed,
  rejected,
  labels,
}: {
  title: string;
  subtitle?: string;
  withinSla: number;
  breached: number;
  completed: number;
  rejected: number;
  labels: {
    withinSla: string;
    breached: string;
    completed: string;
    rejected: string;
  };
}) {
  const segments = [
    { key: "withinSla", value: withinSla, label: labels.withinSla, color: SLA_COLORS.withinSla },
    { key: "breached", value: breached, label: labels.breached, color: SLA_COLORS.breached },
    { key: "completed", value: completed, label: labels.completed, color: SLA_COLORS.completed },
    { key: "rejected", value: rejected, label: labels.rejected, color: SLA_COLORS.rejected },
  ];
  const total = segments.reduce((sum, segment) => sum + segment.value, 0);

  return (
    <ChartShell title={title} subtitle={subtitle}>
      <div
        className="mt-4 flex h-2.5 w-full overflow-hidden rounded-full bg-bg"
        role="img"
        aria-label={segments
          .map((segment) => `${segment.label}: ${segment.value}`)
          .join(", ")}
      >
        {segments.map((segment) =>
          segment.value > 0 ? (
            <div
              key={segment.key}
              className="h-full"
              style={{
                width: `${(segment.value / total) * 100}%`,
                backgroundColor: segment.color,
              }}
            />
          ) : null
        )}
      </div>
      <ul className="mt-4 grid grid-cols-1 gap-2 text-sm sm:grid-cols-2">
        {segments.map((segment) => {
          const share = total > 0 ? Math.round((segment.value / total) * 100) : 0;
          return (
            <li key={segment.key} className="flex items-center gap-2">
              <span
                aria-hidden="true"
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: segment.color }}
              />
              <span className="min-w-0 text-ink-2">{segment.label}</span>
              <span className="ml-auto shrink-0 tabular-nums text-ink-3">
                <span className="font-bold text-foreground">{segment.value}</span>{" "}
                · {share}%
              </span>
            </li>
          );
        })}
      </ul>
    </ChartShell>
  );
}

export function WardRiskBars({
  title,
  subtitle,
  items,
  emptyLabel,
}: {
  title: string;
  subtitle?: string;
  items: Array<{ key: string; label: string; value: number; meta?: string }>;
  emptyLabel: string;
}) {
  const max = Math.max(1, ...items.map((item) => item.value));

  return (
    <ChartShell title={title} subtitle={subtitle}>
      {items.length === 0 ? (
        <p className="mt-4 text-sm text-ink-3">{emptyLabel}</p>
      ) : (
        <ul className="mt-4 space-y-4">
          {items.map((item) => (
            <li key={item.key}>
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className="min-w-0 truncate font-medium text-ink-2">
                  {item.label}
                </span>
                <span className="shrink-0 tabular-nums">
                  <span className="font-bold text-danger">{item.value}</span>
                  {item.meta && (
                    <span className="ml-2 text-xs text-ink-3">{item.meta}</span>
                  )}
                </span>
              </div>
              <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-bg">
                <div
                  className="h-full rounded-full bg-danger"
                  style={{ width: `${Math.round((item.value / max) * 100)}%` }}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </ChartShell>
  );
}

function rateHex(rate: number): string {
  if (rate >= 80) return "#1c7a4d";
  if (rate >= 50) return "#a55a07";
  return "#b42318";
}

export function AdminRateBars({
  title,
  subtitle,
  targetLabel,
  items,
  emptyLabel,
}: {
  title: string;
  subtitle?: string;
  targetLabel: string;
  items: Array<{
    key: string;
    label: string;
    meta?: string;
    rate: number;
  }>;
  emptyLabel: string;
}) {
  return (
    <ChartShell title={title} subtitle={subtitle}>
      {items.length === 0 ? (
        <p className="mt-4 text-sm text-ink-3">{emptyLabel}</p>
      ) : (
        <>
          <ul className="mt-4 space-y-4">
            {items.map((item) => (
              <li key={item.key}>
                <div className="flex items-baseline justify-between gap-3 text-sm">
                  <span className="min-w-0 truncate font-medium text-ink-2">
                    {item.label}
                    {item.meta && (
                      <span className="ml-2 text-xs font-normal text-ink-3">
                        {item.meta}
                      </span>
                    )}
                  </span>
                  <span
                    className="shrink-0 font-bold tabular-nums"
                    style={{ color: rateHex(item.rate) }}
                  >
                    {item.rate}%
                  </span>
                </div>
                <div className="relative mt-1.5 h-2 w-full overflow-hidden rounded-full bg-bg">
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${Math.min(100, Math.max(0, item.rate))}%`,
                      backgroundColor: rateHex(item.rate),
                    }}
                  />
                  <span
                    aria-hidden="true"
                    className="absolute inset-y-0 w-0.5 bg-ink-3/70"
                    style={{ left: "80%" }}
                  />
                </div>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-ink-3">{targetLabel}</p>
        </>
      )}
    </ChartShell>
  );
}
