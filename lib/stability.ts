export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;

const ACTION_ERROR_KEYS = new Set([
  "error",
  "notFound",
  "unauthorized",
  "noWard",
  "noZone",
  "notConfigured",
  "rateLimited",
  "invalidWard",
  "wardRequired",
  "categoryRequired",
  "phoneInvalid",
  "locationPartial",
  "descriptionTooShort",
  "descriptionTooLong",
  "photoRequired",
  "photoLimit",
  "inputRequired",
  "invalidTicket",
  "invalidEmail",
  "passwordTooShort",
  "invalidCredentials",
  "serviceUnavailable",
  "notStaff",
  "name",
  "nameRequired",
  "districtRequired",
  "zoneWardLimit",
  "invalidTransition",
  "proofRequired",
  "rejectionReasonTooShort",
  "cannotDeactivateSelf",
]);

const PHOTO_EXTENSIONS = new Set(["jpg", "jpeg", "png", "webp"]);
const PHOTO_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);
const PATH_SEGMENT = /^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/;

export function normalizeIndianPhone(raw: string): string {
  const compact = raw.trim().replace(/[\s()-]/g, "");
  let digits = compact.replace(/\D/g, "");
  if (compact.startsWith("+91")) digits = digits.slice(2);
  if (digits.length === 12 && digits.startsWith("91")) digits = digits.slice(2);
  if (digits.length === 11 && digits.startsWith("0")) digits = digits.slice(1);
  return /^[6-9]\d{9}$/.test(digits) ? digits : "";
}

export function validatePhotoName(name: unknown): boolean {
  if (typeof name !== "string" || name.length === 0 || name.length > 255) {
    return false;
  }
  if (name.includes("/") || name.includes("\\") || name.includes("\0")) {
    return false;
  }
  if (name.startsWith(".") || name.includes("..")) return false;

  const dot = name.lastIndexOf(".");
  if (dot <= 0 || dot === name.length - 1) return false;
  const extension = name.slice(dot + 1).toLowerCase();
  return PHOTO_EXTENSIONS.has(extension);
}

export function validatePhotoFile(file: unknown): boolean {
  if (!file || typeof file !== "object") return false;
  const candidate = file as { name?: unknown; size?: unknown; type?: unknown };
  if (!validatePhotoName(candidate.name)) return false;
  if (
    typeof candidate.size !== "number" ||
    !Number.isFinite(candidate.size) ||
    candidate.size <= 0 ||
    candidate.size > MAX_PHOTO_BYTES
  ) {
    return false;
  }
  return (
    typeof candidate.type === "string" && PHOTO_MIME_TYPES.has(candidate.type)
  );
}

export function validateComplaintPhotoPath(
  path: unknown,
  wardId: string
): boolean {
  if (typeof path !== "string") return false;
  const parts = path.split("/");
  return (
    parts.length === 3 &&
    parts[0] === "issue" &&
    parts[1] === wardId &&
    PATH_SEGMENT.test(parts[1]) &&
    PATH_SEGMENT.test(parts[2].replace(/\.[^.]+$/, "")) &&
    validatePhotoName(parts[2])
  );
}

export function validateProofPhotoPath(
  path: unknown,
  wardId: string,
  complaintId: string
): boolean {
  if (typeof path !== "string") return false;
  const parts = path.split("/");
  return (
    parts.length === 4 &&
    parts[0] === "proof" &&
    parts[1] === wardId &&
    parts[2] === complaintId &&
    PATH_SEGMENT.test(parts[1]) &&
    PATH_SEGMENT.test(parts[2]) &&
    PATH_SEGMENT.test(parts[3].replace(/\.[^.]+$/, "")) &&
    validatePhotoName(parts[3])
  );
}

export function actionErrorKey(value: unknown): string {
  if (typeof value !== "string") return "error";
  const key = value.trim();
  return ACTION_ERROR_KEYS.has(key) ? key : "error";
}

export function safeActionError(error: unknown): string {
  if (error instanceof Error) return actionErrorKey(error.message);
  return actionErrorKey(error);
}
