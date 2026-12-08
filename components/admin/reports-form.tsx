"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { exportComplaintsCsv } from "@/lib/superadmin-actions";
import { Button, Field, Select } from "@/components/ui";

interface WardOption {
  id: string;
  ward_number: number;
  name_en: string;
  name_ta: string;
}

interface ReportsFormProps {
  wards: WardOption[];
  locale: string;
}

const STATUSES = [
  "NEW",
  "ASSIGNED",
  "IN_PROGRESS",
  "RESOLVED",
  "CLOSED",
  "REJECTED",
] as const;

export function ReportsForm({ wards, locale }: ReportsFormProps) {
  const t = useTranslations("superAdmin.reports");
  const tStatus = useTranslations("status");

  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [wardId, setWardId] = useState("");
  const [status, setStatus] = useState<string>("");
  const [busy, setBusy] = useState(false);
  const [noData, setNoData] = useState(false);

  async function handleExport(e: React.FormEvent) {
    e.preventDefault();
    setNoData(false);

    if (fromDate && toDate && fromDate > toDate) {
      toast.error(t("invalidRange"));
      return;
    }

    setBusy(true);
    try {
      type StatusType = "NEW" | "ASSIGNED" | "IN_PROGRESS" | "RESOLVED" | "CLOSED" | "REJECTED";
      const filters: {
        from?: string;
        to?: string;
        wardId?: string;
        status?: StatusType;
      } = {};
      if (fromDate) filters.from = fromDate;
      if (toDate) filters.to = toDate;
      if (wardId) filters.wardId = wardId;
      if (status) filters.status = status as StatusType;

      const result = await exportComplaintsCsv(
        Object.keys(filters).length ? filters : undefined
      );

      if (!result.ok || !result.data) {
        toast.error(t("exportError"));
        return;
      }

      const csv = result.data;

      // Only the header row means no data
      const lines = csv.trim().split("\n");
      if (lines.length <= 1) {
        setNoData(true);
        return;
      }

      // Trigger browser download
      const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "complaints-export.csv";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast.success(t("exported"));
    } catch {
      toast.error(t("exportError"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={handleExport} className="card-flat p-6 space-y-6">
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
        <Field label={t("fromDate")} htmlFor="report-from">
          <input
            id="report-from"
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            disabled={busy}
            className="field-input"
          />
        </Field>

        <Field label={t("toDate")} htmlFor="report-to">
          <input
            id="report-to"
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            disabled={busy}
            className="field-input"
          />
        </Field>

        <Field label={t("wardFilter")} htmlFor="report-ward">
          <Select
            id="report-ward"
            value={wardId}
            onChange={(e) => setWardId(e.target.value)}
            disabled={busy}
          >
            <option value="">{t("allWards")}</option>
            {wards.map((w) => (
              <option key={w.id} value={w.id}>
                {w.ward_number} — {locale === "ta" ? w.name_ta : w.name_en}
              </option>
            ))}
          </Select>
        </Field>

        <Field label={t("statusFilter")} htmlFor="report-status">
          <Select
            id="report-status"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            disabled={busy}
          >
            <option value="">{t("allStatuses")}</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {tStatus(s)}
              </option>
            ))}
          </Select>
        </Field>
      </div>

      {noData && (
        <div className="rounded-[var(--radius-control)] border border-line bg-bg px-4 py-3 text-sm text-ink-2">
          {t("noData")}
        </div>
      )}

      <Button
        type="submit"
        loading={busy}
        loadingText={t("exporting")}
        className="max-w-[12rem]"
      >
        {t("exportBtn")}
      </Button>
    </form>
  );
}
