# Verifying Supabase JWTs

Source: https://supabase.com/docs/guides/auth/jwts and https://supabase.com/docs/guides/auth/signing-keys
Retrieved: 2026-12-12

- With asymmetric signing keys, verify locally against `https://<project-ref>.supabase.co/auth/v1/.well-known/jwks.json`. With legacy HS256 secrets, ask the Auth server instead.
- Check `exp`, `iss` (`https://<ref>.supabase.co/auth/v1`) and `aud` (`authenticated`); `sub` is the user id.
- Don't cache the JWKS for long, so key rotation works.
