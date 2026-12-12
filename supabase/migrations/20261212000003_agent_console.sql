-- Agent Console tables: only the super admin can use them (through the Worker, with their own JWT).

create table public.agent_sessions (
  id          uuid primary key default gen_random_uuid(),
  agent_name  text not null,
  title       text,
  created_by  uuid not null default auth.uid() references auth.users(id),
  created_at  timestamptz not null default now()
);

create table public.agent_messages (
  id          bigint generated always as identity primary key,
  session_id  uuid not null references public.agent_sessions(id) on delete cascade,
  role        text not null check (role in ('user', 'assistant')),
  content     jsonb not null,
  created_at  timestamptz not null default now()
);

create table public.change_proposals (
  id           bigint generated always as identity primary key,
  session_id   uuid references public.agent_sessions(id),
  agent_name   text not null,
  title        text not null,
  summary      text,
  files        jsonb not null,
  base_commit  text not null,
  status       text not null default 'pending'
               check (status in ('pending', 'approved', 'rejected', 'committed', 'failed', 'stale')),
  commit_sha   text,
  error        text,
  decided_by   uuid references auth.users(id),
  decided_at   timestamptz,
  created_at   timestamptz not null default now()
);

create table public.audit_log (
  id          bigint generated always as identity primary key,
  actor       text not null,
  action      text not null,   -- 'chat', 'propose', 'approve', 'reject', 'commit', 'denied'
  detail      jsonb,
  created_at  timestamptz not null default now()
);
create index audit_log_action_created_idx on public.audit_log (action, created_at);

alter table public.agent_sessions   enable row level security;
alter table public.agent_messages   enable row level security;
alter table public.change_proposals enable row level security;
alter table public.audit_log        enable row level security;

create policy "sa: sessions"  on public.agent_sessions   for all to authenticated
  using (public.is_super_admin()) with check (public.is_super_admin());
create policy "sa: messages"  on public.agent_messages   for all to authenticated
  using (public.is_super_admin()) with check (public.is_super_admin());
create policy "sa: proposals" on public.change_proposals for all to authenticated
  using (public.is_super_admin()) with check (public.is_super_admin());
-- Audit log is append-only: insert and read, never update or delete.
create policy "sa: audit insert" on public.audit_log for insert to authenticated
  with check (public.is_super_admin());
create policy "sa: audit read"   on public.audit_log for select to authenticated
  using (public.is_super_admin());

-- Daily cap: at most 50 agent chat turns per day (UTC) in total.
-- The Worker calls this before every turn and refuses with 429 when it returns false.
create function public.agent_turns_left_today() returns integer
language sql stable security definer set search_path = '' as $$
  select case when public.is_super_admin()
    then greatest(0, 50 - (select count(*)::int from public.audit_log
                           where action = 'chat' and created_at >= date_trunc('day', now() at time zone 'utc') at time zone 'utc'))
    else 0 end;
$$;
