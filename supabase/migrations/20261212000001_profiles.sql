-- Profiles with a role. Every new account is a plain 'user'.
-- Only the owner promotes one account to 'super_admin', by hand (supabase/manual/promote-super-admin.sql).

create table public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  email       text,
  role        text not null default 'user' check (role in ('user', 'super_admin')),
  created_at  timestamptz not null default now()
);

alter table public.profiles enable row level security;

-- People can read only their own row. There are no insert, update or delete
-- policies, so nobody can create a profile or change a role through the API.
create policy "profiles: read own" on public.profiles
  for select to authenticated using ((select auth.uid()) = id);

-- At most one super admin, enforced by the database.
create unique index profiles_one_super_admin on public.profiles (role) where role = 'super_admin';

-- Create a profile for every new auth user (email/password or Google).
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, email) values (new.id, new.email);
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Used by admin-only policies and by the Worker's role check.
create function public.is_super_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and role = 'super_admin'
  );
$$;

revoke execute on function public.handle_new_user() from public, anon, authenticated;
