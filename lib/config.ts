export const isDevMode = () =>
  process.env.NEXT_PUBLIC_TVK_DEV_MODE === "true";

export const hasSupabase = () =>
  Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) &&
      process.env.NEXT_PUBLIC_SUPABASE_URL.startsWith("http")
  );

export const supabaseUrl = () => process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";

export const supabaseAnonKey = () =>
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??
  "";

export const supabaseServiceKey = () =>
  process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";

export const hasServiceRole = () =>
  Boolean(supabaseUrl() && supabaseServiceKey());

export const siteUrl = () =>
  process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "") ||
  "http://localhost:3000";

export const emailProvider = () =>
  (process.env.EMAIL_PROVIDER ?? "console").toLowerCase();

export const hasResend = () =>
  emailProvider() === "resend" && Boolean(process.env.RESEND_API_KEY);

export const turnstileSiteKey = () =>
  process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? "";

export const turnstileSecretKey = () =>
  process.env.TURNSTILE_SECRET_KEY ?? "";

export const hasTurnstile = () =>
  Boolean(turnstileSiteKey() && turnstileSecretKey());

export function assertConfigured(label: string) {
  if (!hasSupabase()) {
    throw new Error(
      `Supabase is not configured. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY (${label}).`
    );
  }
}