"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { updateComplaintStatus } from "@/lib/admin-actions";
import type { ComplaintStatus } from "@/lib/constants";
import { Button } from "@/components/ui";

interface ComplaintStatusFormProps {
  complaintId: string;
  currentStatus: ComplaintStatus;
  locale: string;
  hasProofPhoto: boolean;
}

const OPEN_STATUSES: ComplaintStatus[] = ["NEW", "ASSIGNED", "IN_PROGRESS"];

export function ComplaintStatusForm({
  complaintId,
  currentStatus,
  hasProofPhoto,
}: ComplaintStatusFormProps) {
  const t = useTranslations("admin.detail");
  const tErr = useTranslations("admin.errors");
  const router = useRouter();

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isRejecting, setIsRejecting] = useState(false);
  const [rejectionReason, setRejectionReason] = useState("");

  const canReject = OPEN_STATUSES.includes(currentStatus);

  async function doTransition(newStatus: ComplaintStatus, extra?: { rejectionReason?: string }) {
    setError(null);
    setBusy(true);
    try {
      const result = await updateComplaintStatus({
        complaintId,
        newStatus,
        rejectionReason: extra?.rejectionReason,
      });
      if (!result.ok) {
        const key = result.error as keyof typeof tErr;
        setError(tErr(key as string) ?? result.error);
        return;
      }
      setIsRejecting(false);
      setRejectionReason("");
      router.refresh();
    } catch {
      setError(tErr("unauthorized"));
    } finally {
      setBusy(false);
    }
  }

  async function handleReject() {
    if (rejectionReason.trim().length < 20) {
      setError(tErr("rejectionReasonTooShort"));
      return;
    }
    await doTransition("REJECTED", { rejectionReason });
  }

  return (
    <section aria-labelledby="actions-heading" className="card p-5 space-y-4">
      <h2 id="actions-heading" className="text-base font-semibold text-foreground">
        {t("actions")}
      </h2>

      {error && (
        <div role="alert" className="rounded-lg border border-danger/30 bg-danger/8 px-4 py-3 text-sm font-medium text-danger">
          {error}
        </div>
      )}

      {/* Primary action based on status */}
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
        {currentStatus === "NEW" && (
          <Button
            variant="primary"
            disabled={busy}
            onClick={() => doTransition("ASSIGNED")}
            className="sm:w-auto"
          >
            {t("accept")}
          </Button>
        )}

        {currentStatus === "ASSIGNED" && (
          <Button
            variant="primary"
            disabled={busy}
            onClick={() => doTransition("IN_PROGRESS")}
            className="sm:w-auto"
          >
            {t("startWork")}
          </Button>
        )}

        {currentStatus === "IN_PROGRESS" && (
          <div className="flex flex-col gap-2 w-full sm:w-auto">
            <Button
              variant="primary"
              disabled={busy || !hasProofPhoto}
              onClick={() => doTransition("RESOLVED")}
              aria-describedby={!hasProofPhoto ? "proof-required-hint" : undefined}
              className="sm:w-auto"
            >
              {t("markResolved")}
            </Button>
            {!hasProofPhoto && (
              <p id="proof-required-hint" className="text-sm text-danger font-medium">
                ⚠ {t("proofRequired")}
              </p>
            )}
          </div>
        )}

        {currentStatus === "RESOLVED" && (
          <Button
            variant="secondary"
            disabled={busy}
            onClick={() => doTransition("CLOSED")}
            className="sm:w-auto"
          >
            {t("close")}
          </Button>
        )}

        {/* Reject button (open statuses only) */}
        {canReject && !isRejecting && (
          <Button
            variant="danger"
            disabled={busy}
            onClick={() => setIsRejecting(true)}
            className="sm:w-auto"
          >
            {t("reject")}
          </Button>
        )}
      </div>

      {/* Inline rejection form */}
      {isRejecting && (
        <div className="rounded-lg border border-danger/25 bg-danger/5 p-4 space-y-3">
          <label
            htmlFor="rejection-reason"
            className="block text-sm font-semibold text-foreground"
          >
            {t("rejectionReason")}
            <span className="ml-0.5 text-danger" aria-hidden="true">*</span>
          </label>
          <textarea
            id="rejection-reason"
            className="field-input min-h-24 resize-y"
            placeholder={t("rejectionReasonPlaceholder")}
            value={rejectionReason}
            onChange={(e) => setRejectionReason(e.target.value)}
            minLength={20}
            aria-invalid={rejectionReason.trim().length > 0 && rejectionReason.trim().length < 20}
            disabled={busy}
          />
          <p className="text-xs text-zinc-500">
            {rejectionReason.trim().length}/20 {rejectionReason.trim().length < 20 ? "(min 20)" : "✓"}
          </p>
          <div className="flex gap-2">
            <Button
              variant="danger"
              disabled={busy || rejectionReason.trim().length < 20}
              onClick={handleReject}
              className="sm:w-auto"
            >
              {busy ? t("updating") : t("reject")}
            </Button>
            <Button
              variant="ghost"
              disabled={busy}
              onClick={() => {
                setIsRejecting(false);
                setRejectionReason("");
                setError(null);
              }}
              className="sm:w-auto text-foreground"
            >
              {/* Cancel */}
              ✕
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}
