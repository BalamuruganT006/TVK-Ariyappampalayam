"use client";

import { Toaster } from "sonner";

export function ToastProvider() {
  return (
    <Toaster
      position="top-center"
      closeButton
      richColors
      duration={4500}
      toastOptions={{
        classNames: {
          toast:
            "!rounded-[var(--radius-control)] !border-line !bg-surface !text-foreground !shadow-[var(--shadow-overlay)]",
          title: "!text-sm !font-semibold",
          description: "!text-sm !text-ink-2",
          actionButton: "!bg-primary !text-background",
          cancelButton: "!bg-bg !text-ink-2",
          closeButton: "!border-line !bg-surface !text-ink-2",
        },
      }}
    />
  );
}
