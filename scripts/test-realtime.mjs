import { test } from "node:test";
import assert from "node:assert/strict";
import {
  STAFF_REALTIME_TABLES,
  WARD_REALTIME_TABLES,
  subscribeToComplaintChanges,
  subscribeToStaffChanges,
  subscribeToTicketUpdates,
  subscribeToWardChanges,
} from "../lib/realtime.ts";

function fakeClient(options = {}) {
  const filters = [];
  const handlers = [];
  const channelNames = [];
  const setAuthCalls = [];
  let subscribedChannel = null;
  let removedChannel = null;
  let statusCallback = null;

  const channel = {
    on(type, filter, handler) {
      filters.push({ type, filter });
      handlers.push(handler);
      return channel;
    },
    subscribe(cb) {
      statusCallback = cb ?? null;
      subscribedChannel = channel;
      return channel;
    },
  };

  return {
    channel(name) {
      channelNames.push(name);
      return channel;
    },
    removeChannel(value) {
      removedChannel = value;
    },
    ...(options.withAuth
      ? {
          auth: {
            async getSession() {
              return { data: { session: { access_token: "jwt-token-123" } } };
            },
            onAuthStateChange() {
              return { data: { subscription: { unsubscribe() {} } } };
            },
          },
          realtime: {
            async setAuth(token) {
              setAuthCalls.push(token);
            },
          },
        }
      : {}),
    filters,
    handlers,
    channelNames,
    setAuthCalls,
    triggerStatus(status) {
      statusCallback?.(status);
    },
    get subscribedChannel() {
      return subscribedChannel;
    },
    get removedChannel() {
      return removedChannel;
    },
  };
}

test("subscribes to complaint and audit trail changes in the public schema", () => {
  const client = fakeClient();

  subscribeToComplaintChanges(client, () => {});

  assert.deepEqual(client.filters, [
    {
      type: "postgres_changes",
      filter: { event: "*", schema: "public", table: "complaints" },
    },
    {
      type: "postgres_changes",
      filter: { event: "*", schema: "public", table: "complaint_updates" },
    },
  ]);
  assert.equal(client.subscribedChannel !== null, true);
});

test("notifies the caller when either subscribed table changes", () => {
  const client = fakeClient();
  let calls = 0;

  subscribeToComplaintChanges(client, () => {
    calls += 1;
  });

  client.handlers[0]({ eventType: "UPDATE", new: { id: "c1" } });
  client.handlers[1]({ eventType: "INSERT", new: { id: "u1" } });

  assert.equal(calls, 2);
});

test("cleanup removes the subscribed channel", () => {
  const client = fakeClient();

  const unsubscribe = subscribeToComplaintChanges(client, () => {});
  unsubscribe();

  assert.equal(client.removedChannel, client.subscribedChannel);
  assert.notEqual(client.removedChannel, null);
});

test("does not open a channel when realtime is disabled", () => {
  const client = fakeClient();

  subscribeToComplaintChanges(client, () => {}, false);

  assert.deepEqual(client.filters, []);
  assert.equal(client.subscribedChannel, null);
});

test("staff subscription syncs auth JWT and watches all staff portal tables", async () => {
  const client = fakeClient({ withAuth: true });
  let calls = 0;

  const unsubscribe = subscribeToStaffChanges(client, () => {
    calls += 1;
  });

  await new Promise((resolve) => setTimeout(resolve, 10));

  assert.deepEqual(client.setAuthCalls, ["jwt-token-123"]);
  assert.deepEqual(
    client.filters.map((entry) => entry.filter.table),
    [...STAFF_REALTIME_TABLES]
  );

  client.handlers[0]({ eventType: "INSERT" });
  assert.equal(calls, 1);

  unsubscribe();
  assert.equal(client.removedChannel, client.subscribedChannel);
});

test("ward subscription watches wards and zones for public updates", () => {
  const client = fakeClient();
  const unsubscribe = subscribeToWardChanges(client, () => {});

  assert.deepEqual(
    client.filters.map((entry) => entry.filter.table),
    [...WARD_REALTIME_TABLES]
  );

  unsubscribe();
});

test("public ticket subscription listens on sanitized per-ticket broadcast topic", () => {
  const client = fakeClient();
  let calls = 0;

  const unsubscribe = subscribeToTicketUpdates(client, "w-2026-123456", () => {
    calls += 1;
  });

  assert.deepEqual(client.channelNames, ["tvk-track:W-2026-123456"]);
  assert.deepEqual(client.filters, [
    { type: "broadcast", filter: { event: "complaint_update" } },
  ]);

  client.handlers[0]({ payload: { ticket_no: "W-2026-123456" } });
  assert.equal(calls, 1);

  unsubscribe();
  assert.equal(client.removedChannel, client.subscribedChannel);
});

test("staff subscription catches up missed changes on reconnect", async () => {
  const client = fakeClient({ withAuth: true });
  let calls = 0;

  const unsubscribe = subscribeToStaffChanges(client, () => {
    calls += 1;
  });

  await new Promise((resolve) => setTimeout(resolve, 10));
  client.triggerStatus("SUBSCRIBED");
  assert.equal(calls, 0);

  client.triggerStatus("SUBSCRIBED");
  assert.equal(calls, 1);

  unsubscribe();
});
