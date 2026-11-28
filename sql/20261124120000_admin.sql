-- OPTIQ admin dashboard: database setup.
-- Run once in Supabase: SQL Editor > New query > paste > Run. Safe to run again.
-- It adds: who is an admin, a quizzes table the app reads from, an activity log,
-- and admin-only functions for the dashboard's numbers. It does not touch your existing data.

-- =====================================================================
-- 1. Admins (the owner and the course reps)
-- =====================================================================
create table if not exists public.admins (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  email      text not null,
  role       text not null default 'rep' check (role in ('owner', 'rep')),
  added_by   uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.admins enable row level security;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.admins a where a.user_id = (select auth.uid()));
$$;

create or replace function public.is_owner()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.admins a where a.user_id = (select auth.uid()) and a.role = 'owner');
$$;

revoke all on function public.is_admin() from public, anon;
revoke all on function public.is_owner() from public, anon;
grant execute on function public.is_admin() to authenticated;
grant execute on function public.is_owner() to authenticated;

-- Admins can see the admin list. Nobody can change it directly: use admin_add / admin_remove below.
drop policy if exists "admins: admins read" on public.admins;
create policy "admins: admins read" on public.admins for select to authenticated
  using ((select public.is_admin()));

-- The first owner. This account must already exist (sign in to the app once with it).
insert into public.admins (user_id, email, role)
select id, lower(email), 'owner' from auth.users where lower(email) = 'danielighocode@gmail.com'
on conflict (user_id) do update set role = 'owner';

-- =====================================================================
-- 2. Quizzes (the app reads these; the dashboard writes them)
-- =====================================================================
create table if not exists public.quizzes (
  id          text primary key check (id ~ '^[a-z0-9][a-z0-9-]{1,80}$'),
  course_code text not null,
  title       text not null check (length(trim(title)) > 0),
  questions   jsonb not null default '[]'::jsonb check (jsonb_typeof(questions) = 'array'),
  published   boolean not null default true,
  created_by  uuid references auth.users (id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
alter table public.quizzes enable row level security;

drop trigger if exists quizzes_set_updated_at on public.quizzes;
create trigger quizzes_set_updated_at
  before update on public.quizzes
  for each row execute function public.set_updated_at();

drop policy if exists "quizzes: read"            on public.quizzes;
drop policy if exists "quizzes: admins insert"   on public.quizzes;
drop policy if exists "quizzes: admins update"   on public.quizzes;
drop policy if exists "quizzes: admins delete"   on public.quizzes;
-- Students see published quizzes. Admins see everything, including drafts.
create policy "quizzes: read" on public.quizzes for select to authenticated
  using (published or (select public.is_admin()));
create policy "quizzes: admins insert" on public.quizzes for insert to authenticated
  with check ((select public.is_admin()));
create policy "quizzes: admins update" on public.quizzes for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "quizzes: admins delete" on public.quizzes for delete to authenticated
  using ((select public.is_admin()));

-- The quizzes that shipped inside the app, so nothing disappears when the app switches to this table.
insert into public.quizzes (id, course_code, title, questions, published) values
  ('mth101-algebra-basics', 'MTH 101', 'Sample: Algebra basics', $q$[{"text":"Simplify 2³ × 2²","options":["10","32","64","25"],"answer":1,"explanation":"Add the powers: 2⁵ = 32."},{"text":"Solve for x: 3x + 5 = 20","options":["3","5","7","15"],"answer":1,"explanation":"Subtract 5 to get 3x = 15, then divide by 3."},{"text":"The solutions of x² − 5x + 6 = 0 are","options":["1 and 6","2 and 3","−2 and −3","5 and 1"],"answer":1,"explanation":"It factorises as (x − 2)(x − 3)."}]$q$::jsonb, true),
  ('chm101-atoms-basics', 'CHM 101', 'Sample: Atoms and pH', $q$[{"text":"What is the atomic number of carbon?","options":["4","6","8","12"],"answer":1},{"text":"Which particle carries a negative charge?","options":["Proton","Neutron","Electron","Nucleus"],"answer":2},{"text":"The pH of a neutral solution at 25 °C is","options":["0","7","10","14"],"answer":1}]$q$::jsonb, true),
  ('bio101-cell-basics', 'BIO 101', 'Sample: The cell', $q$[{"text":"The powerhouse of the cell is the","options":["Nucleus","Mitochondrion","Ribosome","Vacuole"],"answer":1},{"text":"Which organelle carries out photosynthesis?","options":["Mitochondrion","Ribosome","Chloroplast","Lysosome"],"answer":2},{"text":"The basic unit of life is the","options":["Tissue","Organ","Cell","Organism"],"answer":2}]$q$::jsonb, true)
on conflict (id) do nothing;

-- Accounts created before the first setup file ran (for example your own) have no profile row yet.
-- Give each one a profile so they show up with a name in the dashboard.
insert into public.profiles (id, full_name, avatar_url)
select u.id,
       coalesce(u.raw_user_meta_data ->> 'full_name', u.raw_user_meta_data ->> 'name', ''),
       u.raw_user_meta_data ->> 'avatar_url'
from auth.users u
where not exists (select 1 from public.profiles p where p.id = u.id);

-- =====================================================================
-- 3. Admins can read every student's profile and scores
-- =====================================================================
drop policy if exists "profiles: admins read all" on public.profiles;
create policy "profiles: admins read all" on public.profiles for select to authenticated
  using ((select public.is_admin()));

drop policy if exists "results: admins read all" on public.results;
create policy "results: admins read all" on public.results for select to authenticated
  using ((select public.is_admin()));

-- =====================================================================
-- 4. Activity log: one row each time a student finishes a quiz (powers the activity charts)
-- =====================================================================
create table if not exists public.result_events (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references auth.users (id) on delete cascade,
  quiz_id    text not null,
  score      integer not null,
  total      integer not null,
  created_at timestamptz not null default now()
);
create index if not exists result_events_created_idx on public.result_events (created_at);
create index if not exists result_events_user_idx    on public.result_events (user_id, created_at);
alter table public.result_events enable row level security;

drop policy if exists "result_events: admins read" on public.result_events;
create policy "result_events: admins read" on public.result_events for select to authenticated
  using ((select public.is_admin()));

create or replace function public.log_result_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.result_events (user_id, quiz_id, score, total) values (new.user_id, new.quiz_id, new.last, new.total);
  elsif new.attempts > old.attempts then
    insert into public.result_events (user_id, quiz_id, score, total) values (new.user_id, new.quiz_id, new.last, new.total);
  end if;
  return new;
end;
$$;

drop trigger if exists results_log_event on public.results;
create trigger results_log_event
  after insert or update on public.results
  for each row execute function public.log_result_event();

-- Fill the log once from scores that already exist.
insert into public.result_events (user_id, quiz_id, score, total, created_at)
select r.user_id, r.quiz_id, r.last, r.total, r.updated_at
from public.results r
where not exists (select 1 from public.result_events);

-- =====================================================================
-- 5. Dashboard functions (only admins get data back)
-- =====================================================================

-- Headline numbers and chart series for the Overview page.
create or replace function public.admin_overview(days integer default 30)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  d      integer := greatest(1, least(coalesce(days, 30), 365));
  today  date    := (now() at time zone 'Africa/Lagos')::date;
  start_day date;
  result    jsonb;
begin
  if not public.is_admin() then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  start_day := today - (d - 1);

  select jsonb_build_object(
    'generated_at',     now(),
    'days',             d,
    'total_users',      (select count(*) from auth.users),
    'new_users_7d',     (select count(*) from auth.users where created_at >= now() - interval '7 days'),
    'new_users_period', (select count(*) from auth.users where (created_at at time zone 'Africa/Lagos')::date >= start_day),
    'active_users_today', (select count(distinct user_id) from public.result_events where (created_at at time zone 'Africa/Lagos')::date = today),
    'active_users_7d',  (select count(distinct user_id) from public.result_events where created_at >= now() - interval '7 days'),
    'attempts_total',   (select count(*) from public.result_events),
    'attempts_period',  (select count(*) from public.result_events where (created_at at time zone 'Africa/Lagos')::date >= start_day),
    'avg_score_pct',    (select round(avg(100.0 * score / nullif(total, 0)), 1) from public.result_events where (created_at at time zone 'Africa/Lagos')::date >= start_day),
    'published_quizzes', (select count(*) from public.quizzes where published),
    'finished_setup',   (select count(*) from public.profiles where level is not null),
    'signups_by_day', (
      select coalesce(jsonb_agg(jsonb_build_object('day', g.day::date, 'n', coalesce(c.n, 0)) order by g.day), '[]'::jsonb)
      from generate_series(start_day::timestamp, today::timestamp, interval '1 day') as g(day)
      left join (
        select (created_at at time zone 'Africa/Lagos')::date as day, count(*) as n
        from auth.users
        where (created_at at time zone 'Africa/Lagos')::date >= start_day
        group by 1
      ) c on c.day = g.day::date
    ),
    'activity_by_day', (
      select coalesce(jsonb_agg(jsonb_build_object('day', g.day::date, 'attempts', coalesce(e.attempts, 0), 'students', coalesce(e.students, 0)) order by g.day), '[]'::jsonb)
      from generate_series(start_day::timestamp, today::timestamp, interval '1 day') as g(day)
      left join (
        select (created_at at time zone 'Africa/Lagos')::date as day, count(*) as attempts, count(distinct user_id) as students
        from public.result_events
        where (created_at at time zone 'Africa/Lagos')::date >= start_day
        group by 1
      ) e on e.day = g.day::date
    ),
    'by_level', (
      select coalesce(jsonb_agg(jsonb_build_object('label', lv.label, 'n', lv.n) order by lv.ord), '[]'::jsonb)
      from (
        select coalesce(level::text || ' level', 'Not set yet') as label, coalesce(level, 9999) as ord, count(*) as n
        from public.profiles group by level
      ) lv
    ),
    'by_set', (
      select coalesce(jsonb_agg(jsonb_build_object('label', st.label, 'n', st.n) order by st.ord), '[]'::jsonb)
      from (
        select coalesce('OPT ' || opt_set::text, 'Not set yet') as label, coalesce(opt_set, 9999) as ord, count(*) as n
        from public.profiles group by opt_set
      ) st
    ),
    'by_provider', (
      select coalesce(jsonb_agg(jsonb_build_object('label', pv.label, 'n', pv.n) order by pv.n desc), '[]'::jsonb)
      from (
        select case coalesce(raw_app_meta_data ->> 'provider', 'email') when 'google' then 'Google' when 'email' then 'Email and password' else initcap(raw_app_meta_data ->> 'provider') end as label,
               count(*) as n
        from auth.users group by 1
      ) pv
    ),
    'top_quizzes', (
      select coalesce(jsonb_agg(row_to_json(t)::jsonb order by t.attempts desc), '[]'::jsonb)
      from (
        select e.quiz_id,
               coalesce(q.title, e.quiz_id) as title,
               count(*) as attempts,
               count(distinct e.user_id) as students,
               round(avg(100.0 * e.score / nullif(e.total, 0)), 1) as avg_pct
        from public.result_events e
        left join public.quizzes q on q.id = e.quiz_id
        where (e.created_at at time zone 'Africa/Lagos')::date >= start_day
        group by e.quiz_id, q.title
        order by count(*) desc
        limit 8
      ) t
    ),
    'newest_users', (
      select coalesce(jsonb_agg(row_to_json(n)::jsonb order by n.created_at desc), '[]'::jsonb)
      from (
        select u.id, coalesce(nullif(p.full_name, ''), split_part(u.email, '@', 1)) as name, u.email::text as email, p.level, u.created_at
        from auth.users u left join public.profiles p on p.id = u.id
        order by u.created_at desc
        limit 6
      ) n
    )
  ) into result;

  return result;
end;
$$;

-- Every student, with their activity.
create or replace function public.admin_users()
returns table (
  id uuid, email text, full_name text, phone text, level integer, opt_set integer,
  provider text, created_at timestamptz, last_sign_in_at timestamptz,
  quizzes_taken bigint, attempts bigint, avg_pct numeric, last_activity timestamptz, is_admin boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select u.id,
         u.email::text,
         coalesce(p.full_name, ''),
         p.phone,
         p.level,
         p.opt_set,
         coalesce(u.raw_app_meta_data ->> 'provider', 'email'),
         u.created_at,
         u.last_sign_in_at,
         coalesce(r.quizzes_taken, 0),
         coalesce(r.attempts, 0),
         r.avg_pct,
         r.last_activity,
         (a.user_id is not null)
  from auth.users u
  left join public.profiles p on p.id = u.id
  left join public.admins a on a.user_id = u.id
  left join (
    select user_id,
           count(*) as quizzes_taken,
           sum(attempts)::bigint as attempts,
           round(avg(100.0 * best / nullif(total, 0)), 1) as avg_pct,
           max(updated_at) as last_activity
    from public.results group by user_id
  ) r on r.user_id = u.id
  where public.is_admin()
  order by u.created_at desc;
$$;

-- One row per quiz that has been taken.
create or replace function public.admin_quiz_stats()
returns table (quiz_id text, students bigint, attempts bigint, avg_pct numeric, perfect bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select r.quiz_id,
         count(*),
         sum(r.attempts)::bigint,
         round(avg(100.0 * r.best / nullif(r.total, 0)), 1),
         count(*) filter (where r.best = r.total)
  from public.results r
  where public.is_admin()
  group by r.quiz_id;
$$;

-- Best scores on one quiz.
create or replace function public.admin_quiz_leaders(p_quiz text)
returns table (user_id uuid, full_name text, email text, level integer, best integer, total integer, attempts integer, updated_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select r.user_id,
         coalesce(nullif(p.full_name, ''), split_part(u.email, '@', 1)),
         u.email::text,
         p.level,
         r.best,
         r.total,
         r.attempts,
         r.updated_at
  from public.results r
  join auth.users u on u.id = r.user_id
  left join public.profiles p on p.id = r.user_id
  where public.is_admin() and r.quiz_id = p_quiz
  order by (r.best::numeric / nullif(r.total, 0)) desc, r.attempts asc, r.updated_at asc
  limit 50;
$$;

-- Owner only: make someone an admin (they must have signed in to the app once).
create or replace function public.admin_add(p_email text, p_role text default 'rep')
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid;
begin
  if not public.is_owner() then
    raise exception 'Only the owner can add admins.' using errcode = '42501';
  end if;
  if p_role not in ('owner', 'rep') then
    raise exception 'Role must be owner or rep.';
  end if;
  select id into uid from auth.users where lower(email) = lower(trim(p_email)) limit 1;
  if uid is null then
    raise exception 'No account with that email yet. Ask them to sign in to the OPTIQ app once, then try again.';
  end if;
  insert into public.admins (user_id, email, role, added_by)
  values (uid, lower(trim(p_email)), p_role, (select auth.uid()))
  on conflict (user_id) do update set role = excluded.role;
end;
$$;

-- Owner only: remove an admin. You cannot remove yourself.
create or replace function public.admin_remove(p_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_owner() then
    raise exception 'Only the owner can remove admins.' using errcode = '42501';
  end if;
  if p_user = (select auth.uid()) then
    raise exception 'You cannot remove yourself.';
  end if;
  delete from public.admins where user_id = p_user;
end;
$$;

do $$
declare
  f text;
begin
  foreach f in array array[
    'public.admin_overview(integer)',
    'public.admin_users()',
    'public.admin_quiz_stats()',
    'public.admin_quiz_leaders(text)',
    'public.admin_add(text, text)',
    'public.admin_remove(uuid)'
  ] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;

-- =====================================================================
-- Table access for the API (newer Supabase projects do not grant this automatically)
-- =====================================================================
grant usage on schema public to authenticated;
grant select on public.admins to authenticated;
grant select, insert, update, delete on public.quizzes to authenticated;
revoke all on public.admins from anon;
revoke all on public.result_events from anon, authenticated;
-- the app reads published quizzes before sign-in checks finish, but only signed-in students need them
revoke all on public.quizzes from anon;

-- The app itself: each student reads and saves their own profile and scores.
grant usage on schema public to authenticated;
grant select, insert, update on public.profiles to authenticated;
grant select, insert, update on public.results to authenticated;
revoke all on public.profiles from anon;
revoke all on public.results from anon;
