import type { ReactNode } from "react";
import { AlertTriangleIcon, CheckCircleIcon, InfoIcon, XCircleIcon } from "@/components/icons";

type Tone = "info" | "success" | "warning" | "danger";

const toneStyles: Record<Tone, { wrap: string; icon: string }> = {
  info: {
    wrap: "border-info/25 bg-info-soft text-info",
    icon: "text-info",
  },
  success: {
    wrap: "border-success/25 bg-success-soft text-success",
    icon: "text-success",
  },
  warning: {
    wrap: "border-warning/25 bg-warning-soft text-warning",
    icon: "text-warning",
  },
  danger: {
    wrap: "border-danger/25 bg-danger-soft text-danger",
    icon: "text-danger",
  },
};

const toneIcon = {
  info: InfoIcon,
  success: CheckCircleIcon,
  warning: AlertTriangleIcon,
  danger: XCircleIcon,
} as const;

export function Alert({
  tone = "info",
  title,
  children,
  action,
  className = "",
}: {
  tone?: Tone;
  title?: string;
  children?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  const styles = toneStyles[tone];
  const Icon = toneIcon[tone];

  return (
    <div
      role={tone === "danger" ? "alert" : "status"}
      className={`flex items-start gap-3 rounded-[var(--radius-control)] border px-4 py-3 text-sm ${styles.wrap} ${className}`}
    >
      <Icon size={18} className={`mt-0.5 shrink-0 ${styles.icon}`} />
      <div className="min-w-0 flex-1">
        {title && <p className="font-semibold">{title}</p>}
        {children && (
          <div className={title ? "mt-0.5 opacity-90" : "opacity-90"}>
            {children}
          </div>
        )}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}
