/**
 * Läsning och skrivning av hushållets regelverk.
 *
 * Reglerna redigeras i appen (Inställningar → Regelverk) och lagras som EN
 * rad i tabellen household_rules. Saknas raden, eller saknas ett fält i den,
 * faller vi tillbaka på standardvärdena i DEFAULT_RULES.
 */

import type { HouseholdRules } from "../menu-rules";
import { DEFAULT_RULES } from "../menu-rules";
import { adminClient } from "./clients.server";

const RULE_KEYS = Object.keys(DEFAULT_RULES) as (keyof HouseholdRules)[];

/** Läser hushållets regler ur databasen och faller tillbaka på standardvärdena. */
export async function fetchRules(): Promise<HouseholdRules> {
  const supabase = await adminClient();
  const { data, error } = await supabase
    .from("household_rules")
    .select("*")
    .order("created_at")
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return { ...DEFAULT_RULES };
  const row = data as Record<string, unknown>;
  const merged = { ...DEFAULT_RULES } as Record<string, unknown>;
  for (const key of RULE_KEYS) {
    if (row[key] !== null && row[key] !== undefined) merged[key] = row[key];
  }
  return merged as HouseholdRules;
}

/** Sparar ändrade regelfält på den enda regelraden (eller skapar den). */
export async function saveRules(input: Partial<HouseholdRules>): Promise<HouseholdRules> {
  const supabase = await adminClient();
  const patch: Record<string, never> = {} as Record<string, never>;
  for (const key of RULE_KEYS) {
    if (input[key] !== undefined) (patch as Record<string, unknown>)[key] = input[key];
  }

  const { data: existing, error: readError } = await supabase
    .from("household_rules")
    .select("id")
    .order("created_at")
    .limit(1)
    .maybeSingle();
  if (readError) throw new Error(readError.message);

  if (existing) {
    const { error } = await supabase.from("household_rules").update(patch).eq("id", existing.id);
    if (error) throw new Error(error.message);
  } else {
    const { error } = await supabase.from("household_rules").insert(patch);
    if (error) throw new Error(error.message);
  }
  return fetchRules();
}

/**
 * Ett kort "fingeravtryck" av regelverket. Sparas på varje veckomeny så att
 * en utkastvecka kan byggas om automatiskt när reglerna har ändrats sedan
 * den skapades. Låsta veckor rörs aldrig.
 */
export async function rulesFingerprint(rules?: HouseholdRules): Promise<string> {
  const current = rules ?? (await fetchRules());
  const stable = JSON.stringify(
    Object.fromEntries(
      Object.keys(current)
        // Utskick- och låsningsinställningarna påverkar inte innehållet i menyn.
        .filter((key) => !["lock_weeks", "newsletter_enabled", "newsletter_weekday", "newsletter_hour"].includes(key))
        .sort()
        .map((key) => [key, (current as Record<string, unknown>)[key]]),
    ),
  );
  const { createHash } = await import("node:crypto");
  return createHash("sha256").update(stable, "utf8").digest("hex").slice(0, 32);
}
