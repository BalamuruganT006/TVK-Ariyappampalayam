export type SmsChannel = "sms" | "whatsapp";

export type SmsEvent =
  | "otp"
  | "ticket_confirmation"
  | "rejection"
  | "ward_admin_reminder"
  | "escalation";

export interface SmsMessage {
  channel: SmsChannel;
  event: SmsEvent;
  to: string;
  template: string;
  body: string;
  vars?: Record<string, string>;
}

export interface SendResult {
  ok: boolean;
  provider: string;
  messageId?: string;
  error?: string;
  sentAt: string;
}

export interface ISmsProvider {
  name: string;
  send(message: SmsMessage): Promise<SendResult>;
}

const taByEvent: Record<SmsEvent, string> = {
  otp: "உங்கள் சரிபார்ப்புக் குறியீடு (OTP): {code}. இது 10 நிமிடங்களுக்கு செல்லுபடியாகும்.",
  ticket_confirmation:
    "உங்கள் குறை பதிவானது. டிக்கெட் எண்: {ticket_no}. எதிர்பார்க்கப்படும் தீர்வு: {due_at}. நிலை அறிய tvk.போர்ட்டல்/நிலை",
  rejection:
    "உங்கள் குறை #{ticket_no} நிராகரிக்கப்பட்டது. காரணம்: {reason}.",
  ward_admin_reminder:
    "நினைவூட்டல்: குறை #{ticket_no} ({category}) காலக்கெடுவுக்கு {hours_remaining} மணி நேரம் உள்ளது.",
  escalation:
    "அவசரம்: குறை #{ticket_no} ({category}) காலக்கெடுவை {overdue} கடந்துவிட்டது.",
};

const enByEvent: Record<SmsEvent, string> = {
  otp: "Your verification code (OTP): {code}. Valid for 10 minutes.",
  ticket_confirmation:
    "Complaint registered. Ticket: {ticket_no}. Expected resolution: {due_at}. Track at the portal.",
  rejection: "Complaint #{ticket_no} was rejected. Reason: {reason}.",
  ward_admin_reminder:
    "Reminder: complaint #{ticket_no} ({category}) is due in {hours_remaining} hours.",
  escalation:
    "Urgent: complaint #{ticket_no} ({category}) is overdue by {overdue}.",
};

const dltTemplateIds: Record<SmsEvent, string> = {
  otp: "DLT-OTP-PENDING",
  ticket_confirmation: "DLT-TICKET-PENDING",
  rejection: "DLT-REJECT-PENDING",
  ward_admin_reminder: "DLT-REMINDER-PENDING",
  escalation: "DLT-ESCALATION-PENDING",
};

export function renderBody(event: SmsEvent, vars: Record<string, string>) {
  const tpl = {
    ...taByEvent,
    ...enByEvent,
  }[event];
  return tpl.replace(/\{(\w+)\}/g, (_m, key) => vars[key] ?? `{${key}}`);
}

function resolveTemplateId(event: SmsEvent) {
  return process.env.SMS_DLT_TEMPLATE_PREFIX
    ? `${process.env.SMS_DLT_TEMPLATE_PREFIX}-${event.toUpperCase()}`
    : dltTemplateIds[event];
}

export class ConsoleSmsProvider implements ISmsProvider {
  name = "console";

  async send(message: SmsMessage): Promise<SendResult> {
    const sentAt = new Date().toISOString();
    const payload = {
      channel: message.channel,
      event: message.event,
      to: message.to,
      template: message.template,
      body: message.body,
      sent_at: sentAt,
    };
    console.log("[sms:console] ", JSON.stringify(payload, null, 2));
    return {
      ok: true,
      provider: this.name,
      messageId: `console-${sentAt}`,
      sentAt,
    };
  }
}

export class Msg91SmsProvider implements ISmsProvider {
  name = "msg91";

  constructor(
    private readonly authKey: string,
    private readonly senderId: string,
    private readonly route = "4"
  ) {}

  async send(message: SmsMessage): Promise<SendResult> {
    const url = new URL("https://control.msg91.com/api/v5/flow/");
    const body = {
      sender: this.senderId,
      route: this.route,
      flow_id: message.template,
      mobiles: message.to.replace("+", ""),
      var1: message.body,
    };
    const res = await fetch(url, {
      method: "POST",
      headers: {
        authkey: this.authKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });
    const text = await res.text();
    return {
      ok: res.ok,
      provider: this.name,
      messageId: `msg91-${Date.now()}`,
      error: res.ok ? undefined : text,
      sentAt: new Date().toISOString(),
    };
  }
}

export function getSmsProvider(): ISmsProvider {
  const authKey = process.env.MSG91_AUTH_KEY;
  const senderId = process.env.MSG91_SENDER_ID;
  if (process.env.SMS_PROVIDER === "msg91" && authKey && senderId) {
    return new Msg91SmsProvider(authKey, senderId);
  }
  return new ConsoleSmsProvider();
}

export function buildMessage(
  event: SmsEvent,
  to: string,
  vars: Record<string, string>,
  channel: SmsChannel = "sms"
): SmsMessage {
  return {
    channel,
    event,
    to,
    template: resolveTemplateId(event),
    body: renderBody(event, vars),
    vars,
  };
}