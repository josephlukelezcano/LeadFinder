# Example: wave plan for "add a Saved leads screen"

Wave 1 (parallel): ux-designer-apple-hig (flow and states), software-architect (data path: browser to Supabase with RLS)
Wave 2 (parallel, needs wave 1): ui-designer-apple-liquid-glass (screen design), pwa-mobile-engineer (offline cache of saved leads)
Wave 3: pwa-mobile-engineer builds the screen
Wave 4 (parallel reviews): security-engineer (RLS, no secrets), qa-engineer (phone layouts, offline, axe)
Report: who did what, which ran in parallel, hand-offs, decisions for the user.
