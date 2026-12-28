import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ShieldCheck } from "lucide-react";
import { getSupabase } from "../utils/supabaseClient";

const siteKey = import.meta.env.VITE_TURNSTILE_SITE_KEY;
const inputStyle = "block w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-transparent p-3 mt-1";
const titles = {
  checking: "Checking access…", login: "Administrator sign in", mfa: "Two-step verification",
  recover: "Choose a new password", denied: "Access denied", unavailable: "Unable to verify access",
};

export default function AdminAccess({ access, logout }) {
  const client = getSupabase();
  const [forgot, setForgot] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [factor, setFactor] = useState(null);
  const captcha = useRef(null);
  const widget = useRef(null);

  useEffect(() => {
    if (access !== "login" || !siteKey) return;
    let active = true;
    const render = () => {
      if (active && captcha.current) widget.current = window.turnstile.render(captcha.current, { sitekey: siteKey });
    };
    let script = document.getElementById("admin-turnstile");
    if (window.turnstile) render();
    else {
      if (!script) {
        script = document.createElement("script");
        script.id = "admin-turnstile";
        script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
        document.head.appendChild(script);
      }
      script.addEventListener("load", render);
    }
    return () => {
      active = false;
      script?.removeEventListener("load", render);
      if (widget.current != null) window.turnstile?.remove(widget.current);
      widget.current = null;
    };
  }, [access]);

  async function submit(event) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const email = fields.get("email")?.trim();
    const password = fields.get("password");
    setBusy(true);
    setMessage("");
    try {
      if (access === "login") {
        const captchaToken = fields.get("cf-turnstile-response") || undefined;
        if (siteKey && !captchaToken) return setMessage("Complete the security check first.");
        if (forgot) {
          const recoveryRedirect = import.meta.env.PROD
            ? "https://khustarhussain.vercel.app/admin"
            : new URL("/admin", window.location.origin).toString();
          const { error } = await client.auth.resetPasswordForEmail(email, {
            redirectTo: recoveryRedirect, captchaToken,
          });
          if (error) throw error;
          setMessage("If eligible, you’ll receive a recovery link. Open it in this browser.");
        } else {
          const { error } = await client.auth.signInWithPassword({ email, password, options: { captchaToken } });
          if (error) throw error;
        }
      } else if (access === "mfa" && !factor) {
        const { data, error } = await client.auth.mfa.listFactors();
        if (error) throw error;
        if (data.totp.length) setFactor(data.totp[0]);
        else {
          for (const old of data.all.filter((f) => f.factor_type === "totp" && f.status === "unverified")) {
            const result = await client.auth.mfa.unenroll({ factorId: old.id });
            if (result.error) throw result.error;
          }
          const result = await client.auth.mfa.enroll({ factorType: "totp", issuer: "Portfolio Admin" });
          if (result.error) throw result.error;
          setFactor(result.data);
        }
      } else if (access === "mfa") {
        const { error } = await client.auth.mfa.challengeAndVerify({ factorId: factor.id, code: fields.get("code") });
        if (error) throw error;
      } else if (access === "recover") {
        if (password !== fields.get("confirm")) return setMessage("Passwords do not match.");
        const { error } = await client.auth.updateUser({ password });
        if (error) throw error;
        await logout();
        window.location.replace("/admin");
      }
    } catch (error) {
      if (access === "login" && forgot) {
        if (error?.status === 429) setMessage("Too many recovery requests. Wait a few minutes, then try again.");
        else if (error instanceof TypeError) setMessage("Could not reach the authentication service. Check your connection and try again.");
        else setMessage("Could not start password recovery. Check the Supabase recovery URL configuration and try again.");
      } else {
        setMessage("Verification failed. Check your details or try again later.");
      }
    } finally {
      if (widget.current != null) window.turnstile?.reset(widget.current);
      setBusy(false);
    }
  }

  return (
    <main className="min-h-screen grid place-items-center px-5 py-28 text-slate-900 dark:text-white">
      <section className="w-full max-w-md rounded-3xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-7 shadow-xl">
        <ShieldCheck className="text-blue-600 mb-4" size={36} />
        <h1 className="text-2xl font-bold mb-5">{forgot && access === "login" ? "Reset password" : titles[access]}</h1>
        {access === "unavailable" && <p>Check the connection and administrator configuration, then reload.</p>}
        {access === "denied" && <p>This account does not have portfolio access.</p>}
        {access === "login" && location.search.includes("logout=local") && <p>Signed out locally. Remote revocation could not be confirmed.</p>}
        {["login", "mfa", "recover"].includes(access) && (
          <form onSubmit={submit} className="space-y-4">
            {access === "login" && <label className="block">Email<input type="email" name="email" autoComplete="username" required className={inputStyle} /></label>}
            {((access === "login" && !forgot) || access === "recover") && (
              <label className="block">Password<input name="password" type="password" required minLength={access === "recover" ? 12 : 1} autoComplete={access === "recover" ? "new-password" : "current-password"} className={inputStyle} /></label>
            )}
            {access === "recover" && <label className="block">Confirm password<input type="password" name="confirm" autoComplete="new-password" required className={inputStyle} /></label>}
            {access === "login" && <div ref={captcha} />}
            {access === "mfa" && !factor && <p>Continue to verify your authenticator or set it up for the first time.</p>}
            {access === "mfa" && factor && <>
              {factor.totp?.qr_code && <><p>Scan this private QR code with your authenticator app.</p><img className="mx-auto w-48 bg-white" src={factor.totp.qr_code} alt="Authenticator enrollment QR code" /></>}
              <label className="block">Six-digit code<input name="code" autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6}" required className={inputStyle} /></label>
            </>}
            <button disabled={busy} className="w-full rounded-xl bg-blue-600 text-white p-3 font-bold disabled:opacity-60">
              {busy ? "Please wait…" : access === "recover" ? "Save password" : access === "mfa" ? (factor ? "Verify" : "Continue") : forgot ? "Send recovery link" : "Sign in"}
            </button>
          </form>
        )}
        {message && <p className="mt-4 text-sm" role="status">{message}</p>}
        <div className="flex justify-between mt-6 text-blue-600 dark:text-blue-400 text-sm">
          <Link to="/">Back to portfolio</Link>
          {access === "login" ? <button onClick={() => { setForgot(!forgot); setMessage(""); }}>{forgot ? "Back to sign in" : "Forgot password?"}</button>
            : client && access !== "checking" && <button onClick={logout}>Sign out</button>}
        </div>
      </section>
    </main>
  );
}
