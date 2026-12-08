import type { ReactNode } from "react";

type StatTone = "default" | "danger" | "success" | "warning";

interface StatCardProps {
  label: string;
  value: ReactNode;
  icon?: ReactNode;
  tone?: StatTone;
}

const toneStyles: Record<
  StatTone,
  { icon: string; value: string }
> = {
  default: {
    icon: "bg-primary-soft text-primary",
    value: "text-foreground",
  },
  danger: {
    icon: "bg-danger-soft text-danger",
    value: "text-danger",
  },
  success: {
    icon: "bg-success-soft text-success",
    value: "text-success",
  },
  warning: {
    icon: "bg-warning-soft text-warning",
    value: "text-warning",
  },
};

export function StatCard({
  label,
  value,
  icon,
  tone = "default",
}: StatCardProps) {
  const styles = toneStyles[tone];

  return (
    <div className="card-flat p-4 sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <p className="min-w-0 break-words text-xs font-semibold uppercase leading-5 tracking-[0.1em] text-ink-3">
          {label}
        </p>
        {icon && (
          <span
            aria-hidden="true"
            className={`grid h-8 w-8 shrink-0 place-items-center rounded-[var(--radius-control)] ${styles.icon}`}
          >
            {icon}
          </span>
        )}
      </div>
      <p
        className={`mt-3 text-3xl font-bold leading-none tabular-nums ${styles.value}`}
      >
        {value}
      </p>
    </div>
  );
}
