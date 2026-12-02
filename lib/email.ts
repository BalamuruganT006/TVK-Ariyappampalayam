import "server-only";

import { hasResend } from "@/lib/config";

export interface EmailMessage {
  to: string | string[];
  subject: string;
  text: string;
  html?: string;
}

export interface EmailResult {
  ok: boolean;
  provider: "console" | "resend";
  error?: string;
}

const escapeHtml = (value: string) =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

export function textToHtml(text: string): string {
  return `<div style="font-family:Arial,sans-serif;line-height:1.6">${escapeHtml(
    text
  ).replaceAll("\n", "<br/>")}</div>`;
}

export const DEFAULT_EMAIL_FROM =
  "Ariyappampalayam Ward Centre <tvkariyappampalayamperur27@gmail.com>";

export async function sendEmail(message: EmailMessage): Promise<EmailResult> {
  const recipients = Array.isArray(message.to) ? message.to : [message.to];

  if (!hasResend()) {
    console.info(
      `[email:console] to=${recipients.join(",")} subject="${message.subject}"\n${message.text}`
    );
    return { ok: true, provider: "console" };
  }

  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: process.env.EMAIL_FROM?.trim() || DEFAULT_EMAIL_FROM,
        to: recipients,
        subject: message.subject,
        text: message.text,
        html: message.html ?? textToHtml(message.text),
      }),
    });

    if (!response.ok) {
      const body = await response.text();
      return {
        ok: false,
        provider: "resend",
        error: `Resend ${response.status}: ${body.slice(0, 300)}`,
      };
    }
    return { ok: true, provider: "resend" };
  } catch (error) {
    return {
      ok: false,
      provider: "resend",
      error: error instanceof Error ? error.message : "email failed",
    };
  }
}

export function complaintFiledEmail(input: {
  ticketNo: string;
  wardName: string;
  category: string;
  dueAt: string;
}): EmailMessage {
  return {
    to: "",
    subject: `New complaint ${input.ticketNo} — ${input.wardName}`,
    text: [
      `A new complaint was filed.`,
      ``,
      `Ticket: ${input.ticketNo}`,
      `Ward: ${input.wardName}`,
      `Category: ${input.category}`,
      `Resolve by: ${input.dueAt}`,
      ``,
      `Open the ward dashboard to assign and resolve it.`,
    ].join("\n"),
  };
}
