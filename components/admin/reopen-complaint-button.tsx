"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { reopenComplaint } from "@/lib/superadmin-actions";
import { Alert } from "@/components/alert";
import { Button, Field, TextInput } from "@/components/ui";

export function ReopenComplaintButton({
  complaintId,
}: {
  complaintId: string;
}) {
  const router = useRouter();
  const tp = useTranslations("process");
  const t = useTranslations("admin.detail");
  const tCommon = useTranslations("common");

  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleReopen(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;

    setError(null);
    setBusy(true);
    try {
      const res = await reopenComplaint(complaintId, note);
      if (!res.ok) {
        const message = tCommon("error");
        setError(message);
        toast.error(message);
        return;
      }
      setNote("");
      toast.success(t("reopenedToast"));
      router.refresh();
    } catch {
      const message = tCommon("error");
      setError(message);
      toast.error(message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-labelledby="sa-actions-heading" className="card-flat space-y-4 p-5">
      <h2 id="sa-actions-heading" className="text-base font-semibold text-foreground">
        {t("actions")}
      </h2>

      {error && <Alert tone="danger">{error}</Alert>}

      <form onSubmit={handleReopen} className="space-y-3">
        <Field label={t("noteLabel")} htmlFor="reopen-note">
          <TextInput
            id="reopen-note"
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={t("notePlaceholder")}
            disabled={busy}
          />
        </Field>
        <Button
          type="submit"
          loading={busy}
          loadingText={t("updating")}
          className="sm:w-auto"
        >
          {tp("reopened")}
        </Button>
      </form>
    </section>
  );
}
