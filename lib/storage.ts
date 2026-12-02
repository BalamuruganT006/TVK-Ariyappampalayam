import type { SupabaseClient } from "@supabase/supabase-js";

export const COMPLAINT_BUCKET =
  process.env.NEXT_PUBLIC_TVK_BUCKET?.trim() ||
  process.env.NEXT_PUBLIC_SUPABASE_BUCKET?.trim() ||
  "complaint-photos";

export const ISSUE_PHOTO_BUCKET =
  process.env.NEXT_PUBLIC_TVK_ISSUE_BUCKET?.trim() ||
  process.env.NEXT_PUBLIC_SUPABASE_ISSUE_BUCKET?.trim() ||
  "issue-photos";

export const PROOF_PHOTO_BUCKET =
  process.env.NEXT_PUBLIC_TVK_PROOF_BUCKET?.trim() ||
  process.env.NEXT_PUBLIC_SUPABASE_PROOF_BUCKET?.trim() ||
  "proof-photos";

export type PhotoKind = "issue" | "proof";

export function bucketForPhotoKind(kind: PhotoKind): string {
  return kind === "proof" ? PROOF_PHOTO_BUCKET : ISSUE_PHOTO_BUCKET;
}

export async function getSignedPhotoUrl(
  supabase: Pick<SupabaseClient, "storage">,
  path: string,
  kind: PhotoKind,
  expiresIn = 3600
): Promise<string | null> {
  if (!path) return null;

  const primary = bucketForPhotoKind(kind);
  const candidates =
    primary === COMPLAINT_BUCKET ? [primary] : [primary, COMPLAINT_BUCKET];

  for (const bucket of candidates) {
    const { data, error } = await supabase.storage
      .from(bucket)
      .createSignedUrl(path, expiresIn);
    if (!error && data?.signedUrl) {
      return data.signedUrl;
    }
  }

  return null;
}
