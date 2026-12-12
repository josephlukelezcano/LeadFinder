# Supabase row level security

Source: https://supabase.com/docs/guides/database/postgres/row-level-security
Retrieved: 2026-12-12

- Enable RLS on every table in an exposed schema; without it the table is readable with the public key.
- Policies target `anon` and `authenticated`. Use `(select auth.uid())` and index the policy column.
- Views bypass RLS unless `security_invoker = true`. The secret/service-role key bypasses RLS (we don't use it).
