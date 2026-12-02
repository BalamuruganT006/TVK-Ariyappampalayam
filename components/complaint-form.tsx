"use client";

import { useCallback, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import imageCompression from "browser-image-compression";
import { submitComplaint } from "@/lib/actions";
import { hasSupabase, turnstileSiteKey } from "@/lib/config";
import {
  actionErrorKey,
  normalizeIndianPhone,
  safeActionError,
  validatePhotoFile,
} from "@/lib/stability";
import { createClient } from "@/lib/supabase/client";
import { ISSUE_PHOTO_BUCKET, MAX_PHOTOS, MAX_PHOTO_MB } from "@/lib/constants";
import type { WardOption } from "@/lib/wards";
import { Button, Field, Select, TextArea, TextInput } from "@/components/ui";
import { Turnstile } from "@/components/turnstile";

type Step = "details" | "success";

interface Result {
  ticket_no: string;
  due_at: string;
}

interface PendingPhoto {
  id: string;
  previewUrl: string;
  file: File;
}

export function ComplaintForm({ wards }: { wards: WardOption[] }) {
  const t = useTranslations("file");
  const tS = useTranslations("success");
  const tCommon = useTranslations("common");
  const tCat = useTranslations("categories");
  const tWards = useTranslations("wards");
  const locale = useLocale();
  const router = useRouter();
  const supabaseReady = hasSupabase();

  const [step, setStep] = useState<Step>("details");

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [wardId, setWardId] = useState(
    wards.length === 1 ? wards[0].id : ""
  );
  const selectedWard = wards.find((w) => w.id === wardId) ?? null;
  const [category, setCategory] = useState("");
  const [description, setDescription] = useState("");
  const [latLng, setLatLng] = useState<{ lat: number; lng: number } | null>(
    null
  );
  const [detectingLoc, setDetectingLoc] = useState(false);
  const [photos, setPhotos] = useState<PendingPhoto[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [turnstileReset, setTurnstileReset] = useState(0);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const siteKey = turnstileSiteKey();

  const errKey = useCallback(
    (key: string) => {
      if (key === "error") return tCommon("error");
      const lookup = t(`errors.${key}`);
      return lookup === `errors.${key}` ? tCommon("error") : lookup;
    },
    [t, tCommon]
  );

  const detectLocation = () => {
    if (!("geolocation" in navigator)) {
      setErrors((prev) => ({ ...prev, location: t("detectFailed") }));
      return;
    }
    setDetectingLoc(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLatLng({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setDetectingLoc(false);
        setErrors((prev) => ({ ...prev, location: "" }));
      },
      () => {
        setDetectingLoc(false);
        setErrors((prev) => ({ ...prev, location: t("detectFailed") }));
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const addPhotos = async (files: FileList | null) => {
    if (!files) return;
    const next = [...photos];
    for (const file of Array.from(files)) {
      if (next.length >= MAX_PHOTOS) break;
      if (!validatePhotoFile(file)) {
        setErrors((prev) => ({ ...prev, photos: errKey("error") }));
        continue;
      }
      let processed = file;
      if (file.size > MAX_PHOTO_MB * 1024 * 1024) {
        processed = await imageCompression(file, {
          maxSizeMB: MAX_PHOTO_MB,
          maxWidthOrHeight: 1600,
          useWebWorker: true,
          fileType: "image/jpeg",
        });
      }
      next.push({
        id: crypto.randomUUID(),
        previewUrl: URL.createObjectURL(processed),
        file: processed,
      });
    }
    setPhotos(next);
    setErrors((prev) => ({ ...prev, photos: "" }));
  };

  const removePhoto = (id: string) => {
    setPhotos((prev) => {
      const target = prev.find((p) => p.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((p) => p.id !== id);
    });
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrors: Record<string, string> = {};
    const normalizedPhone = normalizeIndianPhone(phone);

    if (!name.trim()) nextErrors.name = errKey("name");
    if (!normalizedPhone) nextErrors.phone = errKey("phoneInvalid");
    if (!wardId) nextErrors.wardId = errKey("wardRequired");
    if (!category) nextErrors.category = errKey("categoryRequired");
    if (description.trim().length < 15)
      nextErrors.description = errKey("descriptionTooShort");
    if (description.trim().length > 2000)
      nextErrors.description = errKey("descriptionTooLong");
    if (photos.length < 1) nextErrors.photos = errKey("photoRequired");
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;
    if (siteKey && !turnstileToken) {
      setErrors((prev) => ({ ...prev, form: errKey("captchaFailed") }));
      return;
    }

    setBusy(true);
    try {
      const paths = await uploadPhotos();
      const res = await submitComplaint({
        name: name.trim(),
        phone: normalizedPhone,
        ward_id: wardId,
        category,
        description: description.trim(),
        lat: latLng?.lat ?? null,
        lng: latLng?.lng ?? null,
        address_text: "",
        photoNames: paths,
        turnstileToken: turnstileToken ?? undefined,
      });
      if (!res.ok) {
        setErrors((prev) => ({
          ...prev,
          form: errKey(actionErrorKey(res.error)),
        }));
        setTurnstileToken(null);
        setTurnstileReset((n) => n + 1);
        return;
      }
      setResult(res.data);
      setStep("success");
    } catch (err) {
      setErrors((prev) => ({
        ...prev,
        form: errKey(safeActionError(err)),
      }));
      setTurnstileToken(null);
      setTurnstileReset((n) => n + 1);
    } finally {
      setBusy(false);
    }
  };

  const uploadPhotos = async (): Promise<string[]> => {
    if (!hasSupabase()) {
      throw new Error("notConfigured");
    }
    const supabase = createClient();
    const paths: string[] = [];
    for (const photo of photos) {
      const path = `issue/${wardId}/${crypto.randomUUID()}.${extensionFor(
        photo.file
      )}`;
      const { error } = await supabase.storage
        .from(ISSUE_PHOTO_BUCKET)
        .upload(path, photo.file, {
          contentType: photo.file.type || "image/jpeg",
        });
      if (error) throw error;
      paths.push(path);
    }
    return paths;
  };

  if (step === "success" && result) {
    return (
      <div className="card mt-8 p-8 text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-success/10 text-2xl font-bold text-success">
          ✓
        </div>
        <h2 className="mt-4 text-2xl font-bold text-foreground">
          {tS("title")}
        </h2>

        <p className="mt-6 text-sm font-semibold uppercase tracking-wide text-zinc-500">
          {tS("ticketLabel")}
        </p>
        <p className="select-all text-2xl font-bold tracking-wider text-primary">
          {result.ticket_no}
        </p>

        <p className="mt-6 text-sm font-semibold uppercase tracking-wide text-zinc-500">
          {tS("dueLabel")}
        </p>
        <p className="text-lg font-semibold text-foreground">
          {formatDue(result.due_at, locale)}
        </p>

        <p className="mt-4 text-sm text-zinc-600">{tS("smsNote")}</p>

        <div className="mt-8 flex flex-col gap-3 sm:flex-row">
          <Button onClick={() => router.push("/track")}>
            {tS("trackCta")}
          </Button>
          <Button
            variant="secondary"
            onClick={() => {
              setStep("details");
              setResult(null);
              setName("");
              setPhone("");
              setWardId(wards.length === 1 ? wards[0].id : "");
              setCategory("");
              setDescription("");
              setLatLng(null);
              setTurnstileToken(null);
              setTurnstileReset((n) => n + 1);
              setPhotos((prev) => {
                prev.forEach((p) => URL.revokeObjectURL(p.previewUrl));
                return [];
              });
            }}
          >
            {tS("newCta")}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <form className="card mt-8 space-y-6 p-6 sm:p-8" onSubmit={submit}>
      {!supabaseReady && (
        <p
          role="alert"
          className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-900"
        >
          {errKey("notConfigured")}
        </p>
      )}
      {errors.form && (
        <p className="rounded-lg bg-danger/10 px-4 py-3 text-sm font-medium text-danger">
          {errors.form}
        </p>
      )}

      <Field label={t("name")} htmlFor="name" required>
        <TextInput
          id="name"
          name="name"
          autoComplete="name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={t("namePlaceholder")}
          aria-invalid={Boolean(errors.name)}
        />
        {errors.name && <p className="text-xs text-danger">{errors.name}</p>}
      </Field>

      <Field
        label={t("phone")}
        htmlFor="phone"
        required
        hint={t("phoneHint")}
      >
        <div className="flex items-center gap-2">
          <span className="field-input flex w-20 items-center justify-center bg-bg text-sm text-zinc-500">
            +91
          </span>
          <TextInput
            id="phone"
            name="phone"
            inputMode="numeric"
            maxLength={10}
            autoComplete="tel-national"
            value={phone}
            onChange={(e) => {
              const digits = e.target.value.replace(/\D/g, "").slice(0, 10);
              setPhone(digits);
            }}
            placeholder={t("phonePlaceholder")}
            aria-invalid={Boolean(errors.phone)}
          />
        </div>
        {errors.phone && <p className="text-xs text-danger">{errors.phone}</p>}
      </Field>

      <div className="grid gap-6 sm:grid-cols-2">
        <Field label={t("wardLabel")} htmlFor="ward" required>
          <Select
            id="ward"
            name="ward"
            value={wardId}
            onChange={(e) => setWardId(e.target.value)}
            aria-invalid={Boolean(errors.wardId)}
          >
            {wards.length !== 1 && <option value="">{t("wardHint")}</option>}
            {wards.map((w) => (
              <option key={w.id} value={w.id}>
                {w.ward_number} · {w.name}
              </option>
            ))}
          </Select>
          {selectedWard?.incharge_name && !errors.wardId && (
            <p className="text-xs text-zinc-500">
              {tWards("incharge")}: {selectedWard.incharge_name}
            </p>
          )}
          {errors.wardId && (
            <p className="text-xs text-danger">{errors.wardId}</p>
          )}
        </Field>

        <Field label={tCat("label")} htmlFor="category" required>
          <Select
            id="category"
            name="category"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            aria-invalid={Boolean(errors.category)}
            required
          >
            <option value="">{tCat("select")}</option>
            {[
              "water",
              "electricity",
              "drainage",
              "street_light",
              "road",
              "garbage",
              "other",
            ].map((c) => (
              <option key={c} value={c}>
                {tCat(c)}
              </option>
            ))}
          </Select>
          {errors.category && (
            <p className="text-xs text-danger">{errors.category}</p>
          )}
        </Field>
      </div>

      <Field
        label={t("description")}
        htmlFor="description"
        required
        hint={t("descriptionHint")}
      >
        <TextArea
          id="description"
          name="description"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder={t("descriptionPlaceholder")}
          aria-invalid={Boolean(errors.description)}
        />
        {errors.description && (
          <p className="text-xs text-danger">{errors.description}</p>
        )}
      </Field>

      <div>
        <div className="flex items-center gap-2">
          <p className="text-sm font-semibold text-foreground">{t("photos")}</p>
          <span aria-hidden="true" className="text-danger">
            *
          </span>
        </div>
        <p className="text-xs text-zinc-500">{t("photosHint")}</p>
        <div className="mt-2 flex flex-wrap gap-3">
          {photos.map((photo) => (
            <div key={photo.id} className="relative">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={photo.previewUrl}
                alt=""
                className="h-24 w-24 rounded-lg object-cover"
              />
              <button
                type="button"
                aria-label="Remove"
                onClick={() => removePhoto(photo.id)}
                className="absolute -right-2 -top-2 flex h-7 w-7 items-center justify-center rounded-full bg-primary text-background"
              >
                ×
              </button>
            </div>
          ))}
          {photos.length < MAX_PHOTOS && (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex h-24 w-24 items-center justify-center rounded-lg border-2 border-dashed border-primary/30 text-3xl font-bold text-primary/50"
            >
              +
            </button>
          )}
        </div>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={(e) => addPhotos(e.target.files)}
        />
        {errors.photos && (
          <p className="mt-1 text-xs text-danger">{errors.photos}</p>
        )}
      </div>

      <div className="flex items-center justify-between gap-3 rounded-lg bg-bg px-4 py-3">
        <div>
          <p className="text-sm font-semibold text-foreground">
            {t("locationOptional")}
          </p>
          {latLng ? (
            <p className="text-xs text-zinc-600">
              {t("latLong")}: {latLng.lat.toFixed(5)}, {latLng.lng.toFixed(5)}
            </p>
          ) : (
            <p className="text-xs text-zinc-500">{t("wardHint")}</p>
          )}
        </div>
        <Button
          type="button"
          variant="secondary"
          className="w-auto!"
          onClick={detectLocation}
          disabled={detectingLoc}
        >
          {detectingLoc ? t("detecting") : t("detect")}
        </Button>
      </div>
      {errors.location && (
        <p className="text-xs text-danger">{errors.location}</p>
      )}

      {siteKey && (
        <Turnstile
          siteKey={siteKey}
          onToken={setTurnstileToken}
          resetKey={turnstileReset}
        />
      )}

      <Button type="submit" disabled={busy} className="min-h-[52px]">
        {busy ? tCommon("loading") : t("submit")}
      </Button>
    </form>
  );
}

function formatDue(iso: string, locale: string) {
  return new Intl.DateTimeFormat(locale === "ta" ? "ta-IN" : "en-IN", {
    dateStyle: "full",
    timeStyle: "short",
  }).format(new Date(iso));
}

function extensionFor(file: File): string {
  switch (file.type) {
    case "image/png":
      return "png";
    case "image/webp":
      return "webp";
    case "image/heic":
    case "image/heif":
      return "heic";
    default:
      return "jpg";
  }
}
