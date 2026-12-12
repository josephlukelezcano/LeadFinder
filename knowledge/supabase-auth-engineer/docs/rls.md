# Row level security

Source: https://supabase.com/docs/guides/database/postgres/row-level-security
Retrieved: 2026-12-12

- Enable RLS on every table in an exposed schema; policies target `anon` and `authenticated`.
- Use `(select auth.uid())` in policies and index the column it's compared to.
- A table with RLS on and no policy for an action blocks that action (we rely on this: no update policy on `profiles`).
- `security definer` functions bypass RLS: keep them tiny and set `search_path = ''`.
- The secret (service-role) key bypasses RLS; we don't use it.
