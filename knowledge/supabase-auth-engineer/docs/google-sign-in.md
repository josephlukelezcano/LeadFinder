# Sign in with Google

Source: https://supabase.com/docs/guides/auth/social-login/auth-google
Retrieved: 2026-12-12

- Needs a Google Cloud project, a consent screen (branding: app name, support email) and an OAuth client ID of type Web application.
- In the Google client: Authorized JavaScript origins = our site (and local dev); Authorized redirect URI = the callback URL shown in Supabase's Google provider panel.
- Paste the client ID and client secret into Supabase (Authentication > Sign In / Providers > Google). The secret never goes in code, prompts or GitHub.
- Web app code: `supabase.auth.signInWithOAuth({ provider: "google", options: { redirectTo } })`.
- `redirectTo` must match an entry in Supabase's redirect URL allow-list (Authentication > URL Configuration).
- While the Google app is in Testing, only listed test users can sign in.
