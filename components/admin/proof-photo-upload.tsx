"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import imageCompression from "browser-image-compression";
import { hasSupabase, isDevMode } from "@/lib/config";
import { PROOF_PHOTO_BUCKET } from "@/lib/constants";
import { createClient } from "@/lib/supabase/client";
import { addProofPhoto } from "@/lib/admin-actions";
import {
  actionErrorKey,
  safeActionError,
  validatePhotoFile,
} from "@/lib/stability";
import { Button } from "@/components/ui";

interface ProofPhotoUploadProps {
  complaintId: string;
  wardId: string;
  locale: string;
}

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

export function ProofPhotoUpload({ complaintId, wardId }: ProofPhotoUploadProps) {
  const t = useTranslations("admin.detail");
  const tCommon = useTranslations("common");
  const router = useRouter();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setError(null);
    if (!validatePhotoFile(file)) {
      e.target.value = "";
      setError(tCommon("error"));
      return;
    }
    setSelectedFile(file);

    // Generate preview
    const objectUrl = URL.createObjectURL(file);
    setPreview(objectUrl);
  }

  async function handleUpload() {
    if (!selectedFile) return;

    setError(null);
    setBusy(true);

    try {
      // Compress the image before upload
      const compressed = await imageCompression(selectedFile, {
        maxSizeMB: 1,
        maxWidthOrHeight: 1920,
        useWebWorker: true,
        fileType: "image/jpeg",
      });

      let storagePath: string;
      if (isDevMode()) {
        storagePath = await readAsDataUrl(compressed);
      } else {
        if (!hasSupabase()) {
          setError(tCommon("error"));
          return;
        }
        storagePath = `proof/${wardId}/${complaintId}/${Date.now()}.jpg`;
        const supabase = createClient();
        const { error: uploadError } = await supabase.storage
          .from(PROOF_PHOTO_BUCKET)
          .upload(storagePath, compressed, {
            contentType: "image/jpeg",
            upsert: false,
          });

        if (uploadError) {
          setError(tCommon("error"));
          return;
        }
      }

      // Record in database
      const result = await addProofPhoto(complaintId, storagePath);
      if (!result.ok) {
        const key = actionErrorKey(result.error);
        setError(key === "proofRequired" ? t("proofRequired") : tCommon("error"));
        return;
      }

      clearSelection();
      router.refresh();
    } catch (err) {
      const key = safeActionError(err);
      setError(key === "proofRequired" ? t("proofRequired") : tCommon("error"));
    } finally {
      setBusy(false);
    }
  }

  function clearSelection() {
    setSelectedFile(null);
    setPreview(null);
    setError(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  return (
    <section aria-labelledby="upload-heading" className="card p-5 space-y-4">
      <h2 id="upload-heading" className="text-base font-semibold text-foreground">
        {t("uploadProof")}
      </h2>

      {error && (
        <div role="alert" className="rounded-lg border border-danger/30 bg-danger/8 px-4 py-3 text-sm font-medium text-danger">
          {error}
        </div>
      )}

      {/* File input */}
      {!preview && (
        <label
          htmlFor="proof-photo"
          className="flex min-h-28 cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-primary/30 bg-primary/3 p-6 text-center transition-colors hover:border-primary/60 hover:bg-primary/5"
        >
          <span className="text-3xl" aria-hidden="true">📷</span>
          <span className="text-sm font-medium text-primary">
            {t("uploadProof")}
          </span>
          <span className="text-xs text-zinc-500">JPG, PNG, WEBP</span>
          <input
            id="proof-photo"
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="sr-only"
            onChange={handleFileChange}
            disabled={busy}
          />
        </label>
      )}

      {/* Preview */}
      {preview && (
        <div className="space-y-3">
          <div className="relative overflow-hidden rounded-xl border border-zinc-200">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={preview}
              alt="Selected proof photo preview"
              className="max-h-72 w-full object-contain bg-zinc-50"
            />
          </div>
          <div className="flex gap-2">
            <Button
              variant="primary"
              disabled={busy}
              onClick={handleUpload}
              className="sm:w-auto"
            >
              {busy ? "Uploading…" : "Upload photo"}
            </Button>
            <Button
              variant="ghost"
              disabled={busy}
              onClick={clearSelection}
              className="sm:w-auto text-foreground"
            >
              Remove
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}
