import { timingSafeEqual } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const ARCHIVE_STATUSES = ["CLOSED", "REJECTED"];

function json(body: unknown, status = 200) {
  return Response.json(body, { status });
}

function isAuthorized(request: Request, secret: string) {
  const header = request.headers.get("authorization") ?? "";
  const expected = `Bearer ${secret}`;
  const left = Buffer.from(header);
  const right = Buffer.from(expected);
  return left.length === right.length && timingSafeEqual(left, right);
}

async function handler(request: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) {
    return json({ ok: false, error: "CRON_SECRET is not configured" }, 503);
  }

  if (!isAuthorized(request, secret)) {
    return json({ ok: false, error: "Unauthorized" }, 401);
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !key) {
    return json(
      { ok: false, error: "Supabase service role is not configured" },
      503
    );
  }

  try {
    const supabase = createClient(url, key, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const ranAt = new Date().toISOString();
    const cutoffDate = new Date(ranAt);
    cutoffDate.setFullYear(cutoffDate.getFullYear() - 1);
    const cutoff = cutoffDate.toISOString();

    const { data: candidates, error: candidateError } = await supabase
      .from("complaints")
      .select("closed_at, resolved_at, created_at")
      .in("status", ARCHIVE_STATUSES)
      .is("archived_at", null);

    const errors: string[] = [];
    if (candidateError) errors.push(candidateError.message);

    const eligibleBefore = (candidates ?? []).filter((row) => {
      const stamp = row.closed_at ?? row.resolved_at ?? row.created_at;
      return typeof stamp === "string" && stamp < cutoff;
    }).length;

    const actions: Record<string, { ok: boolean; error?: string }> = {};
    let failed = errors.length > 0;

    for (const name of ["auto_close_resolved", "archive_old_complaints"]) {
      const { error } = await supabase.rpc(name);
      if (error) {
        actions[name] = { ok: false, error: error.message };
        failed = true;
      } else {
        actions[name] = { ok: true };
      }
    }

    const { count: archivedTotal, error: archivedError } = await supabase
      .from("complaints")
      .select("id", { count: "exact", head: true })
      .not("archived_at", "is", null);

    if (archivedError) {
      errors.push(archivedError.message);
      failed = true;
    }

    return json(
      {
        ok: !failed,
        ranAt,
        actions,
        counts: {
          eligibleBefore,
          archivedTotal: archivedTotal ?? 0,
        },
        errors,
      },
      failed ? 500 : 200
    );
  } catch (error) {
    return json(
      {
        ok: false,
        error: error instanceof Error ? error.message : "Unexpected error",
      },
      500
    );
  }
}

export async function GET(request: Request) {
  return handler(request);
}

export async function POST(request: Request) {
  return handler(request);
}
