import "server-only";

import { hasSupabase } from "@/lib/config";
import { createClient } from "@/lib/supabase/server";
import { seedWards } from "@/lib/constants";
import type { AppLocale } from "@/i18n/routing";

export interface WardOption {
  id: string;
  ward_number: number;
  name: string;
  incharge_name: string | null;
  incharge_phone: string | null;
}

export async function getWards(locale: AppLocale): Promise<WardOption[]> {
  if (!hasSupabase()) {
    return seedWards.map((w, i) => ({
      id: `seed-${i}`,
      ward_number: w.ward_number,
      name: locale === "ta" ? w.name_ta : w.name_en,
      incharge_name: null,
      incharge_phone: null,
    }));
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("wards")
    .select(
      "id, ward_number, name_ta, name_en, incharge_name, incharge_phone, active"
    )
    .eq("active", true)
    .order("ward_number");

  if (error || !data) return [];

  return data.map((w) => ({
    id: w.id as string,
    ward_number: w.ward_number as number,
    name: locale === "ta" ? (w.name_ta as string) : (w.name_en as string),
    incharge_name: (w.incharge_name as string | null) ?? null,
    incharge_phone: (w.incharge_phone as string | null) ?? null,
  }));
}