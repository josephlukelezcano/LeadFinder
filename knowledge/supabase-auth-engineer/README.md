# Knowledge: supabase-auth-engineer

`docs/` holds notes from official Supabase documentation (each with source and retrieval date). `examples/` holds small worked examples.

## What to read when

- Login screens: `docs/passwords.md`, `docs/google-sign-in.md`, `examples/auth-client.js` (sketch, not run: needs a real project).
- Roles and tables: `docs/user-data-and-profiles.md`, `docs/rls.md`, the migrations in `supabase/migrations/`, and `examples/rls-test.sql` (run with `bash examples/rls-test.sh` on a local Postgres; all checks pass).
- Worker token check: `docs/jwt-verification.md`, `examples/verify-jwt.mjs` (run, all checks pass).
