---
name: supabase-auth-rls
description: How Lead Finder uses Supabase Auth (email, password, Google), the profiles role with one super_admin, JWT checks in the Worker, and row level security. Use for login, roles or database tables.
---

# Supabase Auth and RLS

Full research: `docs/04-architecture-cloudflare-supabase.md`.

## Rules
- Sign-in: email and password (sign up, log in, log out, forgot password), plus Continue with Google (`signInWithOAuth`, provider `google`). Anyone may register; new accounts are `role = 'user'`.
- Migrations: `supabase/migrations/`. Promotion script: `supabase/manual/promote-super-admin.sql`. RLS test: `knowledge/supabase-auth-engineer/examples/rls-test.sh`.
- `profiles.role` is `user` or `super_admin`. No update policy, so nobody can change a role through the API. A unique partial index allows one `super_admin`. The owner promotes their own account once in the SQL editor.
- Browser and Worker use only the Supabase URL and the publishable key. The secret key is not used anywhere.
- Worker verifies the JWT with the project JWKS (`/auth/v1/.well-known/jwks.json`): check `exp`, `iss`, `aud`. For admin routes it reads `profiles.role` with the caller's own JWT.
- RLS on every table. Saved leads: `(select auth.uid()) = user_id`. Agent tables: `public.is_super_admin()`.
- Daily cap: `public.agent_turns_left_today()` (50 chat turns per day, UTC). The Worker checks it before every agent turn.
