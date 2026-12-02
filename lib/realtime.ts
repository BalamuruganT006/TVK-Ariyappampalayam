import type { SupabaseClient } from "@supabase/supabase-js";

export type RealtimeChannelLike = {
  on: (
    type: string,
    filter: Record<string, string>,
    handler: (...args: unknown[]) => void
  ) => RealtimeChannelLike;
  subscribe: (
    callback?: (status: string, err?: Error) => void
  ) => RealtimeChannelLike;
};

export type RealtimeClientLike = Pick<
  SupabaseClient,
  "channel" | "removeChannel"
> & {
  auth?: {
    getSession?: () => Promise<{
      data: { session: { access_token?: string } | null };
    }>;
    onAuthStateChange?: (
      callback: (
        event: string,
        session: { access_token?: string } | null
      ) => void
    ) => { data: { subscription: { unsubscribe: () => void } } };
  };
  realtime?: {
    setAuth?: (token?: string | null) => Promise<void> | void;
  };
};

export const STAFF_REALTIME_TABLES = [
  "complaints",
  "complaint_updates",
  "complaint_photos",
  "wards",
  "zones",
  "users",
  "escalations",
  "notifications",
] as const;

export const WARD_REALTIME_TABLES = ["wards", "zones"] as const;

const RETRY_DELAYS_MS = [1000, 2000, 5000] as const;

let channelSeq = 0;

function nextChannelName(prefix: string): string {
  channelSeq += 1;
  return `${prefix}-${channelSeq}`;
}

async function syncRealtimeAuth(client: RealtimeClientLike): Promise<void> {
  if (!client.auth?.getSession || !client.realtime?.setAuth) return;
  try {
    const { data } = await client.auth.getSession();
    const token = data.session?.access_token;
    if (token) {
      await client.realtime.setAuth(token);
    }
  } catch {
    // Ignore transient auth read errors; subscription will retry if rejected.
  }
}

function subscribeWithTables(
  client: RealtimeClientLike,
  prefix: string,
  tables: readonly string[],
  onChange: () => void,
  enabled = true,
  fixedChannelName?: string
): () => void {
  if (!enabled) return () => {};

  let disposed = false;
  let hasConnected = false;
  let activeChannel: ReturnType<SupabaseClient["channel"]> | null = null;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;
  let retryIndex = 0;

  const clearRetry = () => {
    if (retryTimer !== null) {
      clearTimeout(retryTimer);
      retryTimer = null;
    }
  };

  const cleanupChannel = () => {
    if (activeChannel) {
      const ch = activeChannel;
      activeChannel = null;
      void client.removeChannel(ch);
    }
  };

  const openChannel = () => {
    if (disposed) return;
    cleanupChannel();

    const name = fixedChannelName ?? nextChannelName(prefix);
    let channel = client.channel(name) as unknown as RealtimeChannelLike;
    for (const table of tables) {
      channel = channel.on(
        "postgres_changes",
        { event: "*", schema: "public", table },
        onChange
      );
    }

    activeChannel = channel.subscribe((status) => {
      if (disposed) return;
      if (status === "SUBSCRIBED") {
        retryIndex = 0;
        if (hasConnected) {
          onChange();
        }
        hasConnected = true;
        return;
      }
      if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
        cleanupChannel();
        if (retryTimer === null) {
          const delay =
            RETRY_DELAYS_MS[Math.min(retryIndex, RETRY_DELAYS_MS.length - 1)];
          retryIndex += 1;
          retryTimer = setTimeout(() => {
            retryTimer = null;
            void start();
          }, delay);
        }
      }
    }) as unknown as ReturnType<SupabaseClient["channel"]>;
  };

  const start = async () => {
    if (disposed) return;
    if (client.auth?.getSession && client.realtime?.setAuth) {
      await syncRealtimeAuth(client);
      if (disposed) return;
    }
    openChannel();
  };

  const authSub = client.auth?.onAuthStateChange?.((event, session) => {
    if (disposed) return;
    if (client.realtime?.setAuth) {
      void client.realtime.setAuth(session?.access_token ?? null);
    }
    if (event === "SIGNED_IN" || event === "TOKEN_REFRESHED") {
      onChange();
    }
  });

  if (client.auth?.getSession && client.realtime?.setAuth) {
    void start();
  } else {
    openChannel();
  }

  return () => {
    disposed = true;
    clearRetry();
    authSub?.data.subscription.unsubscribe();
    cleanupChannel();
  };
}

export function subscribeToComplaintChanges(
  client: RealtimeClientLike,
  onChange: () => void,
  enabled = true
): () => void {
  return subscribeWithTables(
    client,
    "tvk-complaints",
    ["complaints", "complaint_updates"],
    onChange,
    enabled,
    "tvk-complaints"
  );
}

export function subscribeToStaffChanges(
  client: RealtimeClientLike,
  onChange: () => void,
  enabled = true
): () => void {
  return subscribeWithTables(
    client,
    "tvk-staff",
    STAFF_REALTIME_TABLES,
    onChange,
    enabled
  );
}

export function subscribeToWardChanges(
  client: RealtimeClientLike,
  onChange: () => void,
  enabled = true
): () => void {
  return subscribeWithTables(
    client,
    "tvk-wards",
    WARD_REALTIME_TABLES,
    onChange,
    enabled
  );
}

export function subscribeToTicketUpdates(
  client: RealtimeClientLike,
  ticketNo: string,
  onChange: () => void,
  enabled = true
): () => void {
  if (!enabled || !ticketNo.trim()) return () => {};

  const topic = `tvk-track:${ticketNo.trim().toUpperCase()}`;
  let disposed = false;
  let hasConnected = false;
  let activeChannel: ReturnType<SupabaseClient["channel"]> | null = null;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;
  let retryIndex = 0;

  const cleanupChannel = () => {
    if (activeChannel) {
      const ch = activeChannel;
      activeChannel = null;
      void client.removeChannel(ch);
    }
  };

  const openChannel = () => {
    if (disposed) return;
    cleanupChannel();

    activeChannel = client
      .channel(topic)
      .on("broadcast", { event: "complaint_update" }, () => onChange())
      .subscribe((status) => {
        if (disposed) return;
        if (status === "SUBSCRIBED") {
          retryIndex = 0;
          if (hasConnected) {
            onChange();
          }
          hasConnected = true;
          return;
        }
        if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          cleanupChannel();
          if (retryTimer === null) {
            const delay =
              RETRY_DELAYS_MS[Math.min(retryIndex, RETRY_DELAYS_MS.length - 1)];
            retryIndex += 1;
            retryTimer = setTimeout(() => {
              retryTimer = null;
              openChannel();
            }, delay);
          }
        }
      });
  };

  openChannel();

  return () => {
    disposed = true;
    if (retryTimer !== null) {
      clearTimeout(retryTimer);
      retryTimer = null;
    }
    cleanupChannel();
  };
}
