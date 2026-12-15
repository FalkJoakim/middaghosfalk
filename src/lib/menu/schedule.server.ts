/**
 * Veckorytmen: två veckor planeras framåt, veckobrevet går ut på lördagar.
 *
 * Så här hänger det ihop:
 *  - Nästkommande vecka (måndag–söndag) är den vecka brevet handlar om.
 *  - Veckan därefter ligger som utkast och får ändras fram till nästa lördag.
 *  - Natten före utskicket säkerställs att båda veckorna är planerade, och
 *    utkastveckan byggs om automatiskt om regelverket har ändrats.
 *  - När brevet skapas låses nästkommande vecka: därefter ändras den aldrig,
 *    varken automatiskt eller manuellt.
 */

import { nextMondayOf, weekAfterNextMondayOf } from "../menu-types";
import { adminClient } from "./clients.server";
import { fetchRules, rulesFingerprint } from "./rules-db.server";
import { buildWeek } from "./week-build.server";
import { fetchWeek } from "./weeks.server";
import { sendNewsletterNow, type SendResult } from "./newsletter.server";

type WeekRow = {
  id: string;
  status: string;
  rules_fingerprint: string | null;
};

async function weekRow(weekStart: string): Promise<WeekRow | null> {
  const supabase = await adminClient();
  const { data, error } = await supabase
    .from("weekly_menus")
    .select("id, status, rules_fingerprint")
    .eq("week_start", weekStart)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return (data as WeekRow | null) ?? null;
}

/** Är låsning påslagen i regelverket? Av = veckorna får alltid ändras. */
async function lockingEnabled(): Promise<boolean> {
  return (await fetchRules()).lock_weeks !== false;
}

/** Sant om veckan är låst och därmed skyddad mot ändringar. */
export async function isWeekLocked(weekStart: string): Promise<boolean> {
  if (!(await lockingEnabled())) return false;
  return (await weekRow(weekStart))?.status === "locked";
}

/** Låser en vecka. Efter det får varken generering eller byten röra den. */
export async function lockWeek(weekStart: string): Promise<void> {
  if (!(await lockingEnabled())) return;
  const supabase = await adminClient();
  const { error } = await supabase
    .from("weekly_menus")
    .update({ status: "locked", locked_at: new Date().toISOString() })
    .eq("week_start", weekStart)
    .neq("status", "locked");
  if (error) throw new Error(error.message);
}

async function markNewsletterSent(weekStart: string): Promise<void> {
  const supabase = await adminClient();
  await supabase
    .from("weekly_menus")
    .update({ newsletter_sent_at: new Date().toISOString() })
    .eq("week_start", weekStart);
}

export type EnsureResult = {
  weekStart: string;
  action: "created" | "rebuilt" | "kept" | "locked" | "failed";
  error?: string;
};

/**
 * Planeraren kan då och då misslyckas (AI-svar som inte klarar regelkollen
 * eller en receptlänk som inte går att verifiera). Nattjobbet ska inte falla
 * på det, så vi gör några försök innan vi ger upp för veckan.
 */
async function buildWithRetries(weekStart: string, attempts = 4): Promise<string | null> {
  let lastError = "";
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      await buildWeek(weekStart, true, "");
      return null;
    } catch (error) {
      lastError = (error as Error).message;
      console.warn(`Försök ${attempt} att planera ${weekStart} misslyckades: ${lastError}`);
    }
  }
  return lastError;
}


/**
 * Ser till att de två nästkommande kalenderveckorna är planerade enligt
 * gällande regelverk. Saknas en vecka skapas den; är den ett utkast som
 * byggdes på ett äldre regelverk byggs den om. Låsta veckor lämnas ifred.
 */
export async function ensureUpcomingWeeks(now = new Date()): Promise<EnsureResult[]> {
  const rules = await fetchRules();
  const fingerprint = await rulesFingerprint(rules);
  const weeks = [nextMondayOf(now), weekAfterNextMondayOf(now)];
  const results: EnsureResult[] = [];

  for (const weekStart of weeks) {
    const row = await weekRow(weekStart);
    if (!row) {
      const error = await buildWithRetries(weekStart);
      results.push(error ? { weekStart, action: "failed", error } : { weekStart, action: "created" });
      continue;
    }
    if (row.status === "locked" && rules.lock_weeks !== false) {
      results.push({ weekStart, action: "locked" });
      continue;
    }
    if (row.rules_fingerprint !== fingerprint) {
      const error = await buildWithRetries(weekStart);
      results.push(error ? { weekStart, action: "failed", error } : { weekStart, action: "rebuilt" });
      continue;
    }
    results.push({ weekStart, action: "kept" });
  }

  return results;
}

export type SaturdayResult = {
  weekStart: string;
  planning: EnsureResult[];
  send: SendResult;
  alreadySent: boolean;
};

/**
 * Hela lördagsrutinen: planera klart, lås nästkommande vecka och skicka
 * veckobrevet för den låsta versionen.
 */
export async function runSaturdayNewsletter(now = new Date()): Promise<SaturdayResult> {
  const planning = await ensureUpcomingWeeks(now);
  const weekStart = nextMondayOf(now);

  const rules = await fetchRules();
  if (rules.newsletter_enabled === false) {
    return {
      weekStart,
      planning,
      send: { sent: 0, total: 0, skipped: "Veckobrevet är avstängt i regelverket." },
      alreadySent: false,
    };
  }

  const menu = await fetchWeek(weekStart);
  if (!menu || menu.days.length === 0) {
    return {
      weekStart,
      planning,
      send: { sent: 0, total: 0, skipped: "Veckan kunde inte planeras." },
      alreadySent: false,
    };
  }
  if (menu.newsletter_sent_at) {
    return {
      weekStart,
      planning,
      send: { sent: 0, total: 0, skipped: "Veckobrevet är redan skickat." },
      alreadySent: true,
    };
  }

  // Låsningen sker innan utskicket, så brevet alltid speglar en låst vecka.
  await lockWeek(weekStart);
  const send = await sendNewsletterNow(weekStart);
  if (send.sent > 0) await markNewsletterSent(weekStart);

  return { weekStart, planning, send, alreadySent: false };
}
