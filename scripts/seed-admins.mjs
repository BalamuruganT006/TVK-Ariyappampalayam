import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createClient } from "@supabase/supabase-js";
import { seedStaff, seedWards, seedZones } from "./seed-data.mjs";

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

function createServiceClient() {
  return createClient(
    requiredEnv("NEXT_PUBLIC_SUPABASE_URL"),
    requiredEnv("SUPABASE_SERVICE_ROLE_KEY"),
    { auth: { autoRefreshToken: false, persistSession: false } }
  );
}

async function listAllAuthUsers(supabase) {
  const users = [];
  const perPage = 1000;
  let page = 1;

  for (;;) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage });
    if (error) throw new Error(`listUsers failed: ${error.message}`);

    users.push(...data.users);
    if (data.users.length < perPage) break;
    page += 1;
  }

  return users;
}

async function loadWardIds(supabase) {
  const { data, error } = await supabase.from("wards").select("id, ward_number");
  if (error) throw new Error(`Could not read wards: ${error.message}`);

  const map = new Map();
  for (const row of data ?? []) map.set(row.ward_number, row.id);

  for (const ward of seedWards) {
    if (!map.has(ward.ward_number)) {
      throw new Error(
        `Ward ${ward.ward_number} is missing. Run db/migrations/0004_seed_ariyappampalayam.sql first.`
      );
    }
  }

  return map;
}

async function loadZoneIds(supabase) {
  const { data, error } = await supabase.from("zones").select("id, name_ta, name_en");
  if (error) throw new Error(`Could not read zones: ${error.message}`);

  const rows = data ?? [];
  const map = new Map();

  for (const zone of seedZones) {
    const row = rows.find(
      (item) => item.name_ta === zone.name_ta || item.name_en === zone.name_en
    );
    if (!row) {
      throw new Error(
        `Zone "${zone.name_ta}" is missing. Run db/migrations/0004_seed_ariyappampalayam.sql first.`
      );
    }
    map.set(zone.key, row.id);
  }

  return map;
}

function printCredentials(seed, dryRun, resetPasswords) {
  const rows = seed.map((staff) => ({
    role: staff.role,
    name: staff.name_ta,
    email: staff.email,
    password: staff.password,
    scope:
      staff.ward_number != null
        ? `ward ${staff.ward_number}`
        : staff.zone_key != null
          ? `zone ${staff.zone_key}`
          : "district",
  }));

  const widths = {
    role: Math.max(4, ...rows.map((row) => row.role.length)),
    name: Math.max(4, ...rows.map((row) => row.name.length)),
    email: Math.max(5, ...rows.map((row) => row.email.length)),
    password: Math.max(8, ...rows.map((row) => row.password.length)),
    scope: Math.max(5, ...rows.map((row) => row.scope.length)),
  };

  const line = (cells) =>
    [
      cells.role.padEnd(widths.role),
      cells.name.padEnd(widths.name),
      cells.email.padEnd(widths.email),
      cells.password.padEnd(widths.password),
      cells.scope.padEnd(widths.scope),
    ].join("  ");

  console.log(
    `\n${dryRun ? "Planned credentials (dry run)" : "Seed credentials"}`
  );
  console.log(line({ role: "ROLE", name: "NAME", email: "EMAIL", password: "PASSWORD", scope: "SCOPE" }));
  console.log("-".repeat(line({ role: "", name: "", email: "", password: "", scope: "" }).length));
  for (const row of rows) console.log(line(row));

  console.warn(
    "\nWARNING: These are bootstrap passwords. Rotate every staff password before production."
  );
  if (!resetPasswords) {
    console.warn(
      "Existing accounts keep their current passwords. Re-run with --reset-passwords to force the passwords above."
    );
  }
}

async function main() {
  loadEnvLocal();

  const args = process.argv.slice(2);
  const dryRun = args.includes("--dry-run");
  const resetPasswords = args.includes("--reset-passwords");
  const supabase = createServiceClient();

  const authUsers = await listAllAuthUsers(supabase);
  const authUserByEmail = new Map(
    authUsers
      .filter((user) => typeof user.email === "string" && user.email.length > 0)
      .map((user) => [user.email.toLowerCase(), user])
  );

  const wardIds = await loadWardIds(supabase);
  const zoneIds = await loadZoneIds(supabase);

  let created = 0;
  let existing = 0;
  let upserted = 0;
  let passwordsReset = 0;

  for (const staff of seedStaff) {
    const wardId =
      staff.ward_number == null ? null : wardIds.get(staff.ward_number) ?? null;
    const zoneId =
      staff.zone_key == null ? null : zoneIds.get(staff.zone_key) ?? null;

    if (staff.ward_number != null && !wardId) {
      throw new Error(`No database id found for ward ${staff.ward_number}.`);
    }
    if (staff.zone_key != null && !zoneId) {
      throw new Error(`No database id found for zone ${staff.zone_key}.`);
    }

    let authUser = authUserByEmail.get(staff.email.toLowerCase());

    if (!authUser) {
      created += 1;
      if (dryRun) continue;

      const { data, error } = await supabase.auth.admin.createUser({
        email: staff.email,
        password: staff.password,
        email_confirm: true,
      });

      if (error || !data.user) {
        throw new Error(
          `Could not create auth user ${staff.email}: ${error?.message ?? "no user returned"}`
        );
      }

      authUser = data.user;
      authUserByEmail.set(staff.email.toLowerCase(), authUser);
    } else {
      existing += 1;

      if (resetPasswords) {
        passwordsReset += 1;
        if (!dryRun) {
          const { error } = await supabase.auth.admin.updateUserById(authUser.id, {
            password: staff.password,
          });
          if (error) {
            throw new Error(
              `Could not reset password for ${staff.email}: ${error.message}`
            );
          }
        }
      }
    }

    if (dryRun) continue;

    const { error: upsertError } = await supabase.from("users").upsert(
      {
        id: authUser.id,
        email: staff.email,
        name: staff.name_ta,
        role: staff.role,
        ward_id: wardId,
        zone_id: zoneId,
        active: true,
        phone: null,
      },
      { onConflict: "id" }
    );

    if (upsertError) {
      throw new Error(
        `Could not upsert public.users for ${staff.email}: ${upsertError.message}`
      );
    }

    upserted += 1;
  }

  console.log(
    `${dryRun ? "[dry run] " : ""}Auth users: ${authUsers.length} existing before run, ${created} missing, ${existing} matched.`
  );
  console.log(
    `${dryRun ? "[dry run] " : ""}Public users upserted: ${upserted}. Passwords reset: ${passwordsReset}.`
  );

  printCredentials(seedStaff, dryRun, resetPasswords);
}

main().catch((error) => {
  console.error(`\nSeed failed: ${error instanceof Error ? error.message : error}`);
  process.exitCode = 1;
});
