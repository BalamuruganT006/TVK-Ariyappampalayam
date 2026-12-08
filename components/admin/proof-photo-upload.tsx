"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import imageCompression from "browser-image-compression";
import { toast } from "sonner";
import { uploadProofPhoto } from "@/lib/admin-actions";
import { MAX_PHOTO_MB } from "@/lib/constants";
import {
  actionErrorKey,
  safeActionError,
  validatePhotoFile,
} from "@/lib/stability";
import { Alert } from "@/components/alert";
import { CameraIcon } from "@/components/icons";
import { Button } from "@/components/ui";

interface ProofPhotoUploadProps {
  complaintId: string;
}

const PHOTO_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_PHOTO_BYTES = MAX_PHOTO_MB * 1024 * 1024;

export function ProofPhotoUpload({ complaintId }: ProofPhotoUploadProps) {
  const t = useTranslations("admin.detail");
  const tCommon = useTranslations("common");
  const router = useRouter();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const previewUrlRef = useRef<string | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);

  function setPreviewUrl(url: string | null) {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
    }
    previewUrlRef.current = url;
    setPreview(url);
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setError(null);
    if (!validatePhotoFile(file)) {
      e.target.value = "";
      setError(
        !PHOTO_TYPES.has(file.type)
          ? t("photoType")
          : file.size > MAX_PHOTO_BYTES
            ? t("photoTooLarge")
            : tCommon("error")
      );
      return;
    }
    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
  }

  async function handleUpload() {
    if (!selectedFile || busy) return;

    setError(null);
    setBusy(true);
    setProgress(0);

    try {
      const compressed = await imageCompression(selectedFile, {
        maxSizeMB: 1,
        maxWidthOrHeight: 1920,
        useWebWorker: true,
        fileType: "image/jpeg",
        onProgress: (value) => setProgress(Math.round(value * 0.7)),
      });

      setProgress(85);
      const formData = new FormData();
      formData.set("complaint_id", complaintId);
      formData.set(
        "photo",
        new File([compressed], `proof-${Date.now()}.jpg`, {
          type: compressed.type || "image/jpeg",
        })
      );

      const result = await uploadProofPhoto(formData);
      if (!result.ok) {
        const message =
          actionErrorKey(result.error) === "proofRequired"
            ? t("proofRequired")
            : tCommon("error");
        setError(message);
        toast.error(message);
        return;
      }

      clearSelection();
      toast.success(t("proofUploaded"));
      router.refresh();
    } catch (err) {
      const message =
        safeActionError(err) === "proofRequired"
          ? t("proofRequired")
          : tCommon("error");
      setError(message);
      toast.error(message);
    } finally {
      setBusy(false);
      setProgress(0);
    }
  }

  function clearSelection() {
    setSelectedFile(null);
    setPreviewUrl(null);
    setError(null);
    setProgress(0);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  return (
    <section aria-labelledby="upload-heading" className="card-flat space-y-4 p-5">
      <h2 id="upload-heading" className="text-base font-semibold text-foreground">
        {t("uploadProof")}
      </h2>

      {error && <Alert tone="danger">{error}</Alert>}

      {!preview && (
        <label
          htmlFor="proof-photo"
          className="flex min-h-32 cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-primary/30 bg-primary/3 p-6 text-center transition-colors hover:border-primary/60 hover:bg-primary/5"
        >
          <span className="grid h-12 w-12 place-items-center rounded-full bg-primary-soft text-primary">
            <CameraIcon size={22} />
          </span>
          <span className="text-sm font-semibold text-primary">
            {t("choosePhoto")}
          </span>
          <span className="text-xs text-ink-3">{t("photoHint")}</span>
          <input
            id="proof-photo"
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="sr-only"
            onChange={handleFileChange}
            disabled={busy}
          />
        </label>
      )}

      {preview && (
        <div className="space-y-3">
          <div className="relative overflow-hidden rounded-xl border border-line">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={preview}
              alt={t("choosePhoto")}
              className="max-h-72 w-full bg-bg object-contain"
            />
          </div>

          {busy && (
            <div aria-live="polite" className="space-y-1.5">
              <div className="h-1.5 overflow-hidden rounded-full bg-bg">
                <div
                  className="h-full rounded-full bg-primary transition-[width] duration-300"
                  style={{ width: `${progress}%` }}
                />
              </div>
              <p className="text-xs text-ink-2">
                {progress >= 85 ? t("uploading") : `${progress}%`}
              </p>
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            <Button
              variant="primary"
              loading={busy}
              loadingText={t("uploading")}
              onClick={handleUpload}
              className="sm:w-auto"
            >
              {t("uploadPhoto")}
            </Button>
            <Button
              variant="ghost"
              disabled={busy}
              onClick={clearSelection}
              className="text-foreground sm:w-auto"
            >
              {t("remove")}
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}
