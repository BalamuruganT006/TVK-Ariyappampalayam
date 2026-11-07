"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toggleAdminActive, promoteToWardAdmin } from "@/lib/superadmin-actions";

interface AdminToggleButtonProps {
  userId: string;
  active: boolean;
  activateLabel: string;
  deactivateLabel: string;
}

export function AdminToggleButton({
  userId,
  active,
  activateLabel,
  deactivateLabel,
}: AdminToggleButtonProps) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function handleToggle() {
    setBusy(true);
    try {
      await toggleAdminActive(userId, !active);
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <button
      onClick={handleToggle}
      disabled={busy}
      className={`min-tap inline-flex items-center justify-center rounded-lg px-3 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
        active
          ? "bg-danger/10 text-danger hover:bg-danger/20"
          : "bg-success/10 text-success hover:bg-success/20"
      }`}
    >
      {busy ? "…" : active ? deactivateLabel : activateLabel}
    </button>
  );
}

/* ── Promote to Ward Admin form ──────────────────────────────────── */
interface WardOption {
  id: string;
  ward_number: number;
  name_en: string;
  name_ta: string;
}

interface PromoteFormProps {
  userId: string;
  wards: WardOption[];
  locale: string;
}

export function PromoteForm({ userId, wards, locale }: PromoteFormProps) {
  const router = useRouter();
  const [wardId, setWardId] = useState("");
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);

  async function handlePromote(e: React.FormEvent) {
    e.preventDefault();
    if (!wardId) return;
    setBusy(true);
    try {
      await promoteToWardAdmin(userId, wardId);
      router.refresh();
    } finally {
      setBusy(false);
      setOpen(false);
    }
  }

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="min-tap inline-flex items-center justify-center rounded-lg border border-primary/30 px-3 text-xs font-semibold text-primary transition-colors hover:border-primary hover:bg-primary/5"
      >
        Assign as Ward Admin
      </button>
    );
  }

  return (
    <form onSubmit={handlePromote} className="flex flex-col gap-1.5">
      <select
        value={wardId}
        onChange={(e) => setWardId(e.target.value)}
        required
        disabled={busy}
        className="field-input appearance-none text-xs"
      >
        <option value="">Select ward…</option>
        {wards.map((w) => (
          <option key={w.id} value={w.id}>
            {w.ward_number} — {locale === "ta" ? w.name_ta : w.name_en}
          </option>
        ))}
      </select>
      <div className="flex gap-1.5">
        <button
          type="submit"
          disabled={busy || !wardId}
          className="min-tap inline-flex flex-1 items-center justify-center rounded-lg bg-primary px-3 text-xs font-semibold text-white transition-colors hover:bg-primary-dark disabled:cursor-not-allowed disabled:opacity-60"
        >
          {busy ? "…" : "Promote"}
        </button>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="min-tap inline-flex items-center justify-center rounded-lg border border-zinc-300 px-3 text-xs font-semibold text-zinc-600 hover:bg-zinc-100"
        >
          ✕
        </button>
      </div>
    </form>
  );
}
