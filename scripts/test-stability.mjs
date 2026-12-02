import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  COMPLAINT_BUCKET,
  ISSUE_PHOTO_BUCKET,
  PROOF_PHOTO_BUCKET,
  bucketForPhotoKind,
  getSignedPhotoUrl,
} from "../lib/storage.ts";
import { getSeedWardOptions, seedStaff, seedWardId } from "../lib/seed.ts";
import { seedStaff as mjsSeedStaff } from "./seed-data.mjs";
import {
  actionErrorKey,
  normalizeIndianPhone,
  safeActionError,
  validateComplaintPhotoPath,
  validatePhotoFile,
  validatePhotoName,
  validateProofPhotoPath,
} from "../lib/stability.ts";

function readRepoFile(relativePath) {
  return readFileSync(resolve(process.cwd(), relativePath), "utf8");
}

test("normalizes Indian phone numbers to ten digits", () => {
  assert.equal(normalizeIndianPhone("+91 98765 43210"), "9876543210");
  assert.equal(normalizeIndianPhone("919876543210"), "9876543210");
  assert.equal(normalizeIndianPhone("(98765) 43210"), "9876543210");
  assert.equal(normalizeIndianPhone("09876543210"), "9876543210");
  assert.equal(normalizeIndianPhone("9876543210"), "9876543210");
});

test("rejects phone numbers that are not valid Indian mobile numbers", () => {
  assert.equal(normalizeIndianPhone("1234567890"), "");
  assert.equal(normalizeIndianPhone("5551234567"), "");
  assert.equal(normalizeIndianPhone("+915551234567"), "");
  assert.equal(normalizeIndianPhone("987654321"), "");
  assert.equal(normalizeIndianPhone("abcdefghij"), "");
});

test("accepts only jpg, png and webp photo file names", () => {
  assert.equal(validatePhotoName("street.jpg"), true);
  assert.equal(validatePhotoName("street.JPEG"), true);
  assert.equal(validatePhotoName("street.png"), true);
  assert.equal(validatePhotoName("street.webp"), true);
  assert.equal(validatePhotoName("street.gif"), false);
  assert.equal(validatePhotoName("street.svg"), false);
  assert.equal(validatePhotoName("street.jpg.exe"), false);
});

test("rejects photo file names that can escape storage paths", () => {
  assert.equal(validatePhotoName("../street.jpg"), false);
  assert.equal(validatePhotoName("folder\\street.jpg"), false);
  assert.equal(validatePhotoName("..street.jpg"), false);
  assert.equal(validatePhotoName("street..jpg"), false);
  assert.equal(validatePhotoName(""), false);
});

test("rejects photo files over five megabytes", () => {
  assert.equal(
    validatePhotoFile({ name: "street.jpg", size: 5 * 1024 * 1024, type: "image/jpeg" }),
    true
  );
  assert.equal(
    validatePhotoFile({ name: "street.jpg", size: 5 * 1024 * 1024 + 1, type: "image/jpeg" }),
    false
  );
  assert.equal(
    validatePhotoFile({ name: "street.gif", size: 1024, type: "image/gif" }),
    false
  );
});

test("validates complaint photo paths against the submitted ward", () => {
  const wardId = "11111111-1111-4111-8111-111111111111";
  const photoId = "22222222-2222-4222-8222-222222222222";

  assert.equal(
    validateComplaintPhotoPath(`issue/${wardId}/${photoId}.jpg`, wardId),
    true
  );
  assert.equal(
    validateComplaintPhotoPath(`issue/${wardId}/${photoId}.png`, wardId),
    true
  );
  assert.equal(
    validateComplaintPhotoPath(
      `issue/33333333-3333-4333-8333-333333333333/${photoId}.jpg`,
      wardId
    ),
    false
  );
  assert.equal(
    validateComplaintPhotoPath(`issue/${wardId}/../../secret.jpg`, wardId),
    false
  );
  assert.equal(
    validateComplaintPhotoPath(`issue/${wardId}/${photoId}.gif`, wardId),
    false
  );
});

test("validates proof photo paths against the ward and complaint", () => {
  const wardId = "11111111-1111-4111-8111-111111111111";
  const complaintId = "22222222-2222-4222-8222-222222222222";

  assert.equal(
    validateProofPhotoPath(`proof/${wardId}/${complaintId}/1730000000000.jpg`, wardId, complaintId),
    true
  );
  assert.equal(
    validateProofPhotoPath(`proof/${wardId}/${complaintId}/1730000000000.webp`, wardId, complaintId),
    true
  );
  assert.equal(
    validateProofPhotoPath(`proof/${wardId}/33333333-3333-4333-8333-333333333333/1730000000000.jpg`, wardId, complaintId),
    false
  );
  assert.equal(
    validateProofPhotoPath(`proof/${wardId}/${complaintId}/../../../secret.jpg`, wardId, complaintId),
    false
  );
});

test("maps action errors to known keys and hides raw messages", () => {
  assert.equal(actionErrorKey("rateLimited"), "rateLimited");
  assert.equal(actionErrorKey("notConfigured"), "notConfigured");
  assert.equal(actionErrorKey("duplicate key value violates unique constraint"), "error");
  assert.equal(actionErrorKey(null), "error");
  assert.equal(safeActionError(new Error("duplicate key value violates unique constraint")), "error");
  assert.equal(safeActionError(new Error("notConfigured")), "notConfigured");
});

test("dynamic rendering and realtime subscriptions are wired across all dashboards and track", () => {
  const dashboardRoutes = [
    "app/[locale]/admin/(protected)/dashboard/page.tsx",
    "app/[locale]/admin/(protected)/complaints/page.tsx",
    "app/[locale]/admin/(protected)/complaints/[id]/page.tsx",
    "app/[locale]/zonal/(protected)/dashboard/page.tsx",
    "app/[locale]/zonal/(protected)/complaints/page.tsx",
    "app/[locale]/zonal/(protected)/complaints/[id]/page.tsx",
    "app/[locale]/zonal/(protected)/escalations/page.tsx",
    "app/[locale]/superadmin/(protected)/dashboard/page.tsx",
    "app/[locale]/superadmin/(protected)/complaints/page.tsx",
    "app/[locale]/superadmin/(protected)/escalations/page.tsx",
    "app/[locale]/superadmin/(protected)/analytics/page.tsx",
    "app/[locale]/superadmin/(protected)/wards/page.tsx",
    "app/[locale]/superadmin/(protected)/reports/page.tsx",
    "app/[locale]/superadmin/(protected)/complaints/[id]/page.tsx",
  ];

  for (const route of dashboardRoutes) {
    const src = readRepoFile(route);
    assert.match(src, /export const dynamic = ["']force-dynamic["']/, `${route} missing force-dynamic`);
    assert.match(src, /<ComplaintRealtime/, `${route} missing ComplaintRealtime`);
  }

  for (const publicRoute of [
    "app/[locale]/file/page.tsx",
    "app/[locale]/track/page.tsx",
    "app/[locale]/wards/page.tsx",
    "app/[locale]/superadmin/login/page.tsx",
  ]) {
    const src = readRepoFile(publicRoute);
    assert.match(src, /export const dynamic = ["']force-dynamic["']/, `${publicRoute} missing force-dynamic`);
  }

  assert.match(readRepoFile("components/track-form.tsx"), /subscribeToTicketUpdates/);
});

test("server actions revalidate layout cache instead of bare root path", () => {
  for (const file of ["lib/actions.ts", "lib/admin-actions.ts", "lib/superadmin-actions.ts"]) {
    const src = readRepoFile(file);
    assert.doesNotMatch(src, /revalidatePath\(["']\/["']\)/, `${file} uses bare revalidatePath("/")`);
  }
});

test("0008_realtime_and_storage migration is strictly additive and non-destructive", () => {
  const sql = readRepoFile("db/migrations/0008_realtime_and_storage.sql");
  const forbidden = /\b(drop\s+table|drop\s+column|truncate|delete\s+from)\b/i;
  assert.doesNotMatch(sql, forbidden);
  assert.match(sql, /'complaint-photos'/);
  assert.match(sql, /supabase_realtime/);
  assert.match(sql, /broadcast_complaint_realtime/);
  assert.doesNotMatch(sql, /citizen_phone/);
});

test("0009_photo_buckets_and_staff_rls migration adds all photo buckets and staff insert policies", () => {
  const sql = readRepoFile("db/migrations/0009_photo_buckets_and_staff_rls.sql");
  const forbidden = /\b(drop\s+table|drop\s+column|truncate|delete\s+from)\b/i;
  assert.doesNotMatch(sql, forbidden);
  assert.match(sql, /'complaint-photos'/);
  assert.match(sql, /'issue-photos'/);
  assert.match(sql, /'proof-photos'/);
  assert.match(sql, /photos_insert_staff/);
  assert.match(sql, /updates_insert_staff/);
});

test("storage helper routes issue and proof photos to dedicated buckets with fallback", async () => {
  assert.equal(COMPLAINT_BUCKET, "complaint-photos");
  assert.equal(ISSUE_PHOTO_BUCKET, "issue-photos");
  assert.equal(PROOF_PHOTO_BUCKET, "proof-photos");
  assert.equal(bucketForPhotoKind("issue"), "issue-photos");
  assert.equal(bucketForPhotoKind("proof"), "proof-photos");

  const tried = [];
  const fakeSupabase = {
    storage: {
      from(bucket) {
        tried.push(bucket);
        return {
          async createSignedUrl(path) {
            if (bucket === "complaint-photos") {
              return { data: { signedUrl: `https://example.test/${bucket}/${path}` }, error: null };
            }
            return { data: null, error: { message: "Object not found" } };
          },
        };
      },
    },
  };

  const url = await getSignedPhotoUrl(fakeSupabase, "proof/w1/c1/1.jpg", "proof");
  assert.equal(url, "https://example.test/complaint-photos/proof/w1/c1/1.jpg");
  assert.deepEqual(tried, ["proof-photos", "complaint-photos"]);
});

test("uses tvkariyappampalayamperur27@gmail.com for super_admin seed and EMAIL_FROM default", () => {
  const expectedEmail = "tvkariyappampalayamperur27@gmail.com";
  const tsSuper = seedStaff.find((member) => member.role === "super_admin");
  const mjsSuper = mjsSeedStaff.find((member) => member.role === "super_admin");
  assert.equal(tsSuper?.email, expectedEmail);
  assert.equal(mjsSuper?.email, expectedEmail);

  const emailSrc = readRepoFile("lib/email.ts");
  assert.match(emailSrc, /Ariyappampalayam Ward Centre <tvkariyappampalayamperur27@gmail\.com>/);
  assert.doesNotMatch(emailSrc, /no-reply@ariyappampalayam\.tvk/);

  const envExample = readRepoFile(".env.local.example");
  assert.match(envExample, /EMAIL_FROM="Ariyappampalayam Ward Centre <tvkariyappampalayamperur27@gmail\.com>"/);
  assert.doesNotMatch(envExample, /NEXT_PUBLIC_TVK_DEV_MODE/);
});

test("mock dev store and simulated fallbacks are completely removed", () => {
  assert.equal(existsSync(resolve(process.cwd(), "lib/dev-store.ts")), false);
  for (const file of [
    "lib/config.ts",
    "lib/auth.ts",
    "lib/wards.ts",
    "lib/actions.ts",
    "lib/admin-actions.ts",
    "lib/zonal-actions.ts",
    "lib/superadmin-actions.ts",
    "lib/complaint-detail.ts",
    "components/complaint-realtime.tsx",
    "components/track-form.tsx",
    "components/complaint-form.tsx",
    "components/admin/proof-photo-upload.tsx",
  ]) {
    const src = readRepoFile(file);
    assert.doesNotMatch(src, /dev-store|isDevMode|NEXT_PUBLIC_TVK_DEV_MODE/, `${file} still references dev/mock mode`);
  }
});

test("0010_ward_admin_notifications migration is strictly additive and notifies ward admins", () => {
  const sql = readRepoFile("db/migrations/0010_ward_admin_notifications.sql");
  const forbidden = /\b(drop\s+table|drop\s+column|truncate|delete\s+from)\b/i;
  assert.doesNotMatch(sql, forbidden);
  assert.match(sql, /create or replace function public\.file_complaint/);
  assert.match(sql, /u\.ward_id = p_ward_id/);
  assert.match(sql, /new_complaint/);
});

test("wards 1 to 15 have canonical UUIDs matching SQL seed and connected ward_admin accounts", () => {
  const enWards = getSeedWardOptions("en");
  const taWards = getSeedWardOptions("ta");
  const seedSql = readRepoFile("db/migrations/0004_seed_ariyappampalayam.sql");

  assert.equal(enWards.length, 15);
  assert.equal(taWards.length, 15);

  for (let n = 1; n <= 15; n += 1) {
    const en = enWards[n - 1];
    const ta = taWards[n - 1];
    const expectedId = seedWardId(n);

    assert.equal(en.ward_number, n);
    assert.equal(ta.ward_number, n);
    assert.equal(en.id, expectedId);
    assert.equal(ta.id, expectedId);
    assert.ok(seedSql.includes(expectedId), `0004 SQL seed missing ${expectedId}`);

    const tsAdmin = seedStaff.find(
      (s) => s.role === "ward_admin" && s.ward_number === n
    );
    const mjsAdmin = mjsSeedStaff.find(
      (s) => s.role === "ward_admin" && s.ward_number === n
    );
    assert.ok(tsAdmin, `lib/seed.ts missing ward_admin for ward ${n}`);
    assert.ok(mjsAdmin, `scripts/seed-data.mjs missing ward_admin for ward ${n}`);
  }
});
