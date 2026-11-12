import { timingSafeEqual } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const OPEN_STATUSES = ["NEW", "ASSIGNED", "IN_PROGRESS"];
const RPC_ACTIONS = [
  "run_escalation_check",
  "auto_close_resolved",
  "refresh_complaint_priority",
];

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
    const actions: Record<string, { ok: boolean; error?: string }> = {};
    let failed = false;

    for (const name of RPC_ACTIONS) {
      const { error } = await supabase.rpc(name);
      if (error) {
        actions[name] = { ok: false, error: error.message };
        failed = true;
      } else {
        actions[name] = { ok: true };
      }
    }

    const [openResult, overdueResult, level1, level2, level3] =
      await Promise.all([
        supabase
          .from("complaints")
          .select("id", { count: "exact", head: true })
          .in("status", OPEN_STATUSES)
          .is("archived_at", null),
        supabase
          .from("complaints")
          .select("id", { count: "exact", head: true })
          .in("status", OPEN_STATUSES)
          .is("archived_at", null)
          .lt("due_at", ranAt),
        supabase
          .from("escalations")
          .select("id", { count: "exact", head: true })
          .eq("level", 1),
        supabase
          .from("escalations")
          .select("id", { count: "exact", head: true })
          .eq("level", 2),
        supabase
          .from("escalations")
          .select("id", { count: "exact", head: true })
          .eq("level", 3),
      ]);

    const errors = [openResult, overdueResult, level1, level2, level3].flatMap(
      (result) => (result.error ? [result.error.message] : [])
    );
    if (errors.length > 0) failed = true;

    return json(
      {
        ok: !failed,
        ranAt,
        actions,
        counts: {
          open: openResult.count ?? 0,
          overdue: overdueResult.count ?? 0,
          escalations: {
            level1: level1.count ?? 0,
            level2: level2.count ?? 0,
            level3: level3.count ?? 0,
          },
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
