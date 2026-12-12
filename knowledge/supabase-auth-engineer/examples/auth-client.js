// Browser auth calls with supabase-js (sketch; not run here: needs a real Supabase project).
// Only the project URL and the publishable key are used in the browser.
import { createClient } from "@supabase/supabase-js";

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);

export const signUp = (email, password) =>
  supabase.auth.signUp({ email, password, options: { emailRedirectTo: `${location.origin}/` } });

export const signIn = (email, password) => supabase.auth.signInWithPassword({ email, password });

export const signInWithGoogle = () =>
  supabase.auth.signInWithOAuth({ provider: "google", options: { redirectTo: `${location.origin}/agents` } });

export const signOut = () => supabase.auth.signOut();

// Forgot password: email a link, then on the return page set the new password.
export const sendReset = (email) =>
  supabase.auth.resetPasswordForEmail(email, { redirectTo: `${location.origin}/reset-password` });
export const setNewPassword = (password) => supabase.auth.updateUser({ password });

// Calls to our Worker carry the access token; the Worker verifies it and checks the role.
export async function api(path, init = {}) {
  const { data } = await supabase.auth.getSession();
  return fetch(path, { ...init, headers: { ...init.headers, Authorization: `Bearer ${data.session?.access_token ?? ""}` } });
}
