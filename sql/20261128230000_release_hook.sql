-- OPTIQ: lets the automatic build announce a new app version.
-- The build calls announce_release() with a secret token. Only the matching token can change the row,
-- and only version, download link and notes can be set. Safe to run more than once.

create table if not exists public.release_hook (
  id int primary key default 1 check (id = 1),
  token_hash text not null
);
alter table public.release_hook enable row level security;
revoke all on public.release_hook from anon, authenticated;

insert into public.release_hook (id, token_hash)
values (1, encode(sha256(convert_to('9f61d78d91445890fa8b2af0ffff4371f71208c3e737e3d3', 'utf8')), 'hex'))
on conflict (id) do update set token_hash = excluded.token_hash;

create or replace function public.announce_release(p_token text, p_version text, p_url text, p_notes text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (select 1 from public.release_hook where id = 1 and token_hash = encode(sha256(convert_to(coalesce(p_token, ''), 'utf8')), 'hex')) then
    raise exception 'not allowed';
  end if;
  if p_version !~ '^[0-9]+(\.[0-9]+){0,3}$' then raise exception 'bad version'; end if;
  if p_url !~* '^https://' then raise exception 'bad link'; end if;
  update public.app_release
     set version = p_version, download_url = p_url, notes = left(coalesce(p_notes, ''), 2000)
   where id = 1;
end;
$$;

revoke all on function public.announce_release(text, text, text, text) from public;
grant execute on function public.announce_release(text, text, text, text) to anon, authenticated;
