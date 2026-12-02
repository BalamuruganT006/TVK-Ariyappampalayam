import "server-only";

import { hasSupabase } from "@/lib/config";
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

export async function getWards(locale: AppLocale): Promise<WardOption[]> {
  if (!hasSupabase()) {
    return [];
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("wards")
    .select(
      "id, ward_number, name_ta, name_en, zone_id, incharge_name, incharge_phone, secretary2_name, secretary2_phone, active"
    )
    .eq("active", true)
    .order("ward_number");

  if (error || !data) return [];

  return data.map((ward) => ({
    id: ward.id as string,
    ward_number: ward.ward_number as number,
    name: locale === "ta" ? (ward.name_ta as string) : (ward.name_en as string),
    zone_id: (ward.zone_id as string | null) ?? null,
    incharge_name: (ward.incharge_name as string | null) ?? null,
    incharge_phone: (ward.incharge_phone as string | null) ?? null,
    secretary2_name: (ward.secretary2_name as string | null) ?? null,
    secretary2_phone: (ward.secretary2_phone as string | null) ?? null,
  }));
}
