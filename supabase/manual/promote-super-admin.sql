-- Run by hand in the Supabase SQL Editor, once, after you have signed up in the app.
-- Replace the email with yours.

-- Step 1: find your account (you should see role = 'user').
select id, email, role from public.profiles where email = 'you@example.com';

-- Step 2: promote it. Only one super_admin is allowed.
update public.profiles set role = 'super_admin' where email = 'you@example.com';
