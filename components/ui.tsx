import type {
  ButtonHTMLAttributes,
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from "react";
import { Spinner } from "@/components/spinner";

export function Button({
  variant = "primary",
  className = "",
  loading = false,
  loadingText,
  fullWidth = true,
  disabled,
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger" | "success";
  loading?: boolean;
  loadingText?: string;
  fullWidth?: boolean;
}) {
  const styles = {
    primary:
      "bg-primary text-background shadow-sm hover:bg-primary-dark active:translate-y-px",
    secondary:
      "border border-primary/25 bg-surface text-primary hover:border-primary/60 hover:bg-primary-soft",
    ghost: "text-primary hover:bg-primary-soft",
    danger:
      "bg-danger text-white shadow-sm hover:bg-[#951a12] active:translate-y-px",
    success:
      "bg-success text-white shadow-sm hover:bg-[#166a43] active:translate-y-px",
  }[variant];

  return (
    <button
      className={`min-tap inline-flex items-center justify-center gap-2 rounded-[var(--radius-control)] px-5 text-base font-semibold transition-[background-color,border-color,color,transform,box-shadow] duration-[var(--dur)] ease-[var(--ease)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-55 disabled:shadow-none ${
        fullWidth ? "w-full" : ""
      } ${styles} ${className}`}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...props}
    >
      {loading ? (
        <>
          <Spinner className="h-4 w-4" />
          <span>{loadingText ?? children}</span>
        </>
      ) : (
        children
      )}
    </button>
  );
}

export function Field({
  label,
  hint,
  error,
  htmlFor,
  required,
  optionalLabel,
  children,
}: {
  label: string;
  hint?: string;
  error?: string;
  htmlFor: string;
  required?: boolean;
  optionalLabel?: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <label
        htmlFor={htmlFor}
        className="flex items-baseline gap-1 text-sm font-semibold text-foreground"
      >
        <span>{label}</span>
        {required && (
          <span className="text-danger" aria-hidden="true">
            *
          </span>
        )}
        {!required && optionalLabel && (
          <span className="text-xs font-normal text-ink-3">
            ({optionalLabel})
          </span>
        )}
      </label>
      {children}
      {hint && !error && <p className="text-xs text-ink-3">{hint}</p>}
      {error && (
        <p role="alert" className="text-xs font-medium text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

export function TextInput({
  className = "",
  ...props
}: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={`field-input ${className}`} {...props} />;
}

export function TextArea({
  className = "",
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      className={`field-input min-h-28 resize-y leading-relaxed ${className}`}
      {...props}
    />
  );
}

export function Select({
  className = "",
  ...props
}: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={`field-input appearance-none bg-[length:1rem] bg-[right_0.9rem_center] bg-no-repeat pr-10 ${className}`}
      style={{
        backgroundImage:
          "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='%237a7269' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E\")",
      }}
      {...props}
    />
  );
}

export const statusBadge = {
  NEW: "bg-primary-soft text-primary ring-primary/15",
  ASSIGNED: "bg-warning-soft text-warning ring-warning/15",
  IN_PROGRESS: "bg-info-soft text-info ring-info/15",
  RESOLVED: "bg-success-soft text-success ring-success/15",
  CLOSED: "bg-stone-100 text-ink-2 ring-stone-300/60",
  REJECTED: "bg-danger-soft text-danger ring-danger/15",
} as const;

export function Badge({
  color,
  children,
}: {
  color: keyof typeof statusBadge;
  children: ReactNode;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-[var(--radius-pill)] px-3 py-1 text-xs font-semibold ring-1 ring-inset ${statusBadge[color]}`}
    >
      <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-current" />
      {children}
    </span>
  );
}
