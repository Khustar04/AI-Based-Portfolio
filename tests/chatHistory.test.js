import test from "node:test";
import assert from "node:assert/strict";
import { CHAT_LIFETIME, parseHistory } from "../src/utils/chatHistory.js";

const now = 1700000000000;
const messages = [{ role: "user", content: "Hello" }];
const expiresAt = now + CHAT_LIFETIME;
const raw = JSON.stringify({ messages, expiresAt });

test("reading public chat leaves its original deadline intact", () => {
  assert.equal(CHAT_LIFETIME, 3600000);
  assert.deepEqual(parseHistory(raw, now), { messages, expiresAt });
  assert.equal(parseHistory(raw, expiresAt - 1).expiresAt, expiresAt);
  assert.equal(parseHistory(raw, expiresAt), null);
  assert.equal(parseHistory(raw, expiresAt + 86400000), null);
});

test("do not revive undated, invalid, or excessively long-lived visitor history", () => {
  for (const value of [null, "bad", JSON.stringify(messages), JSON.stringify({ messages, expiresAt: expiresAt + 1 }),
    JSON.stringify({ expiresAt, messages: [{ role: "assistant", content: "" }] })]) {
    assert.equal(parseHistory(value, now), null);
  }
});
