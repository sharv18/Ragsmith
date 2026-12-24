import assert from "node:assert/strict";
import { test } from "node:test";
import { api } from "../src/lib/api.ts";

const reply = (fetch) => {
  globalThis.fetch = fetch;
  return api("/x");
};

test("a null reply is a success", async () => {
  assert.equal(await reply(async () => new Response("null", { status: 200 })), null);
});

test("a server error shows its message", async () => {
  const body = JSON.stringify({ error: { message: "Project not found", request_id: "r1" } });
  await assert.rejects(reply(async () => new Response(body, { status: 404 })), /Project not found \(request r1\)/);
});

test("no connection or an unreadable reply shows Cannot reach", async () => {
  await assert.rejects(reply(async () => Promise.reject(new TypeError("offline"))), /Cannot reach/);
  await assert.rejects(reply(async () => new Response("<html>", { status: 200 })), /Cannot reach/);
});
