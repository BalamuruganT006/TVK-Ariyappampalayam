import { test } from "node:test";
import assert from "node:assert/strict";
import {
  actionErrorKey,
  normalizeIndianPhone,
  safeActionError,
  validateComplaintPhotoPath,
  validatePhotoFile,
  validatePhotoName,
  validateProofPhotoPath,
} from "../lib/stability.ts";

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
