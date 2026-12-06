import type { ReactNode } from "react";
import { AlertTriangleIcon } from "@/components/icons";

export function ErrorState({
  title,
  description,
  action,
  className = "",
}: {
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      role="alert"
      className={`flex flex-col items-center justify-center rounded-[var(--radius-card)] border border-danger/20 bg-danger-soft px-6 py-10 text-center ${className}`}
    >
      <span className="grid h-12 w-12 place-items-center rounded-full bg-danger/10 text-danger">
        <AlertTriangleIcon size={22} />
      </span>
      <h2 className="mt-4 text-base font-semibold text-danger">{title}</h2>
      {description && (
        <p className="mt-1 max-w-sm text-sm text-danger/80">{description}</p>
      )}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
