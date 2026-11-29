import { test } from "node:test";
import assert from "node:assert/strict";
import { subscribeToComplaintChanges } from "../lib/realtime.ts";

function fakeClient() {
  const filters = [];
  const handlers = [];
  let subscribedChannel = null;
  let removedChannel = null;

  const channel = {
    on(type, filter, handler) {
      filters.push({ type, filter });
      handlers.push(handler);
      return channel;
    },
    subscribe() {
      subscribedChannel = channel;
      return channel;
    },
  };

  return {
    channel() {
      return channel;
    },
    removeChannel(value) {
      removedChannel = value;
    },
    filters,
    handlers,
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
