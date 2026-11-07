export const isDevMode = () =>
  process.env.NEXT_PUBLIC_TVK_DEV_MODE === "true";

export const hasSupabase = () =>
  Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY &&
      process.env.NEXT_PUBLIC_SUPABASE_URL.startsWith("http")
  );

export const supabaseUrl = () => process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";

export const supabaseAnonKey = () =>
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";

export function assertConfigured(label: string) {
  if (!hasSupabase()) {
    throw new Error(
      `Supabase is not configured. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY (${label}).`
    );
  }
}