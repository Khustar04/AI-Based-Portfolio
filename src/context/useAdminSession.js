import { useCallback, useEffect, useState } from "react";
import { getSupabase } from "../utils/supabaseClient";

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
    localStorage.removeItem("portfolio-session");
    sessionStorage.removeItem("portfolio-session");
    window.location.replace("/admin?logout=local");
  }, [client]);

  const isAdminAuthenticated = Boolean(client && access === "admin" && !recovery);
  useEffect(() => {
    if (!isAdminAuthenticated) return;
    let timer;
    const reset = () => {
      clearTimeout(timer);
      timer = setTimeout(() => void signOut("local"), 15 * 60000);
    };
    reset();
    const events = ["keydown", "pointerdown", "wheel"];
    events.forEach((event) => window.addEventListener(event, reset));
    return () => {
      clearTimeout(timer);
      events.forEach((event) => window.removeEventListener(event, reset));
    };
  }, [signOut, isAdminAuthenticated]);

  return {
    isAdminAuthenticated, logoutAdmin: () => signOut("global"),
    adminAccess: !client ? "unavailable" : recovery && access === "admin" ? "recover" : access,
  };
}
