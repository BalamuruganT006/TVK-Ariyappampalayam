import { LoaderThree } from "@/components/ui/loader";

export function PageLoader({ label }: { label: string }) {
  return (
    <div className="grid min-h-[60vh] place-items-center px-6 py-16">
      <div
        role="status"
        aria-live="polite"
        className="flex items-center gap-3 rounded-full border border-line bg-surface px-5 py-3 shadow-sm"
      >
        <LoaderThree className="h-8 w-8 shrink-0 stroke-primary [--fill-final:var(--color-accent)] [--fill-initial:var(--color-accent-soft)]" />
        <span className="text-sm font-medium text-ink-2">{label}</span>
      </div>
    </div>
  );
}
