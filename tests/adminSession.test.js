import test from "node:test";
import assert from "node:assert/strict";
import { ADMIN_IDLE_LIMIT, remainingAdminSessionMs, resolveAdminActivityTimestamp } from "../src/utils/adminSession.js";

test("browser lifecycle events reuse the stored activity timestamp", () => {
  const now = 1_000_000;
  const stored = now - 5_000;
  assert.equal(resolveAdminActivityTimestamp({ type: "pageshow" }, String(stored), now), stored);
  assert.equal(remainingAdminSessionMs(stored, now), ADMIN_IDLE_LIMIT - 5_000);
});

test("new activity is accepted and expired sessions remain expired", () => {
  const now = 1_000_000;
  assert.equal(resolveAdminActivityTimestamp(now - 1_000, "invalid", now), now - 1_000);
  assert.equal(remainingAdminSessionMs(now - ADMIN_IDLE_LIMIT - 1, now), 0);
});

test("missing or future timestamps safely start from current time", () => {
  const now = 1_000_000;
  assert.equal(resolveAdminActivityTimestamp(null, null, now), now);
  assert.equal(resolveAdminActivityTimestamp(now + 20_000, String(now + 20_000), now), now);
});
