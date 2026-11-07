import type {
  ButtonHTMLAttributes,
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from "react";

export function Button({
  variant = "primary",
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger";
}) {
  const styles = {
    primary:
      "bg-primary text-background hover:bg-primary-dark active:bg-primary-dark",
    secondary:
      "border border-primary/30 bg-surface text-primary hover:border-primary hover:bg-primary/5",
    ghost: "text-primary hover:bg-primary/5",
    danger: "bg-danger text-background hover:bg-danger/85",
  }[variant];

  return (
    <button
      className={`min-tap inline-flex w-full items-center justify-center gap-2 rounded-lg px-5 text-base font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${styles} ${className}`}
      {...props}
    />
  );
}

export function Field({
  label,
  hint,
  error,
  htmlFor,
  required,
  children,
}: {
  label: string;
  hint?: string;
  error?: string;
  htmlFor: string;
  required?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <label
        htmlFor={htmlFor}
        className="block text-sm font-semibold text-foreground"
      >
        {label}
        {required && (
          <span className="ml-0.5 text-danger" aria-hidden="true">
            *
          </span>
        )}
      </label>
      {children}
      {hint && !error && <p className="text-xs text-zinc-500">{hint}</p>}
      {error && <p className="text-xs font-medium text-danger">{error}</p>}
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
      className={`field-input appearance-none ${className}`}
      {...props}
    />
  );
}

export const statusBadge = {
  NEW: "bg-primary/10 text-primary",
  ASSIGNED: "bg-[#c68800]/15 text-[#8a5c00]",
  IN_PROGRESS: "bg-[#1a55a0]/10 text-[#1a55a0]",
  RESOLVED: "bg-success/10 text-success",
  CLOSED: "bg-zinc-500/10 text-zinc-600",
  REJECTED: "bg-danger/10 text-danger",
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
      className={`inline-flex items-center rounded-full px-3 py-1 text-sm font-semibold ${statusBadge[color]}`}
    >
      {children}
    </span>
  );
}