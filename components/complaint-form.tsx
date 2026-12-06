"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import imageCompression from "browser-image-compression";
import { toast } from "sonner";
import { submitComplaint } from "@/lib/actions";
import { turnstileSiteKey } from "@/lib/config";
import {
  actionErrorKey,
  normalizeIndianPhone,
  safeActionError,
  validatePhotoFile,
} from "@/lib/stability";
import {
  MAX_DESCRIPTION_LEN,
  MAX_PHOTOS,
  MAX_PHOTO_MB,
  MIN_DESCRIPTION_LEN,
} from "@/lib/constants";
import type { WardOption } from "@/lib/wards";
import { Alert } from "@/components/alert";
import { Button, Field, Select, TextArea, TextInput } from "@/components/ui";
import { Turnstile } from "@/components/turnstile";
import {
  CameraIcon,
  CheckCircleIcon,
  ClockIcon,
  CopyIcon,
  CheckIcon,
} from "@/components/icons";

type Step = "details" | "success";
type FieldName =
  | "name"
  | "phone"
  | "wardId"
  | "category"
  | "description"
  | "photos";

interface Result {
  ticket_no: string;
  due_at: string;
}

interface PendingPhoto {
  id: string;
  previewUrl: string;
  file: File;
}

interface StoredDraft {
  name: string;
  phone: string;
  wardId: string;
  category: string;
  description: string;
  lat: number | null;
  lng: number | null;
}

const DRAFT_KEY = "tvk.complaint.draft.v1";
const PHOTO_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

export function ComplaintForm({
  wards,
  configured,
}: {
  wards: WardOption[];
  configured: boolean;
}) {
  const t = useTranslations("file");
  const tS = useTranslations("success");
  const tCommon = useTranslations("common");
  const tCat = useTranslations("categories");
  const tWards = useTranslations("wards");
  const locale = useLocale();
  const router = useRouter();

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
  const [touched, setTouched] = useState<Partial<Record<FieldName, boolean>>>(
    {}
  );
  const [busy, setBusy] = useState(false);
  const [submitProgress, setSubmitProgress] = useState(0);
  const [submitPhase, setSubmitPhase] = useState<"validating" | "uploading">(
    "validating"
  );
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoProgress, setPhotoProgress] = useState(0);
  const [draftRestored, setDraftRestored] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [copied, setCopied] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [turnstileReset, setTurnstileReset] = useState(0);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const submitGuard = useRef(false);
  const draftLoaded = useRef(false);
  const [draftReady, setDraftReady] = useState(false);
  const siteKey = turnstileSiteKey();

  const errKey = useCallback(
    (key: string) => {
      if (key === "error") return tCommon("error");
      const lookup = t(`errors.${key}`);
      return lookup === `errors.${key}` ? tCommon("error") : lookup;
    },
    [t, tCommon]
  );

  const validate = useCallback(
    (field: FieldName, value: string | number): string => {
      switch (field) {
        case "name": {
          const trimmed = String(value).trim();
          if (!trimmed) return errKey("name");
          if (trimmed.length > 100) return errKey("nameTooLong");
          return "";
        }
        case "phone":
          return normalizeIndianPhone(String(value))
            ? ""
            : errKey("phoneInvalid");
        case "wardId":
          return String(value) ? "" : errKey("wardRequired");
        case "category":
          return String(value) ? "" : errKey("categoryRequired");
        case "description": {
          const trimmed = String(value).trim();
          if (trimmed.length < MIN_DESCRIPTION_LEN)
            return errKey("descriptionTooShort");
          if (trimmed.length > MAX_DESCRIPTION_LEN)
            return errKey("descriptionTooLong");
          return "";
        }
        case "photos":
          return Number(value) < 1 ? errKey("photoRequired") : "";
        default:
          return "";
      }
    },
    [errKey]
  );

  const markTouched = (field: FieldName, value: string | number) => {
    setTouched((prev) => ({ ...prev, [field]: true }));
    setErrors((prev) => ({
      ...prev,
      [field]: validate(field, value),
      form: "",
    }));
  };

  const liveValidate = (field: FieldName, value: string | number) => {
    if (!touched[field]) return;
    setErrors((prev) => ({
      ...prev,
      [field]: validate(field, value),
      form: "",
    }));
  };

  useEffect(() => {
    if (draftLoaded.current) return;
    draftLoaded.current = true;
    try {
      const raw = window.localStorage.getItem(DRAFT_KEY);
      if (!raw) return;
      const draft = JSON.parse(raw) as Partial<StoredDraft>;
      const hasContent =
        (draft.name && draft.name.trim()) ||
        (draft.phone && draft.phone.trim()) ||
        (draft.category && draft.category.trim()) ||
        (draft.description && draft.description.trim());
      if (!hasContent) {
        window.localStorage.removeItem(DRAFT_KEY);
        return;
      }
      if (typeof draft.name === "string") setName(draft.name);
      if (typeof draft.phone === "string") setPhone(draft.phone);
      if (typeof draft.category === "string") setCategory(draft.category);
      if (typeof draft.description === "string")
        setDescription(draft.description);
      if (typeof draft.lat === "number" && typeof draft.lng === "number") {
        setLatLng({ lat: draft.lat, lng: draft.lng });
      }
      if (draft.wardId && wards.some((w) => w.id === draft.wardId)) {
        setWardId(draft.wardId);
      }
      setDraftRestored(true);
    } catch {
      window.localStorage.removeItem(DRAFT_KEY);
    } finally {
      setDraftReady(true);
    }
  }, [wards]);

  useEffect(() => {
    if (!draftReady || step === "success") return;
    const hasContent = Boolean(
      name.trim() ||
        phone.trim() ||
        wardId ||
        category ||
        description.trim() ||
        latLng
    );
    const timer = window.setTimeout(() => {
      try {
        if (!hasContent) {
          window.localStorage.removeItem(DRAFT_KEY);
          return;
        }
        const draft: StoredDraft = {
          name,
          phone,
          wardId,
          category,
          description,
          lat: latLng?.lat ?? null,
          lng: latLng?.lng ?? null,
        };
        window.localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
      } catch {
        // Storage may be unavailable in private mode; the form still works.
      }
    }, 500);
    return () => window.clearTimeout(timer);
  }, [draftReady, step, name, phone, wardId, category, description, latLng]);

  const clearDraft = (withToast = false) => {
    window.localStorage.removeItem(DRAFT_KEY);
    setName("");
    setPhone("");
    setWardId(wards.length === 1 ? wards[0].id : "");
    setCategory("");
    setDescription("");
    setLatLng(null);
    setErrors({});
    setTouched({});
    setDraftRestored(false);
    if (withToast) toast.success(t("draftDiscarded"));
  };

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
    if (!files || photoBusy) return;
    const candidates = Array.from(files).slice(0, MAX_PHOTOS - photos.length);
    if (candidates.length === 0) {
      setErrors((prev) => ({ ...prev, photos: errKey("photoLimit") }));
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }

    setPhotoBusy(true);
    setPhotoProgress(0);
    const next = [...photos];
    let firstError = "";

    for (let index = 0; index < candidates.length; index += 1) {
      const file = candidates[index];
      if (!validatePhotoFile(file)) {
        if (!PHOTO_TYPES.has(file.type)) firstError ||= errKey("photoType");
        else if (file.size > 5 * 1024 * 1024)
          firstError ||= errKey("photoTooLarge");
        else firstError ||= errKey("error");
        continue;
      }
      let processed = file;
      if (file.size > MAX_PHOTO_MB * 1024 * 1024) {
        try {
          processed = await imageCompression(file, {
            maxSizeMB: MAX_PHOTO_MB,
            maxWidthOrHeight: 1600,
            useWebWorker: true,
            fileType: "image/jpeg",
            onProgress: (progress) => {
              const overall =
                ((index + progress / 100) / candidates.length) * 100;
              setPhotoProgress(Math.min(99, Math.round(overall)));
            },
          });
        } catch {
          firstError ||= errKey("error");
          continue;
        }
      }
      next.push({
        id: crypto.randomUUID(),
        previewUrl: URL.createObjectURL(processed),
        file: processed,
      });
      setPhotoProgress(
        Math.round(((index + 1) / candidates.length) * 100)
      );
    }

    setPhotos(next);
    setPhotoProgress(0);
    setPhotoBusy(false);
    if (fileInputRef.current) fileInputRef.current.value = "";
    setTouched((prev) => ({ ...prev, photos: true }));
    setErrors((prev) => ({
      ...prev,
      photos: firstError || (next.length < 1 ? errKey("photoRequired") : ""),
    }));
  };

  const removePhoto = (id: string) => {
    const remaining = photos.filter((p) => p.id !== id);
    setPhotos((prev) => {
      const target = prev.find((p) => p.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((p) => p.id !== id);
    });
    setTouched((prev) => ({ ...prev, photos: true }));
    setErrors((prev) => ({
      ...prev,
      photos: remaining.length < 1 ? errKey("photoRequired") : "",
    }));
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitGuard.current) return;

    const normalizedPhone = normalizeIndianPhone(phone);
    const nextErrors: Record<string, string> = {};
    const fieldValues: Record<FieldName, string | number> = {
      name,
      phone,
      wardId,
      category,
      description,
      photos: photos.length,
    };
    (Object.keys(fieldValues) as FieldName[]).forEach((field) => {
      const message = validate(
        field,
        field === "phone" ? normalizedPhone : fieldValues[field]
      );
      if (message) nextErrors[field] = message;
    });

    setTouched({
      name: true,
      phone: true,
      wardId: true,
      category: true,
      description: true,
      photos: true,
    });
    setErrors(nextErrors);

    if (Object.keys(nextErrors).length > 0) {
      const first = (
        ["name", "phone", "wardId", "category", "description"] as FieldName[]
      ).find((field) => nextErrors[field]);
      if (first) {
        window.requestAnimationFrame(() => {
          document.getElementById(first)?.focus();
        });
      }
      return;
    }

    if (siteKey && !turnstileToken) {
      setErrors((prev) => ({ ...prev, form: errKey("captchaFailed") }));
      return;
    }

    submitGuard.current = true;
    setBusy(true);
    setSubmitPhase("validating");
    setSubmitProgress(8);
    const progressTimer = window.setInterval(() => {
      setSubmitProgress((prev) => (prev < 88 ? prev + 4 : prev));
    }, 450);

    try {
      const formData = new FormData();
      formData.set("name", name.trim());
      formData.set("phone", normalizedPhone);
      formData.set("ward_id", wardId);
      formData.set("category", category);
      formData.set("description", description.trim());
      formData.set("lat", latLng ? String(latLng.lat) : "");
      formData.set("lng", latLng ? String(latLng.lng) : "");
      formData.set("address_text", "");
      if (turnstileToken) formData.set("turnstileToken", turnstileToken);
      photos.forEach((photo, index) => {
        formData.append(
          "photos",
          new File(
            [photo.file],
            `photo-${index + 1}.${extensionFor(photo.file)}`,
            { type: photo.file.type || "image/jpeg" }
          )
        );
      });

      setSubmitPhase("uploading");
      setSubmitProgress(40);
      const res = await submitComplaint(formData);
      window.clearInterval(progressTimer);

      if (!res.ok) {
        setErrors((prev) => ({
          ...prev,
          form: errKey(actionErrorKey(res.error)),
        }));
        setTurnstileToken(null);
        setTurnstileReset((n) => n + 1);
        return;
      }

      setSubmitProgress(100);
      window.localStorage.removeItem(DRAFT_KEY);
      setDraftRestored(false);
      setResult(res.data);
      setStep("success");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      window.clearInterval(progressTimer);
      setErrors((prev) => ({
        ...prev,
        form: errKey(safeActionError(err)),
      }));
      setTurnstileToken(null);
      setTurnstileReset((n) => n + 1);
    } finally {
      submitGuard.current = false;
      setBusy(false);
      setSubmitProgress(0);
      setSubmitPhase("validating");
    }
  };

  const copyTicket = async () => {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(result.ticket_no);
      setCopied(true);
      toast.success(tS("copied"));
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      toast.error(tS("copyFailed"));
    }
  };

  const startOver = () => {
    setStep("details");
    setResult(null);
    setCopied(false);
    setName("");
    setPhone("");
    setWardId(wards.length === 1 ? wards[0].id : "");
    setCategory("");
    setDescription("");
    setLatLng(null);
    setErrors({});
    setTouched({});
    setTurnstileToken(null);
    setTurnstileReset((n) => n + 1);
    window.localStorage.removeItem(DRAFT_KEY);
    setPhotos((prev) => {
      prev.forEach((p) => URL.revokeObjectURL(p.previewUrl));
      return [];
    });
  };

  if (step === "success" && result) {
    return (
      <div className="card mt-8 overflow-hidden">
        <div className="hero-band px-6 py-8 text-center sm:px-8">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-white/15 text-white ring-1 ring-white/25">
            <CheckCircleIcon className="h-9 w-9" />
          </div>
          <p className="mt-4 text-xs font-semibold uppercase tracking-[0.18em] text-white/70">
            {tS("eyebrow")}
          </p>
          <h2 className="mt-1 text-2xl font-bold text-white sm:text-3xl">
            {tS("title")}
          </h2>
        </div>

        <div className="space-y-6 p-6 sm:p-8">
          <div className="rounded-xl border border-dashed border-primary/35 bg-primary-soft/40 px-5 py-5 text-center">
            <p className="eyebrow justify-center text-primary/80">
              {tS("ticketLabel")}
            </p>
            <p className="mt-2 select-all break-all font-mono text-2xl font-bold tracking-wider text-primary sm:text-3xl">
              {result.ticket_no}
            </p>
            <Button
              type="button"
              variant="secondary"
              className="mt-4 w-auto!"
              onClick={copyTicket}
            >
              {copied ? (
                <CheckIcon className="h-4 w-4" />
              ) : (
                <CopyIcon className="h-4 w-4" />
              )}
              {copied ? tS("copied") : tS("copy")}
            </Button>
          </div>

          <div className="flex flex-col gap-3 rounded-xl bg-bg px-5 py-4 text-left sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-accent-soft text-accent-dark">
                <ClockIcon className="h-5 w-5" />
              </span>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-ink-3">
                  {tS("dueLabel")}
                </p>
                <p className="font-semibold text-foreground">
                  {formatDue(result.due_at, locale)}
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-2 text-sm text-ink-2">
            <p>{tS("resolutionNote")}</p>
            <p>{tS("smsNote")}</p>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row">
            <Button
              type="button"
              onClick={() => router.push("/track")}
              className="sm:flex-1"
            >
              {tS("trackCta")}
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={startOver}
              className="sm:flex-1"
            >
              {tS("newCta")}
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <form
      className="card mt-8 space-y-6 p-5 sm:p-8"
      onSubmit={submit}
      noValidate
    >
      {!configured && <Alert tone="warning">{errKey("notConfigured")}</Alert>}
      {errors.form && <Alert tone="danger">{errors.form}</Alert>}
      {draftRestored && (
        <Alert
          tone="info"
          title={t("draftRestored")}
          action={
            <Button
              type="button"
              variant="ghost"
              className="w-auto!"
              onClick={() => clearDraft(true)}
            >
              {t("draftDiscard")}
            </Button>
          }
        >
          {t("draftRestoredDesc")}
        </Alert>
      )}
      {Object.entries(errors).filter(
        ([key, message]) => key !== "form" && Boolean(message)
      ).length > 1 && <Alert tone="danger">{t("formErrors")}</Alert>}

      <Field label={t("name")} htmlFor="name" required error={errors.name}>
        <TextInput
          id="name"
          name="name"
          autoComplete="name"
          maxLength={100}
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            liveValidate("name", e.target.value);
          }}
          onBlur={() => markTouched("name", name)}
          placeholder={t("namePlaceholder")}
          aria-invalid={Boolean(errors.name)}
        />
      </Field>

      <Field
        label={t("phone")}
        htmlFor="phone"
        required
        hint={t("phoneHint")}
        error={errors.phone}
      >
        <div className="flex min-h-[44px] overflow-hidden rounded-lg border border-line bg-surface transition focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/15">
          <span className="flex w-16 shrink-0 items-center justify-center border-r border-line bg-bg text-sm font-semibold text-ink-2">
            +91
          </span>
          <input
            id="phone"
            name="phone"
            type="tel"
            inputMode="numeric"
            maxLength={10}
            autoComplete="tel-national"
            value={phone}
            onChange={(e) => {
              const digits = e.target.value.replace(/\D/g, "").slice(0, 10);
              setPhone(digits);
              liveValidate("phone", digits);
            }}
            onBlur={() => markTouched("phone", phone)}
            placeholder={t("phonePlaceholder")}
            aria-invalid={Boolean(errors.phone)}
            className="w-full bg-transparent px-3 py-2.5 text-base text-foreground outline-none placeholder:text-ink-3/70"
          />
        </div>
      </Field>

      <div className="grid gap-6 sm:grid-cols-2">
        <Field
          label={t("wardLabel")}
          htmlFor="ward"
          required
          error={errors.wardId}
        >
          <Select
            id="ward"
            name="ward"
            value={wardId}
            onChange={(e) => {
              setWardId(e.target.value);
              liveValidate("wardId", e.target.value);
            }}
            onBlur={() => markTouched("wardId", wardId)}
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
            <p className="text-xs text-ink-3">
              {tWards("incharge")}: {selectedWard.incharge_name}
            </p>
          )}
        </Field>

        <Field
          label={tCat("label")}
          htmlFor="category"
          required
          error={errors.category}
        >
          <Select
            id="category"
            name="category"
            value={category}
            onChange={(e) => {
              setCategory(e.target.value);
              liveValidate("category", e.target.value);
            }}
            onBlur={() => markTouched("category", category)}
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
        </Field>
      </div>

      <Field
        label={t("description")}
        htmlFor="description"
        required
        hint={`${description.trim().length}/${MAX_DESCRIPTION_LEN} · ${t("descriptionHint")}`}
        error={errors.description}
      >
        <TextArea
          id="description"
          name="description"
          maxLength={MAX_DESCRIPTION_LEN}
          value={description}
          onChange={(e) => {
            setDescription(e.target.value);
            liveValidate("description", e.target.value);
          }}
          onBlur={() => markTouched("description", description)}
          placeholder={t("descriptionPlaceholder")}
          aria-invalid={Boolean(errors.description)}
          className="min-h-36"
        />
      </Field>

      <fieldset>
        <legend className="text-sm font-semibold text-foreground">
          {t("photos")} <span aria-hidden="true" className="text-danger">*</span>
        </legend>
        <p className="mt-0.5 text-xs text-ink-3">{t("photosHint")}</p>
        <div className="mt-3 flex flex-wrap gap-3">
          {photos.map((photo, index) => (
            <div key={photo.id} className="group relative">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={photo.previewUrl}
                alt={t("photoAlt", { index: index + 1 })}
                className="h-28 w-28 rounded-xl border border-line object-cover shadow-sm"
              />
              <button
                type="button"
                aria-label={t("removePhoto", { index: index + 1 })}
                onClick={() => removePhoto(photo.id)}
                className="absolute -right-1.5 -top-1.5 flex h-9 w-9 items-center justify-center rounded-full border-2 border-surface bg-primary text-white shadow-md transition hover:bg-primary-dark focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                <span aria-hidden="true" className="text-lg leading-none">
                  ×
                </span>
              </button>
            </div>
          ))}
          {photos.length < MAX_PHOTOS && (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={photoBusy}
              className="flex h-28 w-28 flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-primary/30 bg-primary-soft/20 text-primary transition hover:border-primary/60 hover:bg-primary-soft/50 disabled:cursor-wait disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <CameraIcon className="h-6 w-6" />
              <span className="px-1 text-center text-xs font-semibold leading-tight">
                {photoBusy
                  ? t("compressing", { progress: photoProgress })
                  : t("photosAdd")}
              </span>
            </button>
          )}
        </div>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={(e) => {
            void addPhotos(e.target.files);
          }}
        />
        {photoBusy && (
          <div className="mt-3" aria-live="polite">
            <div
              role="progressbar"
              aria-label={t("compressing", { progress: photoProgress })}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={photoProgress}
              className="h-1.5 overflow-hidden rounded-full bg-primary-soft"
            >
              <div
                className="h-full rounded-full bg-primary transition-[width] duration-300"
                style={{ width: `${photoProgress}%` }}
              />
            </div>
          </div>
        )}
        {errors.photos && (
          <p role="alert" className="mt-2 text-xs font-medium text-danger">
            {errors.photos}
          </p>
        )}
      </fieldset>

      <div className="rounded-xl border border-line bg-bg px-4 py-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-semibold text-foreground">
              {t("locationOptional")}
            </p>
            {latLng ? (
              <p className="mt-0.5 text-xs text-ink-2">
                {t("latLong")}: {latLng.lat.toFixed(5)},{" "}
                {latLng.lng.toFixed(5)}
              </p>
            ) : (
              <p className="mt-0.5 text-xs text-ink-3">{t("wardHint")}</p>
            )}
          </div>
          <Button
            type="button"
            variant="secondary"
            className="w-auto!"
            onClick={detectLocation}
            loading={detectingLoc}
            loadingText={t("detecting")}
          >
            {t("detect")}
          </Button>
        </div>
        {errors.location && (
          <p role="alert" className="mt-2 text-xs font-medium text-danger">
            {errors.location}
          </p>
        )}
      </div>

      {siteKey && (
        <Turnstile
          siteKey={siteKey}
          onToken={setTurnstileToken}
          resetKey={turnstileReset}
        />
      )}

      <div className="space-y-3">
        <Button
          type="submit"
          loading={busy}
          loadingText={t("uploading")}
          disabled={photoBusy}
          fullWidth
          className="min-h-[52px] text-base"
        >
          {t("submit")}
        </Button>
        {busy && (
          <div aria-live="polite">
            <div
              role="progressbar"
              aria-label={t("uploading")}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={submitProgress}
              className="h-2 overflow-hidden rounded-full bg-primary-soft"
            >
              <div
                className="h-full rounded-full bg-primary transition-[width] duration-300"
                style={{ width: `${submitProgress}%` }}
              />
            </div>
            <p className="mt-1.5 text-xs font-medium text-ink-2">
              {submitPhase === "validating"
                ? t("validating")
                : t("uploading")}{" "}
              · {submitProgress}%
            </p>
          </div>
        )}
      </div>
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
