-- Run ONLY on a fresh, disposable PostgreSQL database. These are test doubles.
\set ON_ERROR_STOP on
do $$ begin
  if not exists (select from pg_roles where rolname='anon') then create role anon; end if;
  if not exists (select from pg_roles where rolname='authenticated') then create role authenticated; end if;
  if not exists (select from pg_roles where rolname='service_role') then create role service_role bypassrls; end if;
end $$;
create schema auth;
create schema storage;
create table auth.users(id uuid primary key, email_confirmed_at timestamptz, banned_until timestamptz);
create table auth.sessions(id uuid primary key, user_id uuid, created_at timestamptz, not_after timestamptz);
create function auth.jwt() returns jsonb language sql as $$ select current_setting('request.jwt.claims',true)::jsonb $$;
create function auth.uid() returns uuid language sql as $$ select (auth.jwt()->>'sub')::uuid $$;
create table storage.buckets(id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects(id text, bucket_id text);
alter table storage.objects enable row level security;
grant usage on schema storage to anon, authenticated;
grant all on storage.objects to anon, authenticated;
create policy legacy_storage on storage.objects for all using (true) with check(true);
create table public.portfolio_data(id text primary key, payload jsonb, updated_at timestamptz);
create policy legacy_public on public.portfolio_data for all using (true) with check(true);
insert into public.portfolio_data values ('private','{}',now()), ('main_portfolio','{}',now());
insert into auth.users values ('00000000-0000-0000-0000-000000000001',now(),null);
insert into auth.sessions values ('00000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000001',now(),null);
\ir ../../supabase/migrations/202612150001_portfolio_access.sql
\ir ../../supabase/migrations/202612150002_assets_and_limits.sql
insert into portfolio_private.administrator(user_id) select id from auth.users;
set role anon;
do $$ begin
  assert (select count(*) from public.portfolio_data) = 1;
  begin
    update public.portfolio_data set payload='{}';
    raise exception 'Anonymous write was permitted';
  exception when insufficient_privilege then null; end;
  begin
    insert into storage.objects values ('file','portfolio-assets');
    raise exception 'Anonymous upload was permitted';
  exception when insufficient_privilege then null; end;
end $$;
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000003","session_id":"00000000-0000-0000-0000-000000000002","aal":"aal2"}';
do $$ begin
  assert public.portfolio_access()='denied';
  update public.portfolio_data set payload='{}';
  assert not found;
end $$;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","session_id":"00000000-0000-0000-0000-000000000002","aal":"aal1"}';
do $$ begin
  assert public.portfolio_access()='mfa';
  update public.portfolio_data set payload='{}';
  assert not found;
end $$;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","session_id":"00000000-0000-0000-0000-000000000002","aal":"aal2"}';
do $$ begin
  assert public.portfolio_access()='admin';
  insert into public.portfolio_data(id,payload,updated_at) values ('main_portfolio','{"projects":[]}',now())
    on conflict (id) do update set id=excluded.id,payload=excluded.payload,updated_at=excluded.updated_at;
  assert found;
  begin
    insert into public.portfolio_data(id,payload) values ('other','{}');
    raise exception 'Out-of-scope insert permitted';
  exception when insufficient_privilege then null; end;
  begin
    insert into storage.objects values ('file','portfolio-assets');
    raise exception 'Direct upload permitted';
  exception when insufficient_privilege then null; end;
  insert into storage.objects values ('file','unrelated');
  begin
    delete from public.portfolio_data;
    raise exception 'Delete permitted';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
do $$ begin assert (select count(*) from portfolio_private.audit)=1; end $$;
delete from auth.sessions;
set role authenticated;
do $$ begin assert public.portfolio_access()='denied'; end $$;
set role service_role;
do $$ begin
  for i in 1..12 loop assert public.portfolio_consume_request(repeat('a',64)); end loop;
  assert not public.portfolio_consume_request(repeat('a',64));
end $$;
reset role;
\echo 'Portfolio isolation checks passed'
