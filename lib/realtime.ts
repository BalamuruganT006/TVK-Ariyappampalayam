import type { SupabaseClient } from "@supabase/supabase-js";

type RealtimeClient = Pick<SupabaseClient, "channel" | "removeChannel">;

export function subscribeToComplaintChanges(
  client: RealtimeClient,
  onChange: () => void,
  enabled = true
): () => void {
  if (!enabled) return () => {};

  const channel = client
    .channel("tvk-complaints")
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "complaints" },
      onChange
    )
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "complaint_updates" },
      onChange
    )
    .subscribe();

  return () => {
    void client.removeChannel(channel);
  };
}
