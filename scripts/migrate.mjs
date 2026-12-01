import { existsSync, readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import pg from "pg";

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
    throw new Error(`Missing ${name}. Add it to .env.local and re-run.`);
  }
  return value;
}

async function main() {
  loadEnvLocal();
  const connectionString = requiredEnv("DATABASE_URL");

  const migrationsDir = resolve(process.cwd(), "db", "migrations");
  const files = readdirSync(migrationsDir)
    .filter((f) => f.endsWith(".sql"))
    .sort();

  const client = new pg.Client({
    connectionString,
    ssl: { rejectUnauthorized: false },
  });
  await client.connect();

  try {
    await client.query(`
      create table if not exists public._applied_migrations (
        name text primary key,
        applied_at timestamptz not null default now()
      )
    `);
    await client.query(
      "alter table public._applied_migrations enable row level security"
    );

    const applied = await client.query(
      "select name from public._applied_migrations"
    );
    const appliedSet = new Set(applied.rows.map((r) => r.name));

    for (const file of files) {
      if (appliedSet.has(file)) {
        console.log(`SKIP ${file} (already applied)`);
        continue;
      }

      const sql = readFileSync(resolve(migrationsDir, file), "utf8");
      console.log(`RUN  ${file}`);
      await client.query("begin");
      try {
        await client.query(sql);
        await client.query(
          "insert into public._applied_migrations (name) values ($1)",
          [file]
        );
        await client.query("commit");
        console.log(`OK   ${file}`);
      } catch (err) {
        await client.query("rollback");
        throw new Error(
          `Migration ${file} failed: ${err instanceof Error ? err.message : err}`
        );
      }
    }

    console.log("Migrations complete.");
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
