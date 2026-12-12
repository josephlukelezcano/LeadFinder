# Email and password sign-in

Source: https://supabase.com/docs/guides/auth/passwords
Retrieved: 2026-12-12

- Email auth is enabled by default; email confirmation can be required (hosted projects: on by default).
- `signUp({ email, password })`, `signInWithPassword({ email, password })`, `signOut()`.
- Two flows: implicit and PKCE. PKCE is the safer choice for apps that exchange a code on return.
- Password reset: `resetPasswordForEmail(email, { redirectTo })`, then `updateUser({ password })` on the return page. The reset call doesn't reveal whether an account exists.
- The built-in email sender is for testing; configure custom SMTP for production.
