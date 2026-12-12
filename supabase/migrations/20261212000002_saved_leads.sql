-- Saved leads: each user sees and changes only their own rows.

create table public.saved_leads (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  osm_id       text not null,
  name         text not null,
  category     text,
  phone        text,
  address      text,
  website      text,
  lat          double precision,
  lon          double precision,
  status       text not null default 'new' check (status in ('new', 'contacted', 'interested', 'won', 'lost')),
  notes        text,
  last_check   jsonb,
  label        text check (label in ('none', 'needs_redesign', 'dated', 'good', 'unchecked')),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (user_id, osm_id)
);
create index saved_leads_user_id_idx on public.saved_leads (user_id);

alter table public.saved_leads enable row level security;

create policy "own leads: select" on public.saved_leads
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "own leads: insert" on public.saved_leads
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "own leads: update" on public.saved_leads
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "own leads: delete" on public.saved_leads
  for delete to authenticated using ((select auth.uid()) = user_id);
