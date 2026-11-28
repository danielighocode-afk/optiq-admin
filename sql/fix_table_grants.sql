-- OPTIQ admin: let signed-in users reach the new tables through the API.
-- Safe to run more than once. Row-level security still decides who can see or change what.
grant usage on schema public to authenticated;
grant select on public.admins to authenticated;
grant select, insert, update, delete on public.quizzes to authenticated;
revoke all on public.admins from anon;
revoke all on public.result_events from anon, authenticated;
-- the app reads published quizzes before sign-in checks finish, but only signed-in students need them
revoke all on public.quizzes from anon;
