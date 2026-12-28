export const ADMIN_IDLE_LIMIT = 15 * 60_000;
export const ADMIN_ACTIVITY_KEY = "portfolio_admin_last_activity_v1";

export function resolveAdminActivityTimestamp(candidate, persisted, now = Date.now()) {
  if (typeof candidate === "number" && Number.isFinite(candidate) && candidate > 0) {
    return Math.min(candidate, now);
  }
  const stored = Number(persisted);
  return Number.isFinite(stored) && stored > 0 ? Math.min(stored, now) : now;
}

export function remainingAdminSessionMs(lastActivity, now = Date.now()) {
  return Math.max(0, ADMIN_IDLE_LIMIT - (now - lastActivity));
}
