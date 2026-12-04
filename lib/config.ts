export const publicSupabaseUrl = () =>
  process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? "";

export const publicSupabaseAnonKey = () =>
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ||
  "";

export const hasSupabase = () =>
  Boolean(
    publicSupabaseUrl().startsWith("http") && publicSupabaseAnonKey()
  );

export const supabaseUrl = () =>
  publicSupabaseUrl() || process.env.SUPABASE_URL?.trim() || "";

export const supabaseAnonKey = () =>
  publicSupabaseAnonKey() ||
  process.env.SUPABASE_PUBLISHABLE_KEY?.trim() ||
  process.env.SUPABASE_ANON_KEY?.trim() ||
  "";

export const hasServerSupabase = () =>
  Boolean(supabaseUrl().startsWith("http") && supabaseAnonKey());

export const supabaseServiceKey = () =>
  process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
  process.env.SUPABASE_SECRET_KEY?.trim() ||
  "";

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
  if (!hasServerSupabase()) {
    throw new Error(
      `Supabase is not configured. Set NEXT_PUBLIC_SUPABASE_URL or SUPABASE_URL and a publishable/anon key (${label}).`
    );
  }
}