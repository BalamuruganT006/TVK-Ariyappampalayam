import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createClient } from "@supabase/supabase-js";

function loadEnvLocal() {
  const file = resolve(process.cwd(), ".env.local");
  if (!existsSync(file)) return;

  const text = readFileSync(file, "utf8");
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;

    const match = line.match(/^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
    if (!match) continue;

    const key = match[1];
    let value = match[2].trim();
    const quoted =
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"));

    if (quoted) {
      value = value.slice(1, -1);
    } else {
      const comment = value.indexOf(" #");
      if (comment !== -1) value = value.slice(0, comment).trim();
    }

    if (process.env[key] === undefined) process.env[key] = value;
  }
}

function requiredEnv(name) {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(
      `Missing ${name}. Add it to .env.local (see .env.local.example) and re-run.`
    );
  }
  return value;
}

const checks = [];

function record(name, ok, detail) {
  checks.push({ name, ok });
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ` - ${detail}` : ""}`);
}

const isValidPhone = (value) =>
  value == null || value === "" || /^[6-9][0-9]{9}$/.test(value);

async function main() {
  loadEnvLocal();

  const supabase = createClient(
    requiredEnv("NEXT_PUBLIC_SUPABASE_URL"),
    requiredEnv("SUPABASE_SERVICE_ROLE_KEY"),
    { auth: { autoRefreshToken: false, persistSession: false } }
  );

  const [wardsResult, zonesResult, linksResult, usersResult] = await Promise.all([
    supabase
      .from("wards")
      .select("id, ward_number, district, active, incharge_phone, secretary2_phone"),
    supabase.from("zones").select("id, name_ta, name_en, active, incharge_phone"),
    supabase.from("zone_wards").select("zone_id, ward_id"),
    supabase
      .from("users")
      .select("id, email, role, active, phone, ward_id, zone_id")
      .in("role", ["ward_admin", "zonal_admin", "super_admin"]),
  ]);

  if (wardsResult.error) throw new Error(`wards: ${wardsResult.error.message}`);
  if (zonesResult.error) throw new Error(`zones: ${zonesResult.error.message}`);
  if (linksResult.error) throw new Error(`zone_wards: ${linksResult.error.message}`);
  if (usersResult.error) throw new Error(`users: ${usersResult.error.message}`);

  const wards = wardsResult.data ?? [];
  const zones = zonesResult.data ?? [];
  const links = linksResult.data ?? [];
  const staff = usersResult.data ?? [];

  const activeWards = wards.filter((ward) => ward.active);
  const activeZones = zones.filter((zone) => zone.active);

  record("15 active wards", activeWards.length === 15, `found ${activeWards.length}`);
  record("9 zones", zones.length === 9 && activeZones.length === 9, `found ${zones.length} (${activeZones.length} active)`);

  const byRole = (role) => staff.filter((user) => user.role === role && user.active);
  const wardAdmins = byRole("ward_admin");
  const zonalAdmins = byRole("zonal_admin");
  const superAdmins = byRole("super_admin");

  record("25 active staff users", staff.length === 25 && wardAdmins.length + zonalAdmins.length + superAdmins.length === 25, `found ${staff.length}`);
  record("15 active ward_admin users", wardAdmins.length === 15, `found ${wardAdmins.length}`);
  record("9 active zonal_admin users", zonalAdmins.length === 9, `found ${zonalAdmins.length}`);
  record("1 active super_admin user", superAdmins.length === 1, `found ${superAdmins.length}`);

  const wardsWithoutAdmin = activeWards
    .filter((ward) => !wardAdmins.some((admin) => admin.ward_id === ward.id))
    .map((ward) => `ward ${ward.ward_number}`);
  record(
    "every active ward has a connected ward_admin",
    wardsWithoutAdmin.length === 0,
    wardsWithoutAdmin.length
      ? wardsWithoutAdmin.join(", ")
      : `${activeWards.length} connected`
  );

  const linksByZone = new Map();
  for (const link of links) {
    linksByZone.set(link.zone_id, (linksByZone.get(link.zone_id) ?? 0) + 1);
  }

  const zoneSizeProblems = zones
    .filter((zone) => {
      const count = linksByZone.get(zone.id) ?? 0;
      return count < 1 || count > 2;
    })
    .map((zone) => `${zone.name_ta}: ${linksByZone.get(zone.id) ?? 0}`);
  record(
    "each zone has 1-2 wards",
    zoneSizeProblems.length === 0,
    zoneSizeProblems.length ? zoneSizeProblems.join(", ") : `${links.length} links`
  );

  const wardZoneCounts = new Map();
  for (const link of links) {
    wardZoneCounts.set(link.ward_id, (wardZoneCounts.get(link.ward_id) ?? 0) + 1);
  }
  const doubleZoned = [...wardZoneCounts.entries()].filter(([, count]) => count > 1);
  record(
    "no ward is in two zones",
    doubleZoned.length === 0,
    doubleZoned.length ? `${doubleZoned.length} ward(s) duplicated` : ""
  );

  const invalidPhones = [];
  for (const ward of wards) {
    if (!isValidPhone(ward.incharge_phone)) {
      invalidPhones.push(`ward ${ward.ward_number} incharge`);
    }
    if (!isValidPhone(ward.secretary2_phone)) {
      invalidPhones.push(`ward ${ward.ward_number} secretary2`);
    }
  }
  for (const zone of zones) {
    if (!isValidPhone(zone.incharge_phone)) {
      invalidPhones.push(`zone ${zone.name_ta}`);
    }
  }
  for (const user of staff) {
    if (!isValidPhone(user.phone)) invalidPhones.push(`user ${user.email}`);
  }
  record(
    "phone formats are valid",
    invalidPhones.length === 0,
    invalidPhones.length ? invalidPhones.join(", ") : ""
  );

  const wrongDistrict = activeWards.filter((ward) => ward.district !== "Erode West");
  record(
    "all active wards are in Erode West",
    wrongDistrict.length === 0,
    wrongDistrict.length ? `${wrongDistrict.length} ward(s) differ` : ""
  );

  const failed = checks.filter((check) => !check.ok);
  console.log(
    `\n${failed.length === 0 ? "PASS" : "FAIL"} seed verification (${checks.length - failed.length}/${checks.length} checks)`
  );

  if (failed.length > 0) process.exitCode = 1;
}

main().catch((error) => {
  console.error(`\nFAIL seed verification - ${error instanceof Error ? error.message : error}`);
  process.exitCode = 1;
});
