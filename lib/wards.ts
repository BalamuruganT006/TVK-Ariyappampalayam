import "server-only";

import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { hasServerSupabase } from "@/lib/config";
import { getSeedWardOptions } from "@/lib/seed";
import { createClient } from "@/lib/supabase/server";
import type { AppLocale } from "@/i18n/routing";

export interface WardOption {
  id: string;
  ward_number: number;
  name: string;
  zone_id: string | null;
  incharge_name: string | null;
  incharge_phone: string | null;
  secretary2_name: string | null;
  secretary2_phone: string | null;
}

const WARD_SELECT =
  "id, ward_number, name_ta, name_en, zone_id, incharge_name, incharge_phone, secretary2_name, secretary2_phone, active";

function mapWardRow(
  ward: Record<string, unknown>,
  locale: AppLocale
): WardOption {
  return {
    id: ward.id as string,
    ward_number: ward.ward_number as number,
    name: locale === "ta" ? (ward.name_ta as string) : (ward.name_en as string),
    zone_id: (ward.zone_id as string | null) ?? null,
    incharge_name: (ward.incharge_name as string | null) ?? null,
    incharge_phone: (ward.incharge_phone as string | null) ?? null,
    secretary2_name: (ward.secretary2_name as string | null) ?? null,
    secretary2_phone: (ward.secretary2_phone as string | null) ?? null,
  };
}

export async function getWards(locale: AppLocale): Promise<WardOption[]> {
  let client: ReturnType<typeof createSupabaseClient> | null = null;

  if (hasServerSupabase()) {
    client = (await createClient()) as unknown as ReturnType<
      typeof createSupabaseClient
    >;
  } else {
    const serverUrl = process.env.SUPABASE_URL?.trim();
    const serverKey =
      process.env.SUPABASE_PUBLISHABLE_KEY?.trim() ||
      process.env.SUPABASE_ANON_KEY?.trim();
    if (serverUrl && serverKey && serverUrl.startsWith("http")) {
      client = createSupabaseClient(serverUrl, serverKey, {
        auth: { autoRefreshToken: false, persistSession: false },
      });
    }
  }

  if (client) {
    const { data, error } = await client
      .from("wards")
      .select(WARD_SELECT)
      .eq("active", true)
      .order("ward_number");

    if (!error && data && data.length > 0) {
      return data.map((ward) =>
        mapWardRow(ward as Record<string, unknown>, locale)
      );
    }
  }

  return getSeedWardOptions(locale);
}
