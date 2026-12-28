# Portfolio security and recovery

## Deployment order

1. Back up the current `main_portfolio` row, policies and assets. The JSON export contains public portfolio data only. Back up Storage objects separately before replacing or deleting files. Keep backups outside Git.
2. In a dedicated Supabase project, enable email/password and TOTP enrollment and verification. Keep email confirmation enabled. Disable anonymous sign-in and new signups after creating the verified owner. Set the production Site URL to `https://khustarhussain.vercel.app` and allow `https://khustarhussain.vercel.app/admin` as a redirect URL. Remove temporary localhost redirects after testing.
3. Apply the two SQL files in `supabase/migrations` in order on a fresh project. Existing dashboard installations must reconcile their migration history first. These migrations are not repeatable scripts. They assume Supabase Auth and Storage and a dedicated `portfolio_data` table. Only `main_portfolio` is published. Check the bucket is public and contains only public assets.
4. As the database owner, bind the verified Auth user UUID with the following SQL. Substitute the UUID from Supabase Auth. The singleton key prevents a second administrator. A new account with the same email does not inherit these rights.

```sql
insert into portfolio_private.administrator (user_id)
select id from auth.users
where id = '<verified-owner-uuid>'::uuid and email_confirmed_at is not null;
select count(*) from portfolio_private.administrator; -- expected 1
```

5. Enable the `supabase_realtime` publication for `public.portfolio_data` once. The app treats an event as a signal to re-read the row under RLS. It never trusts remote broadcast payloads.
6. Deploy `supabase/functions/portfolio-api/index.ts` with the project configuration. This deployment uses legacy JWT verification and a public anon JWT. Keep `SUPABASE_SERVICE_ROLE_KEY` inside Edge Functions only. Set `PORTFOLIO_ORIGINS` to a comma-separated list of exact origins without trailing slashes. Set a fresh `GEMINI_API_KEY` in Edge Function secrets. Optionally set `GEMINI_MODEL` for PDF extraction. Chat uses a fixed server-side list of models with free-tier availability. Provider quotas and billing depend on the Google project. Do not enable paid billing for a free-only setup. Revoke any key previously included in a browser build. Remove the old Vite variable from all hosting environments and rebuild. Configure provider spending and request limits.
7. Configure only public frontend variables from `.env.example`. For Turnstile, register the production and test hosts, supply the site key to Vite, and set the matching secret in Supabase Auth attack protection. Verify the widget loads before enforcing CAPTCHA. The Supabase setting provides server enforcement.
8. Verify the owner can sign in, enroll an authenticator and reach the dashboard. Test password recovery in the same browser profile. Verify sign-out, direct navigation, and a non-admin account before retiring the previous deployment. Use staging for mutation tests.

## Security boundaries

- The browser keeps the Supabase session in local storage so an authenticated session survives closing and reopening the browser. The admin UI persists the last-activity timestamp and signs out after 15 minutes of inactivity, including time spent with the browser closed. JavaScript on that origin can read the session. Keep third-party scripts to a minimum. The database independently checks the user ID, confirmation, session, eight-hour maximum age and `aal2`. For emergency revocation, remove the owner binding and revoke sessions in Supabase Auth.
- Public visitors can read all fields in the published row. Never store drafts, tokens or private data there. Uploads use a fixed bucket, generated names, folder scope, size, MIME and signature checks. These checks do not scan for malware. The upload audit entry records authorization before writing the object. Review failed attempts against Storage logs.
- The database audit log is in `portfolio_private.audit`. It records the actor, operation, resource and time without the payload. Review Supabase Auth logs for login events. Limit access to both. Set a retention policy appropriate to the project.
- The AI service limits requests per minute and rejects unapproved browser origins. Origin checks are not authentication. Gemini has no database credentials. Confirm proposed changes and verify the result before publishing.
- For a lost authenticator, verify ownership outside the app before resetting factors in Supabase. Never remove the database MFA requirement to recover access.
- If a deployment fails, leave RLS enabled. Restore the published JSON through the verified admin or a database-owner transaction. Roll back the UI independently. Never restore public write privileges.

## Checks

Run `npm run lint`, `npm test`, `npm audit`, `npm run build` and `deno check --no-lock --node-modules-dir=none supabase/functions/portfolio-api/index.ts`. Run `psql -X -v ON_ERROR_STOP=1 -f tests/security/isolated.sql` only against a new disposable PostgreSQL database in a test cluster. It creates mock roles, schemas and session claims. It is not a production migration.

Reference documentation includes [Supabase MFA](https://supabase.com/docs/guides/auth/auth-mfa), [RLS](https://supabase.com/docs/guides/database/postgres/row-level-security), [Storage access control](https://supabase.com/docs/guides/storage/security/access-control) and [CAPTCHA](https://supabase.com/docs/guides/auth/auth-captcha).
