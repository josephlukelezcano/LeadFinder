-- RLS test for supabase/migrations/*. Runs on plain Postgres with a small stand-in for Supabase's auth schema.
-- Run: bash rls-test.sh   (creates and drops a throwaway database)
\set ON_ERROR_STOP on

-- ---- stand-in for Supabase (auth schema, roles, auth.uid()) ----
create role anon nologin; create role authenticated nologin;
create schema auth;
create table auth.users (id uuid primary key, email text);
create function auth.uid() returns uuid language sql stable as
  $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant usage on schema auth, public to anon, authenticated;

\ir ../../../supabase/migrations/20261212000001_profiles.sql
\ir ../../../supabase/migrations/20261212000002_saved_leads.sql
\ir ../../../supabase/migrations/20261212000003_agent_console.sql
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage on all sequences in schema public to authenticated;

-- ---- data: two users (trigger creates profiles), promote A by hand ----
insert into auth.users values ('00000000-0000-0000-0000-00000000000a', 'a@x.test'), ('00000000-0000-0000-0000-00000000000b', 'b@x.test');
do $$ begin assert (select count(*) from profiles where role = 'user') = 2, 'trigger should create two user profiles'; end $$;
update profiles set role = 'super_admin' where email = 'a@x.test';
do $$ begin
  begin update profiles set role = 'super_admin' where email = 'b@x.test'; raise exception 'second super_admin allowed';
  exception when unique_violation then null; end;
end $$;

-- ---- as user B (plain user) ----
set role authenticated; set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000b';
do $$ begin assert (select count(*) from profiles) = 1, 'B sees only own profile'; end $$;
update profiles set role = 'super_admin';  -- no update policy: affects 0 rows
do $$ begin assert (select role from profiles) = 'user', 'B cannot promote self'; end $$;
insert into saved_leads (osm_id, name) values ('node/1', 'B lead');
do $$ begin assert not public.is_super_admin(), 'B is not admin'; end $$;
do $$ begin assert public.agent_turns_left_today() = 0, 'B gets no agent turns'; end $$;
do $$ begin
  begin insert into agent_sessions (agent_name) values ('orchestrator'); raise exception 'B wrote agent_sessions';
  exception when insufficient_privilege then null; end;   -- RLS violation
end $$;

-- ---- as user A (super admin) ----
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
do $$ begin assert (select count(*) from saved_leads) = 0, 'A cannot see B leads'; end $$;
update saved_leads set name = 'hacked';   -- 0 rows: not A's
delete from saved_leads;                  -- 0 rows
do $$ begin assert public.is_super_admin(), 'A is admin'; end $$;
insert into agent_sessions (agent_name) values ('orchestrator');
insert into audit_log (actor, action) values ('a', 'chat');
do $$ begin assert public.agent_turns_left_today() = 49, 'daily cap counts chat turns'; end $$;
update audit_log set action = 'x';  -- no update policy: 0 rows
do $$ begin assert (select count(*) from audit_log where action = 'chat') = 1, 'audit log append-only'; end $$;

-- ---- back as B: B's lead untouched, agent tables invisible ----
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000b';
do $$ begin assert (select name from saved_leads) = 'B lead', 'B lead untouched'; end $$;
do $$ begin assert (select count(*) from agent_sessions) = 0 and (select count(*) from audit_log) = 0, 'B sees no agent data'; end $$;

-- ---- anon sees nothing ----
reset role; set role anon;
do $$ begin
  begin perform 1 from saved_leads; raise exception 'anon read saved_leads';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
\echo 'rls-test: all checks passed'
