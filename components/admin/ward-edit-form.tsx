"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { createWard, updateWard } from "@/lib/superadmin-actions";
import { Button, Field, TextInput } from "@/components/ui";
import { ConfirmDialog } from "@/components/confirm-dialog";

const PHONE_PATTERN = /^\d{10}$/;

interface WardFormData {
  ward_number: number;
  name_ta: string;
  name_en: string;
  district: string;
  incharge_name: string;
  incharge_phone: string;
  active: boolean;
}

/* ── Add Ward form (collapsible) ─────────────────────────────────── */
export function AddWardForm() {
  const t = useTranslations("superAdmin.wards");
  const router = useRouter();

  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState<WardFormData>({
    ward_number: 0,
    name_ta: "",
    name_en: "",
    district: "",
    incharge_name: "",
    incharge_phone: "",
    active: true,
  });

  function update<K extends keyof WardFormData>(key: K, value: WardFormData[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (form.incharge_phone && !PHONE_PATTERN.test(form.incharge_phone)) {
      setError(t("phoneInvalid"));
      return;
    }

    setBusy(true);
    try {
      const result = await createWard({
        ward_number: form.ward_number,
        name_ta: form.name_ta,
        name_en: form.name_en,
        district: form.district,
        incharge_name: form.incharge_name || undefined,
        incharge_phone: form.incharge_phone || undefined,
      });
      if (!result.ok) {
        setError(
          result.error === "wardNumberExists"
            ? t("wardNumberExists")
            : result.error === "phoneInvalid"
              ? t("phoneInvalid")
              : t("saveError")
        );
        return;
      }
      setOpen(false);
      setForm({
        ward_number: 0,
        name_ta: "",
        name_en: "",
        district: "",
        incharge_name: "",
        incharge_phone: "",
        active: true,
      });
      toast.success(t("wardAdded"));
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="min-tap inline-flex items-center gap-2 rounded-[var(--radius-control)] border border-primary/30 bg-surface px-5 text-sm font-semibold text-primary transition-colors hover:border-primary hover:bg-primary/5"
      >
        + {t("addWard")}
      </button>
    );
  }

  return (
    <div className="card-flat p-5">
      <h2 className="mb-4 text-base font-bold text-foreground">{t("addWard")}</h2>
      {error && (
        <div
          role="alert"
          className="mb-4 rounded-[var(--radius-control)] border border-danger/30 bg-danger/8 px-4 py-3 text-sm font-medium text-danger"
        >
          {error}
        </div>
      )}
      <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label={t("wardNumber")} htmlFor="add-ward-number" required>
          <TextInput
            id="add-ward-number"
            type="number"
            min={1}
            value={form.ward_number || ""}
            onChange={(e) => update("ward_number", Number(e.target.value))}
            required
            disabled={busy}
          />
        </Field>

        <Field label={t("nameTa")} htmlFor="add-name-ta" required>
          <TextInput
            id="add-name-ta"
            value={form.name_ta}
            onChange={(e) => update("name_ta", e.target.value)}
            required
            disabled={busy}
          />
        </Field>

        <Field label={t("nameEn")} htmlFor="add-name-en" required>
          <TextInput
            id="add-name-en"
            value={form.name_en}
            onChange={(e) => update("name_en", e.target.value)}
            required
            disabled={busy}
          />
        </Field>

        <Field label={t("district")} htmlFor="add-district" required>
          <TextInput
            id="add-district"
            value={form.district}
            onChange={(e) => update("district", e.target.value)}
            required
            disabled={busy}
          />
        </Field>

        <Field label={t("incharge")} htmlFor="add-incharge">
          <TextInput
            id="add-incharge"
            value={form.incharge_name}
            onChange={(e) => update("incharge_name", e.target.value)}
            disabled={busy}
          />
        </Field>

        <Field label={t("phone")} htmlFor="add-phone">
          <TextInput
            id="add-phone"
            type="tel"
            value={form.incharge_phone}
            onChange={(e) => update("incharge_phone", e.target.value)}
            disabled={busy}
            placeholder={t("phonePlaceholder")}
          />
        </Field>

        <div className="col-span-full flex gap-3">
          <Button
            type="submit"
            loading={busy}
            loadingText={t("save")}
            className="max-w-[10rem]"
          >
            {t("save")}
          </Button>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="min-tap inline-flex items-center justify-center rounded-[var(--radius-control)] border border-line px-5 text-sm font-semibold text-ink-2 hover:bg-bg"
          >
            {t("cancel")}
          </button>
        </div>
      </form>
    </div>
  );
}

/* ── Edit Ward form (inline row) ─────────────────────────────────── */
interface WardEditFormProps {
  wardId: string;
  initial: {
    ward_number: number;
    name_ta: string;
    name_en: string;
    district: string;
    incharge_name: string | null;
    incharge_phone: string | null;
    active: boolean;
  };
}

export function WardEditForm({ wardId, initial }: WardEditFormProps) {
  const t = useTranslations("superAdmin.wards");
  const router = useRouter();

  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [form, setForm] = useState({
    name_ta: initial.name_ta,
    name_en: initial.name_en,
    district: initial.district,
    incharge_name: initial.incharge_name ?? "",
    incharge_phone: initial.incharge_phone ?? "",
    active: initial.active,
  });

  function update<K extends keyof typeof form>(key: K, value: (typeof form)[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  async function save() {
    setPhoneError(null);
    setConfirmOpen(false);
    setBusy(true);
    try {
      const result = await updateWard(wardId, {
        name_ta: form.name_ta,
        name_en: form.name_en,
        district: form.district,
        incharge_name: form.incharge_name || null,
        incharge_phone: form.incharge_phone || null,
        active: form.active,
      });
      if (!result.ok) {
        setPhoneError(
          result.error === "phoneInvalid" ? t("phoneInvalid") : t("saveError")
        );
        return;
      }
      setEditing(false);
      toast.success(t("wardSaved"));
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setPhoneError(null);

    if (form.incharge_phone && !PHONE_PATTERN.test(form.incharge_phone)) {
      setPhoneError(t("phoneInvalid"));
      return;
    }

    if (initial.active && !form.active) {
      setConfirmOpen(true);
      return;
    }

    void save();
  }

  function openEdit() {
    setForm({
      name_ta: initial.name_ta,
      name_en: initial.name_en,
      district: initial.district,
      incharge_name: initial.incharge_name ?? "",
      incharge_phone: initial.incharge_phone ?? "",
      active: initial.active,
    });
    setPhoneError(null);
    setEditing(true);
  }

  if (!editing) {
    return (
      <button
        onClick={openEdit}
        className="min-tap inline-flex items-center justify-center rounded-[var(--radius-control)] border border-line px-3 text-sm font-semibold text-ink-2 hover:bg-primary-soft/30"
      >
        {t("edit")}
      </button>
    );
  }

  return (
    <>
      <form
        onSubmit={handleSubmit}
        className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2"
      >
      <Field label={t("nameTa")} htmlFor={`edit-ta-${wardId}`} required>
        <TextInput
          id={`edit-ta-${wardId}`}
          value={form.name_ta}
          onChange={(e) => update("name_ta", e.target.value)}
          required
          disabled={busy}
        />
      </Field>

      <Field label={t("nameEn")} htmlFor={`edit-en-${wardId}`} required>
        <TextInput
          id={`edit-en-${wardId}`}
          value={form.name_en}
          onChange={(e) => update("name_en", e.target.value)}
          required
          disabled={busy}
        />
      </Field>

      <Field label={t("district")} htmlFor={`edit-district-${wardId}`} required>
        <TextInput
          id={`edit-district-${wardId}`}
          value={form.district}
          onChange={(e) => update("district", e.target.value)}
          required
          disabled={busy}
        />
      </Field>

      <Field label={t("incharge")} htmlFor={`edit-incharge-${wardId}`}>
        <TextInput
          id={`edit-incharge-${wardId}`}
          value={form.incharge_name}
          onChange={(e) => update("incharge_name", e.target.value)}
          disabled={busy}
        />
      </Field>

      <Field
        label={t("phone")}
        htmlFor={`edit-phone-${wardId}`}
        error={phoneError ?? undefined}
      >
        <TextInput
          id={`edit-phone-${wardId}`}
          type="tel"
          value={form.incharge_phone}
          onChange={(e) => update("incharge_phone", e.target.value)}
          disabled={busy}
          placeholder={t("phonePlaceholder")}
          aria-invalid={!!phoneError}
        />
      </Field>

      <div className="flex items-center gap-2 pt-1">
        <input
          id={`edit-active-${wardId}`}
          type="checkbox"
          checked={form.active}
          onChange={(e) => update("active", e.target.checked)}
          disabled={busy}
          className="h-4 w-4 rounded border-line accent-primary"
        />
        <label
          htmlFor={`edit-active-${wardId}`}
          className="text-sm font-semibold text-foreground"
        >
          {t("active")}
        </label>
      </div>

      <div className="col-span-full flex gap-3">
        <Button
          type="submit"
          loading={busy}
          loadingText={t("save")}
          className="max-w-[8rem]"
        >
          {t("save")}
        </Button>
        <button
          type="button"
          onClick={() => setEditing(false)}
          disabled={busy}
          className="min-tap inline-flex items-center justify-center rounded-[var(--radius-control)] border border-line px-5 text-sm font-semibold text-ink-2 hover:bg-bg disabled:opacity-50"
        >
          {t("cancel")}
        </button>
      </div>
      </form>
      <ConfirmDialog
        open={confirmOpen}
        title={t("confirmDeactivateTitle")}
        description={t("confirmDeactivateDesc")}
        confirmLabel={t("confirm")}
        cancelLabel={t("cancel")}
        tone="danger"
        loading={busy}
        onConfirm={() => void save()}
        onCancel={() => setConfirmOpen(false)}
      />
    </>
  );
}
