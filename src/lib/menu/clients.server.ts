/**
 * Databasklienter för serverkoden.
 *
 * - publicClient: läser publika data (menyer, recept) med den publika nyckeln.
 * - adminClient: full åtkomst för skrivningar – laddas dynamiskt så att den
 *   aldrig råkar hamna i webbläsarbundlen.
 */

import { createClient } from "@supabase/supabase-js";

/** Adressen som länkar i veckobrevet pekar på. Sätts med SITE_URL i miljön. */
export function siteUrl(): string {
  return (process.env["SITE_URL"] ?? "https://middag.falk.pm").replace(/\/+$/, "");
}

export function publicClient() {
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"]!;
  return createClient(process.env["SUPABASE_URL"]!, key, {
    auth: { persistSession: false },
    global: {
      // De nya sb_-nycklarna är inga JWT – skicka dem som apikey, inte Bearer.
      fetch: (input, init) => {
        const h = new Headers(init?.headers);
        if (key.startsWith("sb_") && h.get("Authorization") === `Bearer ${key}`) {
          h.delete("Authorization");
        }
        h.set("apikey", key);
        return fetch(input, { ...init, headers: h });
      },
    },
  });
}

export async function adminClient() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}
