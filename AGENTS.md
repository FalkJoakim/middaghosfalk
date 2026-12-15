Middag hos Falk – fristående kopia av Lovable-projektet falk-veckomeny.
Detta repo är INTE kopplat till Lovable. Pusha aldrig härifrån till falk-veckomeny.
Hostas som Cloudflare Worker, databas och inloggning i eget Supabase-projekt,
AI via Anthropic API, e-post via Resend.

- Menu selection uses shared pure budget and dish-identity helpers; enforce both source caps in every retry and before saving so fallback cannot bypass household rules.
- Recent-use checks read planned menus for the preceding four weeks and other upcoming weeks, excluding the target; recipe creation order is not meal history.
- Favorite limits govern automatic reuse, not hearts added after planning; unselected favorites are excluded from generated proposals to prevent duplicate-title bypasses.
- Run menu regression tests with Vitest and the standalone vitest.config.ts so tests do not load the app's server build plugins.
