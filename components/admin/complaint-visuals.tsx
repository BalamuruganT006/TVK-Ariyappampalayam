export const STATUS_COLORS = {
  NEW: "#a00000",
  ASSIGNED: "#c68800",
  IN_PROGRESS: "#1a55a0",
  RESOLVED: "#1e8e3e",
  CLOSED: "#71717a",
  REJECTED: "#d93025",
} as const;

export interface PipelineStage {
  key: string;
  label: string;
  count: number;
  color: string;
}

export function ComplaintPipeline({
  title,
  subtitle,
  stages,
  total,
  totalLabel,
}: {
  title: string;
  subtitle?: string;
  stages: PipelineStage[];
  total: number;
  totalLabel: string;
}) {
  const max = Math.max(1, ...stages.map((stage) => stage.count));
  return (
    <section className="card p-5">
      <header className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-foreground">{title}</h2>
          {subtitle && <p className="mt-0.5 text-xs text-zinc-500">{subtitle}</p>}
        </div>
        <div className="shrink-0 text-right">
          <p className="text-2xl font-bold tabular-nums text-foreground">{total}</p>
          <p className="text-[0.65rem] uppercase tracking-wide text-zinc-400">
            {totalLabel}
          </p>
        </div>
      </header>
      <ol className="mt-4 space-y-3">
        {stages.map((stage, i) => {
          const pct = total > 0 ? Math.round((stage.count / total) * 100) : 0;
          const width = Math.max(stage.count > 0 ? 4 : 0, Math.round((stage.count / max) * 100));
          return (
            <li key={stage.key}>
              <div className="flex items-center justify-between gap-3 text-sm">
                <span className="flex items-center gap-2 font-medium text-zinc-600">
                  <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-zinc-100 text-[0.65rem] font-bold text-zinc-500">
                    {i + 1}
                  </span>
                  {stage.label}
                </span>
                <span className="flex items-baseline gap-2 tabular-nums">
                  <span className="text-base font-bold text-foreground">
                    {stage.count}
                  </span>
                  <span className="w-9 text-right text-xs text-zinc-400">
                    {pct}%
                  </span>
                </span>
              </div>
              <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-zinc-100">
                <div
                  className="h-full rounded-full transition-[width]"
                  style={{ width: `${width}%`, backgroundColor: stage.color }}
                />
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

export interface DonutSegment {
  key: string;
  label: string;
  value: number;
  color: string;
}

export function StatusDonut({
  title,
  segments,
  totalLabel,
}: {
  title: string;
  segments: DonutSegment[];
  totalLabel: string;
}) {
  const total = segments.reduce((sum, segment) => sum + segment.value, 0);
  const stops: string[] = [];
  let running = 0;
  for (const segment of segments) {
    if (segment.value <= 0) continue;
    const start = total > 0 ? (running / total) * 100 : 0;
    running += segment.value;
    const end = total > 0 ? (running / total) * 100 : 0;
    stops.push(`${segment.color} ${start}% ${end}%`);
  }
  const background =
    stops.length > 0
      ? `conic-gradient(${stops.join(", ")})`
      : "conic-gradient(#e4e4e7 0% 100%)";

  return (
    <section className="card p-5">
      <h2 className="text-base font-semibold text-foreground">{title}</h2>
      <div className="mt-4 flex flex-wrap items-center gap-6">
        <div
          role="img"
          aria-label={`${title}: ${total}`}
          className="relative h-32 w-32 shrink-0 rounded-full"
          style={{ background }}
        >
          <div className="absolute inset-[20%] flex flex-col items-center justify-center rounded-full bg-surface">
            <span className="text-2xl font-bold tabular-nums text-foreground">
              {total}
            </span>
            <span className="text-[0.6rem] uppercase tracking-wide text-zinc-400">
              {totalLabel}
            </span>
          </div>
        </div>
        <ul className="min-w-[10rem] flex-1 space-y-1.5 text-sm">
          {segments.map((segment) => {
            const pct =
              total > 0 ? Math.round((segment.value / total) * 100) : 0;
            return (
              <li key={segment.key} className="flex items-center gap-2">
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: segment.color }}
                />
                <span className="truncate text-zinc-600">{segment.label}</span>
                <span className="ml-auto shrink-0 tabular-nums text-zinc-500">
                  {segment.value}
                </span>
                <span className="w-8 shrink-0 text-right text-xs tabular-nums text-zinc-400">
                  {pct}%
                </span>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}

const FLOW = ["NEW", "ASSIGNED", "IN_PROGRESS", "RESOLVED", "CLOSED"] as const;

export function LifecycleStepper({
  title,
  status,
  labels,
  rejectedLabel,
  currentLabel,
}: {
  title: string;
  status: string;
  labels: Record<string, string>;
  rejectedLabel: string;
  currentLabel: string;
}) {
  const rejected = status === "REJECTED";
  const activeIndex = FLOW.indexOf(status as (typeof FLOW)[number]);
  const progressPct = rejected
    ? 100
    : Math.round(((Math.max(0, activeIndex) + 1) / FLOW.length) * 100);

  return (
    <section className="card p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-base font-semibold text-foreground">{title}</h2>
        <span className="text-xs font-medium text-zinc-500">{currentLabel}</span>
      </div>

      <ol className="mt-4 grid grid-cols-5 gap-1">
        {FLOW.map((step, i) => {
          const reached = !rejected && activeIndex >= i;
          const current = !rejected && activeIndex === i;
          return (
            <li key={step} className="flex flex-col items-center text-center">
              <div
                className={`flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold ${
                  reached
                    ? "bg-primary text-white"
                    : "bg-zinc-100 text-zinc-400"
                } ${current ? "ring-4 ring-primary/15" : ""}`}
              >
                {reached && !current ? "✓" : i + 1}
              </div>
              <span
                className={`mt-1.5 text-[0.7rem] font-medium leading-tight ${
                  reached ? "text-foreground" : "text-zinc-400"
                }`}
              >
                {labels[step]}
              </span>
            </li>
          );
        })}
      </ol>

      <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-zinc-100">
        <div
          className={`h-full rounded-full ${rejected ? "bg-danger" : "bg-primary"}`}
          style={{ width: `${progressPct}%` }}
        />
      </div>

      {rejected && (
        <p className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-danger/10 px-3 py-1.5 text-xs font-semibold text-danger">
          {rejectedLabel}
        </p>
      )}
    </section>
  );
}

export function SlaProgress({
  createdAt,
  dueAt,
  status,
  now,
  labels,
}: {
  createdAt: string;
  dueAt: string;
  status: string;
  now: number;
  labels: { used: string; left: string; breached: string; met: string };
}) {
  const start = new Date(createdAt).getTime();
  const due = new Date(dueAt).getTime();
  const span = Math.max(1, due - start);
  const elapsed = Math.min(span, Math.max(0, now - start));
  const pct = Math.round((elapsed / span) * 100);
  const finished = ["RESOLVED", "CLOSED", "REJECTED"].includes(status);
  const breached = !finished && now > due;
  const remainingHours = Math.max(0, Math.round((due - now) / 3_600_000));

  const barColor = breached
    ? "bg-danger"
    : pct >= 75
      ? "bg-[#c68800]"
      : "bg-success";

  const statusText = breached
    ? labels.breached
    : finished
      ? labels.met
      : `${remainingHours} ${labels.left}`;

  return (
    <div className="mt-4">
      <div className="flex items-center justify-between text-xs">
        <span className="font-medium text-zinc-500">
          {labels.used} · {pct}%
        </span>
        <span
          className={`font-semibold ${
            breached ? "text-danger" : finished ? "text-success" : "text-zinc-600"
          }`}
        >
          {statusText}
        </span>
      </div>
      <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-zinc-100">
        <div
          className={`h-full rounded-full ${barColor}`}
          style={{ width: `${Math.min(100, pct)}%` }}
        />
      </div>
    </div>
  );
}

export function ProcessStrip({
  title,
  subtitle,
  steps,
}: {
  title: string;
  subtitle?: string;
  steps: Array<{ key: string; label: string }>;
}) {
  return (
    <section className="card p-5">
      <div>
        <h2 className="text-base font-semibold text-foreground">{title}</h2>
        {subtitle && <p className="mt-0.5 text-xs text-zinc-500">{subtitle}</p>}
      </div>
      <ol className="mt-4 flex flex-wrap items-center gap-2">
        {steps.map((step, i) => (
          <li key={step.key} className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 bg-white px-3 py-1 text-xs font-semibold text-zinc-600">
              <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-primary/10 text-[0.6rem] font-bold text-primary">
                {i + 1}
              </span>
              {step.label}
            </span>
            {i < steps.length - 1 && (
              <span aria-hidden="true" className="text-zinc-300">
                →
              </span>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}
