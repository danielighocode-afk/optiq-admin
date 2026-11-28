-- OPTIQ: let the app read and save each student's own profile and scores.
-- Fixes "permission denied for table profiles". Safe to run more than once.
-- Row-level security still limits every student to their own rows.
grant usage on schema public to authenticated;
grant select, insert, update on public.profiles to authenticated;
grant select, insert, update on public.results to authenticated;
revoke all on public.profiles from anon;
revoke all on public.results from anon;
