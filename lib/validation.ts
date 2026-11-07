import { z } from "zod";

export const phoneSchema = z
  .string()
  .trim()
  .regex(/^[6-9]\d{9}$/, "phoneInvalid")
  .max(10);

export const descriptionSchema = z
  .string()
  .trim()
  .min(15, "descriptionTooShort")
  .max(2000, "descriptionTooLong");

export const complaintDraftSchema = z.object({
  name: z.string().trim().min(1, "name").max(100),
  phone: phoneSchema,
  ward_id: z.string().trim().min(1, "wardRequired").max(40),
  category: z.string().trim().min(1, "categoryRequired").max(40),
  description: descriptionSchema,
  lat: z.number().min(-90).max(90).nullable(),
  lng: z.number().min(-180).max(180).nullable(),
  address_text: z.string().trim().max(300).optional().default(""),
});

export type ComplaintDraft = z.infer<typeof complaintDraftSchema>;

export const trackByTicketSchema = z.object({
  ticket_no: z.string().trim().regex(/^W-\d{4}-\d{6}$/, "invalidTicket"),
});

export const trackByPhoneSchema = z.object({
  phone: phoneSchema,
});

export function normalizePhone(raw: string) {
  let digits = raw.replace(/[^\d+]/g, "");
  if (digits.startsWith("+91")) digits = digits.slice(3);
  if (digits.startsWith("91") && digits.length === 12) digits = digits.slice(2);
  return digits;
}
