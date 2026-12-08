"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  toggleAdminActive,
  promoteToSuperAdmin,
  promoteToWardAdmin,
  promoteToZonalAdmin,
} from "@/lib/superadmin-actions";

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
      className={`min-tap inline-flex items-center justify-center rounded-[var(--radius-control)] px-3 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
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
  currentWardId?: string | null;
  buttonLabel?: string;
  selectLabel?: string;
  submitLabel?: string;
}

export function PromoteForm({
  userId,
  wards,
  locale,
  currentWardId,
  buttonLabel = "Assign as Ward Admin",
  selectLabel = "Select ward…",
  submitLabel = "Assign",
}: PromoteFormProps) {
  const router = useRouter();
  const [wardId, setWardId] = useState(currentWardId ?? "");
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);

  function openForm() {
    setWardId(currentWardId ?? "");
    setOpen(true);
  }

  function close() {
    setOpen(false);
    setWardId(currentWardId ?? "");
  }

  async function handlePromote(e: React.FormEvent) {
    e.preventDefault();
    if (!wardId) return;
    setBusy(true);
    try {
      await promoteToWardAdmin(userId, wardId);
      router.refresh();
    } finally {
      setBusy(false);
      close();
    }
  }

  if (!open) {
    return (
      <button
        onClick={openForm}
        className="min-tap inline-flex items-center justify-center rounded-[var(--radius-control)] border border-primary/30 px-3 text-xs font-semibold text-primary transition-colors hover:border-primary hover:bg-primary/5"
      >
        {buttonLabel}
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
        <option value="">{selectLabel}</option>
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
          className="min-tap inline-flex flex-1 items-center justify-center rounded-[var(--radius-control)] bg-primary px-3 text-xs font-semibold text-white transition-colors hover:bg-primary-dark disabled:cursor-not-allowed disabled:opacity-60"
        >
          {busy ? "…" : submitLabel}
        </button>
        <button
          type="button"
          onClick={close}
          className="min-tap inline-flex items-center justify-center rounded-[var(--radius-control)] border border-line px-3 text-xs font-semibold text-ink-2 hover:bg-bg"
        >
          ✕
        </button>
      </div>
    </form>
  );
}

/* ── Promote to Zonal Admin form ─────────────────────────────────── */
interface ZoneOption {
  id: string;
  name_en: string;
  name_ta: string;
}

interface PromoteZonalFormProps {
  userId: string;
  zones: ZoneOption[];
  locale: string;
  currentZoneId?: string | null;
  buttonLabel?: string;
  selectLabel?: string;
  submitLabel?: string;
}

export function PromoteZonalForm({
  userId,
  zones,
  locale,
  currentZoneId,
  buttonLabel = "Assign as Zonal Admin",
  selectLabel = "Select zone…",
  submitLabel = "Assign",
}: PromoteZonalFormProps) {
  const router = useRouter();
  const [zoneId, setZoneId] = useState(currentZoneId ?? "");
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);

  function openForm() {
    setZoneId(currentZoneId ?? "");
    setOpen(true);
  }

  function close() {
    setOpen(false);
    setZoneId(currentZoneId ?? "");
  }

  async function handlePromote(e: React.FormEvent) {
    e.preventDefault();
    if (!zoneId) return;
    setBusy(true);
    try {
      await promoteToZonalAdmin(userId, zoneId);
      router.refresh();
    } finally {
      setBusy(false);
      close();
    }
  }

  if (!open) {
    return (
      <button
        onClick={openForm}
        className="min-tap inline-flex items-center justify-center rounded-[var(--radius-control)] border border-[#7c3aed]/30 px-3 text-xs font-semibold text-[#6d28d9] transition-colors hover:border-[#7c3aed] hover:bg-[#7c3aed]/5"
      >
        {buttonLabel}
      </button>
    );
  }

  return (
    <form onSubmit={handlePromote} className="flex flex-col gap-1.5">
      <select
        value={zoneId}
        onChange={(e) => setZoneId(e.target.value)}
        required
        disabled={busy}
        className="field-input appearance-none text-xs"
      >
        <option value="">{selectLabel}</option>
        {zones.map((z) => (
          <option key={z.id} value={z.id}>
            {locale === "ta" ? z.name_ta : z.name_en}
          </option>
        ))}
      </select>
      <div className="flex gap-1.5">
        <button
          type="submit"
          disabled={busy || !zoneId}
          className="min-tap inline-flex flex-1 items-center justify-center rounded-[var(--radius-control)] bg-[#6d28d9] px-3 text-xs font-semibold text-white transition-colors hover:bg-[#5b21b6] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {busy ? "…" : submitLabel}
        </button>
        <button
          type="button"
          onClick={close}
          className="min-tap inline-flex items-center justify-center rounded-[var(--radius-control)] border border-line px-3 text-xs font-semibold text-ink-2 hover:bg-bg"
        >
          ✕
        </button>
      </div>
    </form>
  );
}

/* ── Promote to Super Admin button ───────────────────────────────── */
interface PromoteSuperButtonProps {
  userId: string;
  label: string;
  confirmLabel: string;
}

export function PromoteSuperButton({
  userId,
  label,
  confirmLabel,
}: PromoteSuperButtonProps) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function handlePromote() {
    if (!window.confirm(confirmLabel)) return;
    setBusy(true);
    try {
      await promoteToSuperAdmin(userId);
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <button
      onClick={handlePromote}
      disabled={busy}
      className="min-tap inline-flex items-center justify-center rounded-[var(--radius-control)] border border-[#a00000]/30 px-3 text-xs font-semibold text-primary transition-colors hover:border-primary hover:bg-primary/5 disabled:cursor-not-allowed disabled:opacity-60"
    >
      {busy ? "…" : label}
    </button>
  );
}
