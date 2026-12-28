import { useCallback, useEffect, useState } from "react";
import { getSupabase } from "../utils/supabaseClient";
import { ADMIN_ACTIVITY_KEY, remainingAdminSessionMs, resolveAdminActivityTimestamp } from "../utils/adminSession";

export function useAdminSession() {
  const [access, setAccess] = useState("checking");
  const [recovery, setRecovery] = useState(false);
  const client = getSupabase();

  useEffect(() => {
    for (const key of ["portfolio_ai_chat_history_v1", "portfolio_admin_pin_v1", "portfolio_admin_auth_v1", "portfolio_supabase_url", "portfolio_supabase_key"]) {
      localStorage.removeItem(key);
    }
    if (!client) return;
    let active = true;
    let version = 0;
    let timer;
    const check = async () => {
      const request = ++version;
      const { data, error } = await client.rpc("portfolio_access");
      if (!active || request !== version) return;
      setAccess(error ? "unavailable" : ["admin", "mfa"].includes(data) ? data : "denied");
    };
    const { data: { subscription } } = client.auth.onAuthStateChange((event, session) => {
      ++version;
      clearTimeout(timer);
      if (!session) {
        setAccess("login");
        setRecovery(false);
        localStorage.removeItem(ADMIN_ACTIVITY_KEY);
        return;
      }
      if (event === "PASSWORD_RECOVERY") setRecovery(true);
      if (event === "SIGNED_IN" || event === "INITIAL_SESSION") {
        setAccess((previous) => previous === "admin" ? previous : "checking");
      }
      // Leave the auth callback before calling the database client.
      timer = setTimeout(check, 0);
    });
    const refresh = () => {
      if (localStorage.getItem("portfolio-session")) void check();
    };
    const interval = setInterval(refresh, 60000);
    window.addEventListener("focus", refresh);
    return () => {
      active = false;
      clearInterval(interval);
      clearTimeout(timer);
      window.removeEventListener("focus", refresh);
      subscription.unsubscribe();
    };
  }, [client]);

  const signOut = useCallback(async (scope) => {
    setAccess("login");
    setRecovery(false);
    try {
      const { error } = await client.auth.signOut({ scope });
      if (!error) return;
    } catch {
      // Even when the provider is offline, lock the local tab immediately.
    }
    localStorage.removeItem(ADMIN_ACTIVITY_KEY);
    localStorage.removeItem("portfolio-session");
    sessionStorage.removeItem("portfolio-session");
    window.location.replace("/admin?logout=local");
  }, [client]);

  const isAdminAuthenticated = Boolean(client && access === "admin" && !recovery);
  useEffect(() => {
    if (!isAdminAuthenticated) return;
    let timer;
    let lastPersisted = 0;
    const schedule = (activeAt = null) => {
      const stored = localStorage.getItem(ADMIN_ACTIVITY_KEY);
      const lastActivity = resolveAdminActivityTimestamp(activeAt, stored);
      if (!Number.isFinite(Number(stored)) || Number(stored) <= 0) {
        localStorage.setItem(ADMIN_ACTIVITY_KEY, String(lastActivity));
      }
      clearTimeout(timer);
      const remaining = remainingAdminSessionMs(lastActivity);
      if (remaining <= 0) void signOut("local");
      else timer = setTimeout(() => void signOut("local"), remaining);
    };
    const markActivity = () => {
      const now = Date.now();
      if (now - lastPersisted >= 1000) {
        localStorage.setItem(ADMIN_ACTIVITY_KEY, String(now));
        lastPersisted = now;
      }
      schedule(now);
    };
    const syncActivity = (event) => {
      if (event.key === ADMIN_ACTIVITY_KEY) schedule();
    };
    schedule();
    const events = ["keydown", "pointerdown", "wheel"];
    events.forEach((event) => window.addEventListener(event, markActivity, { passive: true }));
    window.addEventListener("storage", syncActivity);
    window.addEventListener("pageshow", schedule);
    window.addEventListener("focus", schedule);
    document.addEventListener("visibilitychange", schedule);
    return () => {
      clearTimeout(timer);
      events.forEach((event) => window.removeEventListener(event, markActivity));
      window.removeEventListener("storage", syncActivity);
      window.removeEventListener("pageshow", schedule);
      window.removeEventListener("focus", schedule);
      document.removeEventListener("visibilitychange", schedule);
    };
  }, [signOut, isAdminAuthenticated]);

  return {
    isAdminAuthenticated, logoutAdmin: () => signOut("global"),
    adminAccess: !client ? "unavailable" : recovery && ["admin", "mfa"].includes(access) ? "recover" : access,
  };
}
