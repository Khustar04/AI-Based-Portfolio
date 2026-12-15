begin;
-- Only create a new bucket as public. Never change the visibility of existing files.
insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values ('portfolio-assets','portfolio-assets',true,5242880,
  array['image/jpeg','image/png','image/webp','application/pdf'])
on conflict (id) do update set file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- All writes for this bucket must pass through the authenticated upload function.
create policy portfolio_block_insert on storage.objects as restrictive for insert to anon, authenticated
  with check (bucket_id <> 'portfolio-assets');
create policy portfolio_block_update on storage.objects as restrictive for update to anon, authenticated
  using (bucket_id <> 'portfolio-assets') with check (bucket_id <> 'portfolio-assets');
create policy portfolio_block_delete on storage.objects as restrictive for delete to anon, authenticated
  using (bucket_id <> 'portfolio-assets');

create table portfolio_private.request_limits (
  client_hash text primary key, window_start timestamptz not null, hits integer not null
);
alter table portfolio_private.request_limits enable row level security;
revoke all on portfolio_private.request_limits from public, anon, authenticated;
create function public.portfolio_consume_request(client_hash text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  if client_hash !~ '^[0-9a-f]{64}$' then return false; end if;
  delete from portfolio_private.request_limits where window_start < now() - interval '1 day';
  insert into portfolio_private.request_limits as r values (client_hash, now(), 1)
  on conflict on constraint request_limits_pkey do update set
    hits = case when r.window_start <= now() - interval '1 minute' then 1 else r.hits+1 end,
    window_start = case when r.window_start <= now() - interval '1 minute' then now() else r.window_start end
  returning hits into n;
  return n <= 12;
end $$;
create function public.portfolio_log_upload(actor_id uuid, object_path text) returns void
language sql security definer set search_path = '' as $$
  insert into portfolio_private.audit(actor, operation, resource) values (actor_id, 'UPLOAD', object_path);
$$;
revoke all on function public.portfolio_consume_request(text), public.portfolio_log_upload(uuid,text)
  from public, anon, authenticated;
grant execute on function public.portfolio_consume_request(text), public.portfolio_log_upload(uuid,text)
  to service_role;
commit;
