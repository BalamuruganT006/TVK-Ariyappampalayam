"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { updateComplaintStatus } from "@/lib/admin-actions";
import { actionErrorKey } from "@/lib/stability";
import type { ComplaintStatus } from "@/lib/constants";
import { Alert } from "@/components/alert";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { XIcon } from "@/components/icons";
import { Button, Field, TextArea } from "@/components/ui";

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
  const tStatus = useTranslations("status");
  const tCommon = useTranslations("common");
  const router = useRouter();

  const [busyStatus, setBusyStatus] = useState<ComplaintStatus | "REJECTED" | null>(
    null
  );
  const [error, setError] = useState<string | null>(null);
  const [isRejecting, setIsRejecting] = useState(false);
  const [rejectionReason, setRejectionReason] = useState("");
  const [rejectionError, setRejectionError] = useState<string | null>(null);
  const [confirmClose, setConfirmClose] = useState(false);

  const busy = busyStatus !== null;
  const canReject = OPEN_STATUSES.includes(currentStatus);

  function errorMessage(value: unknown) {
    const key = actionErrorKey(value);
    switch (key) {
      case "proofRequired":
        return tErr("proofRequired");
      case "rejectionReasonTooShort":
        return tErr("rejectionReasonTooShort");
      case "invalidTransition":
        return tErr("invalidTransition");
      case "notFound":
        return tErr("notFound");
      case "unauthorized":
        return tErr("unauthorized");
      default:
        return tCommon("error");
    }
  }

  async function doTransition(
    newStatus: ComplaintStatus,
    extra?: { rejectionReason?: string }
  ) {
    if (busy) return;
    setError(null);
    setBusyStatus(newStatus);
    try {
      const result = await updateComplaintStatus({
        complaintId,
        newStatus,
        rejectionReason: extra?.rejectionReason,
      });
      if (!result.ok) {
        const message = errorMessage(result.error);
        setError(message);
        toast.error(message);
        return;
      }
      setIsRejecting(false);
      setRejectionReason("");
      setRejectionError(null);
      toast.success(t("statusChangedTo", { status: tStatus(newStatus) }));
      router.refresh();
    } catch (err) {
      const message = errorMessage(err);
      setError(message);
      toast.error(message);
    } finally {
      setBusyStatus(null);
      setConfirmClose(false);
    }
  }

  async function handleReject() {
    if (rejectionReason.trim().length < 20) {
      setRejectionError(tErr("rejectionReasonTooShort"));
      return;
    }
    setRejectionError(null);
    await doTransition("REJECTED", { rejectionReason });
  }

  return (
    <section aria-labelledby="actions-heading" className="card-flat space-y-4 p-5">
      <h2 id="actions-heading" className="text-base font-semibold text-foreground">
        {t("actions")}
      </h2>

      {error && <Alert tone="danger">{error}</Alert>}

      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
        {currentStatus === "NEW" && (
          <Button
            variant="primary"
            loading={busyStatus === "ASSIGNED"}
            loadingText={t("updating")}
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
            loading={busyStatus === "IN_PROGRESS"}
            loadingText={t("updating")}
            disabled={busy}
            onClick={() => doTransition("IN_PROGRESS")}
            className="sm:w-auto"
          >
            {t("startWork")}
          </Button>
        )}

        {currentStatus === "IN_PROGRESS" && (
          <div className="flex w-full flex-col gap-2 sm:w-auto">
            <Button
              variant="primary"
              loading={busyStatus === "RESOLVED"}
              loadingText={t("updating")}
              disabled={busy || !hasProofPhoto}
              onClick={() => doTransition("RESOLVED")}
              aria-describedby={!hasProofPhoto ? "proof-required-hint" : undefined}
              className="sm:w-auto"
            >
              {t("markResolved")}
            </Button>
            {!hasProofPhoto && (
              <Alert tone="warning">
                <span id="proof-required-hint">{t("proofRequired")}</span>
              </Alert>
            )}
          </div>
        )}

        {currentStatus === "RESOLVED" && (
          <Button
            variant="secondary"
            disabled={busy}
            onClick={() => setConfirmClose(true)}
            className="sm:w-auto"
          >
            {t("close")}
          </Button>
        )}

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

      {isRejecting && (
        <div className="space-y-3 rounded-[var(--radius-control)] border border-danger/25 bg-danger/5 p-4">
          <Field
            label={t("rejectionReason")}
            htmlFor="rejection-reason"
            required
            error={rejectionError ?? undefined}
            hint={`${rejectionReason.trim().length}/20`}
          >
            <TextArea
              id="rejection-reason"
              placeholder={t("rejectionReasonPlaceholder")}
              value={rejectionReason}
              onChange={(e) => {
                setRejectionReason(e.target.value);
                if (rejectionError) setRejectionError(null);
              }}
              minLength={20}
              aria-invalid={!!rejectionError}
              disabled={busy}
            />
          </Field>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="danger"
              loading={busyStatus === "REJECTED"}
              loadingText={t("updating")}
              disabled={busy || rejectionReason.trim().length < 20}
              onClick={handleReject}
              className="sm:w-auto"
            >
              {t("reject")}
            </Button>
            <Button
              variant="ghost"
              disabled={busy}
              onClick={() => {
                setIsRejecting(false);
                setRejectionReason("");
                setRejectionError(null);
                setError(null);
              }}
              className="text-foreground sm:w-auto"
            >
              <XIcon size={16} />
              {t("cancel")}
            </Button>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={confirmClose}
        title={t("confirmCloseTitle")}
        description={t("confirmCloseDesc")}
        confirmLabel={t("confirmCloseBtn")}
        cancelLabel={t("cancel")}
        loading={busyStatus === "CLOSED"}
        onConfirm={() => doTransition("CLOSED")}
        onCancel={() => setConfirmClose(false)}
      />
    </section>
  );
}
