"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { reopenComplaint } from "@/lib/superadmin-actions";
import { Button } from "@/components/ui";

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
    setError(null);
    setBusy(true);
    try {
      const res = await reopenComplaint(complaintId, note);
      if (!res.ok) {
        setError(tCommon("error"));
        return;
      }
      setNote("");
      router.refresh();
    } catch {
      setError(tCommon("error"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-labelledby="sa-actions-heading" className="card p-5 space-y-4">
      <h2 id="sa-actions-heading" className="text-base font-semibold text-foreground">
        {t("actions")}
      </h2>

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-danger/30 bg-danger/8 px-4 py-3 text-sm font-medium text-danger"
        >
          {error}
        </div>
      )}

      <form onSubmit={handleReopen} className="space-y-3">
        <label htmlFor="reopen-note" className="block text-xs font-medium text-zinc-500">
          {t("noteLabel")}
        </label>
        <input
          id="reopen-note"
          type="text"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder={t("notePlaceholder")}
          disabled={busy}
          className="field-input"
        />
        <Button type="submit" disabled={busy}>
          {busy ? t("updating") : tp("reopened")}
        </Button>
      </form>
    </section>
  );
}
