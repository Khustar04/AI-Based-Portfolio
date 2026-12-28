import { portfolioSnapshot } from "./portfolioSnapshot";
import { createClient } from "@supabase/supabase-js";

// Trust only deployment configuration. Never accept a database target from browser storage.
const url = import.meta.env.VITE_SUPABASE_URL?.trim();
const key = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim();
let instance;
export function getSupabaseCredentials() {
  return { isConfigured: Boolean(url?.startsWith("https://") && key) };
}

export function getSupabase() {
  if (!getSupabaseCredentials().isConfigured) return null;
  if (!instance) {
    // Preserve existing sessions from the previous tab-scoped storage setup.
    if (!localStorage.getItem("portfolio-session")) {
      const previousSession = sessionStorage.getItem("portfolio-session");
      if (previousSession) localStorage.setItem("portfolio-session", previousSession);
    }
    sessionStorage.removeItem("portfolio-session");
    instance = createClient(url, key, { auth: {
      flowType: "pkce", storageKey: "portfolio-session", persistSession: true, autoRefreshToken: true,
      storage: {
        getItem: (name) => localStorage.getItem(name),
        setItem: (name, value) => localStorage.setItem(name, value),
        removeItem: (name) => localStorage.removeItem(name),
      },
    } });
  }
  return instance;
}

export async function portfolioRequest(query, body, privileged, signal = AbortSignal.timeout(35000)) {
  const client = getSupabase();
  if (!client) throw new Error("Portfolio service unavailable");
  const headers = { apikey: key, "Content-Type": typeof body === "string" ? "application/json" : body.type };
  if (!privileged && key.startsWith("eyJ")) headers.Authorization = "Bearer " + key;
  if (privileged) {
    const { data: { session } } = await client.auth.getSession();
    if (!session) throw new Error("Please sign in again.");
    headers.Authorization = "Bearer " + session.access_token;
  }
  const response = await fetch(url + "/functions/v1/portfolio-api?" + query, {
    method: "POST", headers, body, signal,
  });
  if (!response.ok) {
    const error = new Error("Portfolio request failed (" + response.status + ")");
    error.status = response.status;
    throw error;
  }
  return response;
}

export async function uploadImageToSupabase(file, folder) {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 3145728) {
    throw new Error("Use a JPG, PNG or WebP file up to 3 MB.");
  }
  const response = await portfolioRequest("folder=" + encodeURIComponent(folder), file, true);
  return (await response.json()).url;
}

export async function extractResume(file, signal) {
  const response = await portfolioRequest("extract=resume", file, true,
    AbortSignal.any([signal, AbortSignal.timeout(95000)]));
  return (await response.json()).resume;
}

export async function uploadResumeToSupabase(file) {
  if (file.type !== "application/pdf" || file.size > 5242880) throw new Error("Use a PDF up to 5 MB.");
  const response = await portfolioRequest("folder=resume", file, true);
  return (await response.json()).url;
}

function publishedRow(data) {
  if (!data?.updated_at) throw new Error("No published portfolio was found.");
  return { payload: portfolioSnapshot(data.payload), updatedAt: data.updated_at };
}

export async function fetchCloudPortfolio(customClient = null) {
  const supabase = customClient || getSupabase();
  if (!supabase) throw new Error("Supabase is not configured.");
  const { data, error } = await supabase.from("portfolio_data")
    .select("payload,updated_at").eq("id", "main_portfolio")
    .abortSignal(AbortSignal.timeout(15000)).maybeSingle();
  if (error) throw new Error("Could not load the published portfolio.");
  return publishedRow(data);
}

// Only update the revision that the administrator actually reviewed.
export async function saveCloudPortfolio(payload, revision, customClient = null) {
  const supabase = customClient || getSupabase();
  if (!supabase || !revision) throw new Error("Refresh the portfolio before saving.");
  const timestamp = new Date(Math.max(Date.now(), Date.parse(revision) + 1)).toISOString();
  const { data, error } = await supabase.from("portfolio_data")
    .update({ payload, updated_at: timestamp })
    .eq("id", "main_portfolio").eq("updated_at", revision)
    .select("payload,updated_at").abortSignal(AbortSignal.timeout(20000)).maybeSingle();
  if (error) throw new Error("Could not save the portfolio. Check your connection and retry.");
  if (!data) throw new Error("Portfolio changed or access expired. Refresh before retrying.");
  return publishedRow(data);
}
