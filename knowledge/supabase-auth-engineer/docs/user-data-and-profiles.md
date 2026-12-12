# Managing user data (profiles)

Source: https://supabase.com/docs/guides/auth/managing-user-data
Retrieved: 2026-12-12

- The `auth` schema isn't exposed through the API. Keep user data in your own `public` table and enable RLS on it.
- Reference `auth.users` only for integrity (foreign key with `on delete cascade`).
- User metadata set at sign-up is editable by the user, so never store roles there. Our role lives in `public.profiles` with no update policy.
- Deleting a user doesn't instantly invalidate JWTs already issued; they stay valid until they expire.
