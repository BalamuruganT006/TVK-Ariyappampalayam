import type { ReactNode } from "react";
import { InboxIcon } from "@/components/icons";

export function EmptyState({
  title,
  description,
  action,
  icon,
  className = "",
}: {
  title: string;
  description?: string;
  action?: ReactNode;
  icon?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`flex flex-col items-center justify-center rounded-[var(--radius-card)] border border-dashed border-line bg-surface px-6 py-12 text-center ${className}`}
    >
      <span className="grid h-12 w-12 place-items-center rounded-full bg-bg text-ink-3">
        {icon ?? <InboxIcon size={22} />}
      </span>
      <h2 className="mt-4 text-base font-semibold text-foreground">{title}</h2>
      {description && (
        <p className="mt-1 max-w-sm text-sm text-ink-2">{description}</p>
      )}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
