export const CHAT_MINUTES = 60;
export const CHAT_LIFETIME = CHAT_MINUTES * 60_000;
export const CHAT_KEY = "portfolio_public_chat_v2";

export function parseHistory(raw, now = Date.now()) {
  try {
    const { expiresAt, messages } = JSON.parse(raw);
    // Legacy arrays have no reliable age. Never grant them a fresh lifetime.
    if (!Number.isSafeInteger(expiresAt) || expiresAt <= now || expiresAt > now + CHAT_LIFETIME) return null;
    if (!Array.isArray(messages) || !messages.length || messages.length > 40 ||
        !messages.every(m => ["assistant", "user"].includes(m?.role) && typeof m.content === "string" && m.content.trim())) return null;
    return { expiresAt, messages };
  } catch {
    return null;
  }
}

export function readHistory() {
  try {
    return parseHistory(localStorage.getItem(CHAT_KEY));
  } catch {
    return null;
  }
}

export function saveHistory(messages, expiresAt) {
  try {
    if (!expiresAt) localStorage.removeItem(CHAT_KEY);
    else localStorage.setItem(CHAT_KEY, JSON.stringify({ expiresAt, messages: messages.slice(-40) }));
  } catch {
    // The in-memory timer also works when storage is unavailable.
  }
}
