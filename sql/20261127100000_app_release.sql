-- OPTIQ: app update prompts. One row says which app version is the newest and where students download it.
-- Safe to run more than once.

create table if not exists public.app_release (
  id            int primary key default 1 check (id = 1),
  version       text not null default '0.0.1' check (version ~ '^[0-9]+(\.[0-9]+){0,3}$'),
  min_version   text not null default '0.0.0' check (min_version ~ '^[0-9]+(\.[0-9]+){0,3}$'),
  download_url  text not null default '' check (download_url = '' or download_url ~* '^https://'),
  notes         text not null default '' check (char_length(notes) <= 2000),
  updated_at    timestamptz not null default now()
);

insert into public.app_release (id) values (1) on conflict (id) do nothing;

drop trigger if exists app_release_set_updated_at on public.app_release;
create trigger app_release_set_updated_at
  before update on public.app_release
  for each row execute function public.set_updated_at();

alter table public.app_release enable row level security;

-- Everyone may read it (it is public information), only the owner may change it.
drop policy if exists "app_release: read" on public.app_release;
create policy "app_release: read" on public.app_release for select to anon, authenticated using (true);
drop policy if exists "app_release: owner update" on public.app_release;
create policy "app_release: owner update" on public.app_release for update to authenticated
  using (public.is_owner()) with check (public.is_owner());

grant usage on schema public to anon, authenticated;
grant select on public.app_release to anon, authenticated;
grant update on public.app_release to authenticated;
revoke insert, delete on public.app_release from anon, authenticated;
