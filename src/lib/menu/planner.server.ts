/**
 * Menyplaneraren – hjärtat i appen.
 *
 * Flödet när en vecka skapas (planWeek):
 *   1. Bestäm vilka dagar som ska vara länkade källrecept resp. egna recept,
 *      och fördela källorna i rotation så veckan sprids över sajterna.
 *   2. Be AI:n om förslag för dagarna som saknas (upp till 5 rundor).
 *   3. Varje förslag kontrolleras mot de hårda reglerna (ruleViolation),
 *      fisktaket, och – för externa recept – att länken faktiskt fungerar
 *      och leder till rätt rätt (linkWorks).
 *   4. Underkända förslag skickas tillbaka till AI:n som "gör inte om detta"
 *      i nästa runda. Sista rundorna tillåter egna recept som nödlösning så
 *      att veckan alltid blir komplett.
 */

import type { Ingredient, Recipe } from "../menu-types";
import type { AllowedSource, HouseholdRules } from "../menu-rules";
import {
  isFishDish,
  isLowCalorie,
  isWeekendDay,
  matchesAny,
  proteinGroup,
  rulesPrompt,
  seasonHint,
  sourceNameForUrl,
} from "../menu-rules";
import { publicClient } from "./clients.server";
import { assertRecipeCaps, dishKey, remainingRecipeBudgets } from "./selection-policy";
import {
  fetchSourceCandidates,
  isCatalogSource,
  type SourceCandidate,
} from "./source-catalog.server";

/** En dags rätt som AI:n föreslagit, innan den sparats i databasen. */
export type PlannedDay = {
  day_index: number;
  title: string;
  description: string;
  servings: number;
  time_minutes: number;
  tags: string[];
  ingredients: Ingredient[];
  steps: string[];
  protein_source: string;
  protein_grams: number;
  calories_per_serving: number;
  is_vegetarian: boolean;
  difficulty: string;
  own_recipe: boolean;
  source_url: string | null;
};

type Rejection = { day_index: number; title: string; reason: string };

/* ------------------------------------------------------------------ */
/* AI-anrop                                                            */
/* ------------------------------------------------------------------ */

/** Plockar ut JSON-objektet ur svaret, även om modellen lagt till text runt det. */
export function extractJsonObject(text: string): string {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const body = fenced?.[1] ?? text;
  const start = body.indexOf("{");
  const end = body.lastIndexOf("}");
  if (start === -1 || end <= start) return "{}";
  return body.slice(start, end + 1);
}

async function callAi(system: string, user: string): Promise<string> {
  const apiKey = process.env["ANTHROPIC_API_KEY"];
  if (!apiKey) throw new Error("AI är inte tillgängligt just nu (ANTHROPIC_API_KEY saknas).");

  const response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
      "content-type": "application/json",
    },
    body: JSON.stringify({
      model: process.env["AI_MODEL"] ?? "claude-sonnet-5-5",
      max_tokens: 16000,
      system: `${system}\n\nSvara endast med ett giltigt JSON-objekt, utan text före eller efter.`,
      messages: [{ role: "user", content: user }],
    }),
  });

  if (!response.ok) {
    const body = await response.text();
    if (response.status === 429 || response.status === 529) {
      throw new Error("För många AI-förfrågningar just nu, försök igen om en stund.");
    }
    throw new Error(`AI-förfrågan misslyckades [${response.status}]: ${body}`);
  }

  const payload = (await response.json()) as { content?: { type: string; text?: string }[] };
  const text = (payload.content ?? [])
    .filter((block) => block.type === "text")
    .map((block) => block.text ?? "")
    .join("");
  return extractJsonObject(text);
}

/** Exempel på det JSON-format AI:n måste svara med. */
const JSON_SHAPE = `Svara med JSON i exakt detta format:
{"days":[{"day_index":0,"title":"","description":"","servings":4,"time_minutes":35,"tags":[""],"protein_source":"","protein_grams":34,"calories_per_serving":620,"is_vegetarian":false,"difficulty":"enkel","own_recipe":true,"source_url":null,"ingredients":[{"item":"","qty":""}],"steps":[""]}]}`;

/* ------------------------------------------------------------------ */
/* Länkverifiering – så att AI:n inte hittar på receptlänkar           */
/* ------------------------------------------------------------------ */

/** Ord utan betydelse när vi jämför rättens namn med sidans titel. */
const STOP_WORDS = new Set([
  "med","och","i","på","av","till","en","ett","den","det","som","recept","för","utan","samt","ica","arla","coop","köket","zeinas","kitchen",
]);

/** Bryter ut de meningsbärande orden i en titel (minst 4 tecken, utan ändelser). */
function titleTokens(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .replace(/[^a-zà-ÿ0-9åäö\s-]/gi, " ")
      .split(/[\s-]+/)
      .map((w) => w.replace(/(er|ar|or|en|et|na)$/,""))
      .filter((w) => w.length >= 4 && !STOP_WORDS.has(w)),
  );
}

const fold = (t: string) =>
  t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();

function decodeTitle(t: string): string {
  return t
    .replace(/&amp;/g, "&").replace(/&#39;|&#039;/g, "'").replace(/&quot;/g, '"')
    .split(/\s+[|–-]\s+/)[0]!
    .trim();
}

/**
 * Coop-namn byggs från url:en och saknar å, ä och ö. Om sidans riktiga titel
 * är samma namn med rätt tecken används den i stället.
 */
export function betterTitle(title: string, pageTitle?: string): string {
  if (!pageTitle) return title;
  return fold(title) === fold(pageTitle) && pageTitle !== title ? pageTitle : title;
}

/** Hämtar sidans titel så vi kan se att länken verkligen leder till rätt rätt. */
function extractPageTitle(html: string): string | null {
  const og = html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i);
  if (og?.[1]) return og[1];
  const t = html.match(/<title[^>]*>([^<]+)<\/title>/i);
  return t?.[1]?.trim() ?? null;
}

type LinkCheck = { ok: true; url: string; pageTitle?: string } | { ok: false; reason: string };

/** Läser bara början av sidan – titeln kommer tidigt och stora sidor tar tid. */
async function readHead(res: Response, maxBytes = 120_000): Promise<string> {
  const reader = res.body?.getReader();
  if (!reader) return await res.text();
  const decoder = new TextDecoder();
  let out = "";
  let read = 0;
  while (read < maxBytes) {
    const { done, value } = await reader.read();
    if (done) break;
    read += value.byteLength;
    out += decoder.decode(value, { stream: true });
    if (/<\/head>/i.test(out)) break;
  }
  await reader.cancel().catch(() => {});
  return out;
}

/** Cache per körning: samma url kontrolleras aldrig två gånger. */
const linkCache = new Map<string, Promise<LinkCheck>>();

/**
 * Kontrollerar att en extern receptlänk går att nå OCH att sidan handlar om
 * rätt rätt. Flera sajter (t.ex. ICA) styr på id och skickar vidare till ett
 * helt annat recept när slug:en är påhittad – det fångas här.
 */
async function linkWorks(
  url: string,
  rules: HouseholdRules,
  expectedTitle?: string,
): Promise<LinkCheck> {
  const key = `${url}::${expectedTitle ?? ""}`;
  const cached = linkCache.get(key);
  if (cached) return cached;
  const run = checkLink(url, rules, expectedTitle);
  linkCache.set(key, run);
  return run;
}

async function checkLink(
  url: string,
  rules: HouseholdRules,
  expectedTitle?: string,
): Promise<LinkCheck> {
  if (!sourceNameForUrl(url, rules)) return { ok: false, reason: "länk från en källa som inte är godkänd" };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7000);
  try {
    const res = await fetch(url, {
      redirect: "follow",
      signal: controller.signal,
      headers: { "User-Agent": "Mozilla/5.0 (compatible; Veckomenyn/1.0)" },
    });
    if (!res.ok) {
      // Många receptsajter blockerar botar – då kan vi inte verifiera innehållet
      // och väljer hellre bort länken än att chansa.
      return { ok: false, reason: `länken gick inte att verifiera (status ${res.status})` };
    }
    const finalUrl = res.url || url;
    if (!sourceNameForUrl(finalUrl, rules)) {
      return { ok: false, reason: "länken skickade vidare till en annan sajt" };
    }
    const html = await readHead(res);
    const pageTitle = extractPageTitle(html);
    if (!pageTitle) return { ok: true, url: finalUrl };
    if (/kunde inte hittas|hittades inte|404|sidan finns inte/i.test(pageTitle)) {
      return { ok: false, reason: "länken leder till en 404-sida" };
    }
    if (expectedTitle) {
      // Minst en tredjedel av rättens namnord ska finnas i sidans titel.
      const want = titleTokens(expectedTitle);
      const got = titleTokens(pageTitle);
      const hits = [...want].filter((w) => [...got].some((g) => g.includes(w) || w.includes(g)));
      const ratio = want.size === 0 ? 1 : hits.length / want.size;
      if (ratio < 0.34) {
        return {
          ok: false,
          reason: `länken leder till ett annat recept ("${pageTitle}") – hitta aldrig på url:er, använd bara länkar du vet stämmer`,
        };
      }
    }
    return { ok: true, url: finalUrl, pageTitle: decodeTitle(pageTitle) };
  } catch {
    return { ok: false, reason: "länken gick inte att nå" };
  } finally {
    clearTimeout(timer);
  }
}


/* ------------------------------------------------------------------ */
/* Regelkontroll per föreslagen dag                                    */
/* ------------------------------------------------------------------ */

/** Kör alla hårda regler mot en föreslagen dag. Returnerar orsak om den faller. */
function ruleViolation(
  day: PlannedDay,
  rules: HouseholdRules,
  requiredKind?: "extern" | "egen",
  requiredSource?: AllowedSource,
  requireVegetarian?: boolean,
  requireLowCalorie?: boolean,
  allowedUrls?: Set<string>,
): string | null {
  if (!day.calories_per_serving || day.calories_per_serving <= 0) {
    return "saknar uppskattad energi per portion (calories_per_serving)";
  }
  if (
    rules.max_calories_per_serving > 0 &&
    day.calories_per_serving > rules.max_calories_per_serving
  ) {
    return `har för många kalorier (${day.calories_per_serving} kcal/portion, taket är ${rules.max_calories_per_serving})`;
  }
  if (requireLowCalorie && !isLowCalorie(day, rules)) {
    return `måste vara en lågkalorirätt under ${rules.low_calorie_threshold} kcal per portion för att veckans minimikrav ska hålla`;
  }
  if (requireVegetarian && !day.is_vegetarian) {
    return "måste vara vegetarisk för att veckans minimikrav på vegetariska rätter ska hålla";
  }
  if (requiredKind === "extern" && requiredSource && day.source_url) {
    const name = sourceNameForUrl(day.source_url, rules);
    if (name !== requiredSource.name) {
      return `skulle vara ett recept från ${requiredSource.name} (${requiredSource.domains.join(", ")}) men länken går till ${name ?? "en annan sajt"}`;
    }
  }
  if (requiredKind === "extern" && allowedUrls && day.source_url && !allowedUrls.has(day.source_url)) {
    return "valde en påhittad länk – välj bara bland de riktiga länkarna i listan";
  }
  if (requiredKind === "extern" && day.own_recipe) {
    return "skulle vara ett länkat recept från en godkänd källa, men blev ett eget recept";
  }
  if (requiredKind === "egen" && !day.own_recipe) {
    return "skulle vara ett eget recept";
  }

  const text = [
    day.title,
    day.description,
    day.protein_source,
    ...(day.ingredients ?? []).map((i) => i.item),
  ]
    .join(" ")
    .toLowerCase();

  const forbidden = matchesAny(text, rules.forbidden_ingredients);
  if (forbidden) return `innehåller ${forbidden}`;


  if (!day.protein_source?.trim()) return "saknar tydlig proteinkälla";
  if (!day.protein_grams || day.protein_grams < rules.min_protein_grams) {
    return `har för lite protein (${day.protein_grams || 0} g/portion)`;
  }

  if (!isWeekendDay(day.day_index, rules) && day.time_minutes > rules.weekday_max_minutes) {
    return `tar för lång tid för en vardag (${day.time_minutes} min)`;
  }

  if (day.own_recipe) {
    if (!day.steps || day.steps.length < 2) return "eget recept utan tillagningsinstruktioner";
  } else {
    if (!day.source_url) return "externt recept utan länk";
    if (!sourceNameForUrl(day.source_url, rules)) return "länk från en källa som inte är godkänd";
  }

  return null;
}

/** Fyller i rimliga standardvärden för det AI:n lämnat tomt. */
function normalizeDay(
  raw: Partial<PlannedDay>,
  dayIndex: number,
  rules: HouseholdRules,
): PlannedDay {
  const ownRecipe = raw.own_recipe !== false && !raw.source_url;
  return {
    day_index: dayIndex,
    title: (raw.title ?? "").trim(),
    description: (raw.description ?? "").trim(),
    servings: raw.servings ?? rules.default_servings,
    time_minutes: raw.time_minutes ?? 35,
    tags: raw.tags ?? [],
    ingredients: raw.ingredients ?? [],
    steps: raw.steps ?? [],
    protein_source: (raw.protein_source ?? "").trim(),
    protein_grams: raw.protein_grams ?? 0,
    calories_per_serving: raw.calories_per_serving ?? 0,
    is_vegetarian: raw.is_vegetarian === true,
    difficulty: raw.difficulty === "avancerad" ? "avancerad" : "enkel",
    own_recipe: ownRecipe,
    source_url: ownRecipe ? null : (raw.source_url ?? null),
  };
}

/** Ber AI:n om förslag för en uppsättning dagar, med info om tidigare underkända. */
async function askForDays(
  slots: number[],
  preferences: string,
  avoidTitles: string[],
  rejections: Rejection[],
  rules: HouseholdRules,
  slotKinds: {
    slot: number;
    kind: "extern" | "egen";
    source?: AllowedSource | undefined;
    candidates?: SourceCandidate[] | undefined;
    veg?: boolean;
    lowCal?: boolean;
  }[] = [],
): Promise<PlannedDay[]> {
  const system = rulesPrompt(seasonHint(new Date()), rules);

  const rejectionNote = rejections.length
    ? `\n\nFöljande tidigare förslag underkändes – gör inte om samma misstag:\n${rejections
        .map((r) => `- "${r.title}" (dag ${r.day_index}): ${r.reason}`)
        .join("\n")}`
    : "";

  const slotNote = slotKinds.length
    ? `\n\nVarje dag har en bestämd typ – följ den exakt:\n${slotKinds
        .map((s) => {
          const veg = s.veg ? " – rätten MÅSTE vara vegetarisk (is_vegetarian = true)" : "";
          const low = s.lowCal
            ? ` – rätten MÅSTE vara lågkalori, under ${rules.low_calorie_threshold} kcal per portion`
            : "";
          if (s.kind === "extern") {
            const intro = `- dag ${s.slot}: LÄNKAT recept från ${s.source ? `${s.source.name} (endast domänen ${s.source.domains.join(" eller ")})` : "en godkänd källa"} (own_recipe = false, source_url ifylld)${veg}${low}`;
            if (!s.candidates?.length) return intro;
            const list = s.candidates
              .slice(0, 15)
              .map((c) => `    * ${c.title} — ${c.url}`)
              .join("\n");
            return `${intro}\n    Välj EN av dessa riktiga länkar och kopiera url:en exakt till source_url – hitta ALDRIG på egna länkar:\n${list}`;
          }
          return `- dag ${s.slot}: EGET recept (own_recipe = true, source_url = null, kompletta steps)${veg}${low}`;
        })
        .join("\n")}`
    : "";


  const user = `Planera middagar för dessa dagar (dag 0 = måndag): ${slots.join(", ")}.${slotNote}
Undvik dessa titlar som redan använts nyligen: ${avoidTitles.join(", ") || "inga"}.
Hushållets önskemål just den här veckan (väger tyngre än stilval, men aldrig över de hårda reglerna): ${preferences || "inga särskilda"}.
${rejectionNote}

${JSON_SHAPE}`;

  const content = await callAi(system, user);
  const parsed = JSON.parse(content) as { days?: Partial<PlannedDay>[] };
  return (parsed.days ?? []).map((d, i) => normalizeDay(d, d.day_index ?? slots[i] ?? i, rules));
}

/* ------------------------------------------------------------------ */
/* Urval: favoriter och källrotation                                   */
/* ------------------------------------------------------------------ */

/** Väljer ut favoriter som öronmärks i veckan, upp till maxtaket i regelverket. */
export function pickFavoriteDays(favorites: Recipe[], rules: HouseholdRules, avoidTitles: string[] = []) {
  const shuffled = [...favorites].sort(() => Math.random() - 0.5);
  const usedTitles = new Set(avoidTitles.map(dishKey));
  const wanted = Math.max(0, rules.max_favorite_recipes ?? 0);
  const maxFavorites = Math.min(wanted, Math.max(0, rules.dinners_per_week - 1));
  const chosen: { slot: number; recipe: Recipe }[] = [];
  const usedSlots = new Set<number>();

  for (const recipe of shuffled) {
    if (chosen.length >= maxFavorites) break;
    if (usedTitles.has(dishKey(recipe.title))) continue;
    const budgets = remainingRecipeBudgets(rules,
      chosen.filter((f) => !f.recipe.source_url).length,
      chosen.filter((f) => Boolean(f.recipe.source_url)).length);
    if (recipe.source_url ? budgets.external === 0 : budgets.ai === 0) continue;
    if (ruleViolation(normalizeDay(recipe, rules.weekend_start_day, rules), rules)) continue;
    if (isFishDish(recipe) && !recipe.is_vegetarian && chosen.filter((f) => !f.recipe.is_vegetarian && isFishDish(f.recipe)).length >= rules.max_fish_per_week) continue;
    if (rules.max_same_protein_per_week > 0 && chosen.filter((f) => proteinGroup(f.recipe) === proteinGroup(recipe)).length >= rules.max_same_protein_per_week) continue;
    // En favorit som tar lång tid får bara hamna på en helgdag.
    const slot = Array.from({ length: rules.dinners_per_week }, (_, i) => i).find(
      (s) =>
        !usedSlots.has(s) &&
        (isWeekendDay(s, rules) || recipe.time_minutes <= rules.weekday_max_minutes),
    );
    if (slot === undefined) continue;
    usedSlots.add(slot);
    usedTitles.add(dishKey(recipe.title));
    chosen.push({ slot, recipe });
  }
  return chosen;
}

/**
 * Ordnar godkända källor så att de minst använda kommer först – annars fastnar
 * genereringen på de sajter AI:n kan bäst (ICA, Zeinas).
 */
export async function sourceRotation(rules: HouseholdRules): Promise<AllowedSource[]> {
  const supabase = publicClient();
  const { data } = await supabase
    .from("recipes")
    .select("source_name, created_at")
    .not("source_url", "is", null)
    .order("created_at", { ascending: false })
    .limit(40);
  const counts = new Map<string, number>();
  for (const row of data ?? []) {
    const name = (row as { source_name: string }).source_name;
    counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  return [...rules.allowed_sources]
    .map((s) => ({ s, used: counts.get(s.name) ?? 0, jitter: Math.random() }))
    .sort((a, b) => a.used - b.used || a.jitter - b.jitter)
    .map((x) => x.s);
}

/* ------------------------------------------------------------------ */
/* Självaste planeringen                                               */
/* ------------------------------------------------------------------ */

/**
 * Bygger en full vecka: genererar, validerar reglerna, verifierar länkar och
 * fyller på tills alla dagar har en godkänd rätt.
 *
 * @param reservedSlots  dagar som redan är upptagna (t.ex. av favoriter)
 * @param vegAlready     vegetariska rätter som redan är bokade utanför planen
 * @param fishAlready    fiskrätter som redan är bokade utanför planen
 * @param proteinAlready proteingrupper som redan är bokade utanför planen (favoriter m.m.)
 */
export async function planWeek(
  preferences: string,
  avoidTitles: string[],
  rules: HouseholdRules,
  reservedSlots: number[] = [],
  vegAlready = 0,
  externalTargetOverride?: number,
  sourceOrder: AllowedSource[] = rules.allowed_sources,
  fishAlready = 0,
  proteinAlready: string[] = [],
  reservedProteinGroups: Record<number, string> = {},
  lowCalorieAlready = 0,
  aiAlready = 0,
  externalAlready = 0,
) {
  const accepted = new Map<number, PlannedDay>();
  const groupAtDay = (index: number): string | undefined => {
    const planned = accepted.get(index);
    if (planned) return proteinGroup(planned);
    return reservedProteinGroups[index];
  };
  let fishCount = fishAlready;
  // Räknare per proteingrupp – håller variationen inom max_same_protein_per_week.
  const proteinCap = Math.max(0, rules.max_same_protein_per_week);
  const proteinCounts = new Map<string, number>();
  for (const group of proteinAlready) {
    proteinCounts.set(group, (proteinCounts.get(group) ?? 0) + 1);
  }
  const rejections: Rejection[] = [];
  const allSlots = Array.from({ length: rules.dinners_per_week }, (_, i) => i).filter(
    (s) => !reservedSlots.includes(s),
  );

  // Hur många av veckans dagar som ska vara länkade recept från godkända källor.
  // Regelverket anger maxtak: externa dagar kan aldrig bli fler än max_external_recipes,
  // och måste bli minst så många som behövs för att AI-taket (max_ai_recipes) ska hålla.
  const aiCap = Math.max(0, rules.max_ai_recipes);
  // Hur många AI-recept som får finnas kvar att placera i den här planeringen
  // (redan bokade AI-rätter, t.ex. favoriter, räknas av).
  const budgets = remainingRecipeBudgets(rules, aiAlready, externalAlready);
  const aiBudget = budgets.ai;
  let aiCount = 0;
  let externalCount = 0;
  const externalCap = Math.min(allSlots.length, budgets.external);
  const externalFloor = Math.max(0, allSlots.length - aiBudget);
  if (externalFloor > externalCap) throw new Error("Maxtaken för AI- och källrecept räcker inte till veckans alla dagar. Den befintliga menyn har inte ändrats.");
  const externalTarget = Math.min(
    allSlots.length,
    Math.min(externalCap, Math.max(externalFloor, externalTargetOverride ?? externalCap)),
  );
  // Sprid ut de externa dagarna jämnt över veckan.
  const externalSlots = new Set(
    Array.from(
      { length: externalTarget },
      (_, i) => allSlots[Math.min(allSlots.length - 1, Math.round((i * allSlots.length) / Math.max(1, externalTarget)))]!,
    ),
  );

  const kindFor = (slot: number): "extern" | "egen" =>
    externalSlots.has(slot) ? "extern" : "egen";

  // Varje extern dag får en egen källa ur rotationen, så att veckan sprids över
  // alla godkända sajter istället för att fastna på de mest kända.
  // Källor vi kan hämta riktiga länkar ifrån (källkatalogen) prioriteras –
  // sajter som inte går att läsa automatiskt (t.ex. Coop) används bara om
  // ingen sökbar källa finns kvar.
  const allSources = sourceOrder.length ? sourceOrder : rules.allowed_sources;
  const catalogSources = allSources.filter(isCatalogSource);
  let sources = catalogSources.length ? catalogSources : allSources;

  // Hämta riktiga receptlänkar per källa i förskott. AI:n får sedan bara
  // välja bland dessa – påhittade url:er var orsaken till att nästan alla
  // externa förslag tidigare underkändes och ersattes med AI-recept.
  const avoidSet = new Set(avoidTitles.map(dishKey));
  const catalog = new Map<string, SourceCandidate[]>();
  await Promise.all(
    sources.map(async (s) => {
      const candidates = (await fetchSourceCandidates(s)).filter(
        (c) =>
          !avoidSet.has(dishKey(c.title)) &&
          !matchesAny(c.title.toLowerCase(), rules.forbidden_ingredients),
      );
      catalog.set(s.name, candidates);
    }),
  );
  // Källor som inte gav några riktiga länkar just nu tas bort ur rotationen,
  // så inga dagar fastnar på en sajt som inte svarade.
  const fruitful = sources.filter((s) => (catalog.get(s.name) ?? []).length > 0);
  if (fruitful.length > 0) sources = fruitful;
  const candidatesFor = (slot: number): SourceCandidate[] => {
    const s = sourceFor(slot);
    return s ? (catalog.get(s.name) ?? []) : [];
  };

  const sourceIndex = new Map<number, number>();
  [...externalSlots].forEach((slot, i) => sourceIndex.set(slot, i % Math.max(1, sources.length)));
  const sourceFor = (slot: number): AllowedSource | undefined =>
    sources.length ? sources[sourceIndex.get(slot)! % sources.length] : undefined;
  /** Vid underkänt förslag: gå vidare till nästa källa för den dagen. */
  const rotateSource = (slot: number) => {
    if (!sources.length) return;
    sourceIndex.set(slot, (sourceIndex.get(slot)! + 1) % sources.length);
  };

  const ROUNDS = 5;
  for (let round = 0; round < ROUNDS; round++) {
    const missing = allSlots.filter((s) => !accepted.has(s));
    if (missing.length === 0) break;

    // Hur många av de dagar som fortfarande saknas som måste bli vegetariska
    // för att veckans minimikrav ska hålla (räknar in redan bokade dagar).
    const vegSoFar = vegAlready + [...accepted.values()].filter((d) => d.is_vegetarian).length;
    const vegNeeded = Math.max(0, rules.min_vegetarian_per_week - vegSoFar);
    const vegSlots = new Set(missing.slice(0, Math.min(vegNeeded, missing.length)));

    // Samma sak för lågkalorikravet: så många av de återstående dagarna som
    // behövs för att veckans minimum av lågkalorirätter ska hålla.
    const lowSoFar =
      lowCalorieAlready + [...accepted.values()].filter((d) => isLowCalorie(d, rules)).length;
    const lowNeeded = Math.max(0, rules.min_low_calorie_per_week - lowSoFar);
    const lowSlots = new Set(
      [...missing].reverse().slice(0, Math.min(lowNeeded, missing.length)),
    );

    // De sista rundorna ber vi om egna recept för dagarna som saknas,
    // så att veckan blir komplett även när externa länkar inte håller – men
    // bara upp till AI-taket, resten frågar vi fortfarande efter som länkade.
    const strict = round < ROUNDS - 2;
    let aiFallbackLeft = Math.max(0, aiBudget - aiCount);
    const kindBySlot = new Map<number, "extern" | "egen">();
    for (const slot of missing) {
      if (strict) {
        kindBySlot.set(slot, kindFor(slot));
        continue;
      }
      if (kindFor(slot) === "egen" || aiFallbackLeft > 0) {
        if (kindFor(slot) === "extern") aiFallbackLeft -= 1;
        kindBySlot.set(slot, "egen");
        continue;
      }
      kindBySlot.set(slot, "extern");
    }
    const kindNow = (slot: number): "extern" | "egen" => kindBySlot.get(slot) ?? kindFor(slot);

    const proposals = await askForDays(
      missing,
      preferences,
      avoidTitles,
      rejections,
      rules,
      missing.map((slot) => ({
        slot,
        kind: kindNow(slot),
        ...(kindNow(slot) === "extern" ? { source: sourceFor(slot), candidates: candidatesFor(slot) } : {}),
        ...(vegSlots.has(slot) ? { veg: true } : {}),
        ...(lowSlots.has(slot) ? { lowCal: true } : {}),
      })),
    );

    // Alla länkar i rundan verifieras parallellt – annars blir varje
    // nätverksanrop ett eget väntetillfälle och genereringen känns långsam.
    const linkResults = new Map<number, LinkCheck>();
    await Promise.all(
      proposals
        .filter((d) => !d.own_recipe && d.source_url && missing.includes(d.day_index))
        .map(async (d) => {
          const check = await linkWorks(d.source_url!, rules, d.title);
          linkResults.set(d.day_index, check);
        }),
    );

    for (const day of proposals) {
      if (accepted.has(day.day_index) || !missing.includes(day.day_index)) continue;
      if (avoidSet.has(dishKey(day.title))) {
        rejections.push({ day_index: day.day_index, title: day.title, reason: "rätten har redan använts nyligen eller är en favorit som inte valts inom favoritgränsen – välj en annan rätt" });
        if (kindFor(day.day_index) === "extern") rotateSource(day.day_index);
        continue;
      }

      const slotKind = kindFor(day.day_index);
      const violation = ruleViolation(
        day,
        rules,
        strict ? slotKind : undefined,
        strict && slotKind === "extern" ? sourceFor(day.day_index) : undefined,
        vegSlots.has(day.day_index),
        lowSlots.has(day.day_index),
        strict && slotKind === "extern"
          ? new Set(candidatesFor(day.day_index).map((c) => c.url))
          : undefined,
      );

      if (violation) {
        rejections.push({ day_index: day.day_index, title: day.title, reason: violation });
        // Extern dag som faller på reglerna (t.ex. påhittad länk eller att
        // källan inte gav några riktiga länkar): prova nästa källa för dagen.
        if (slotKind === "extern") rotateSource(day.day_index);
        continue;
      }

      // AI-taket: fler AI-genererade rätter än regelverket tillåter stryks,
      // oavsett vilken runda det är – då ber vi om ett länkat recept istället.
      const isAiDish = day.own_recipe || !day.source_url;
      if (!isAiDish && externalCount >= externalCap) {
        rejections.push({ day_index: day.day_index, title: day.title, reason: "veckans maxtak för källrecept är redan uppnått" });
        continue;
      }
      if (isAiDish && aiCount >= aiBudget) {
        rejections.push({
          day_index: day.day_index,
          title: day.title,
          reason: `är ännu ett AI-genererat recept – veckan får ha högst ${aiCap} AI-recept, ge istället ett länkat recept från en godkänd källa`,
        });
        continue;
      }

      // Fisktaket: fler fiskrätter än hushållets max stryks och genereras om.
      const isFish = !day.is_vegetarian && isFishDish(day);
      if (isFish && fishCount >= Math.max(0, rules.max_fish_per_week)) {
        rejections.push({
          day_index: day.day_index,
          title: day.title,
          reason: `är ytterligare en fiskrätt – veckan får ha högst ${rules.max_fish_per_week} fiskrätter, välj kyckling eller vegetariskt istället`,
        });
        continue;
      }

      // Variationstaket: samma proteingrupp får inte dyka upp fler gånger
      // än regelverket tillåter (0 = ingen gräns).
      const group = proteinGroup(day);
      const groupCount = proteinCounts.get(group) ?? 0;
      if (proteinCap > 0 && groupCount >= proteinCap) {
        rejections.push({
          day_index: day.day_index,
          title: day.title,
          reason: `är ännu en rätt med ${day.protein_source || group} – veckan får ha högst ${proteinCap} rätter med samma proteinkälla, välj något annat (kyckling, fisk, ägg, halloumi, linser, bönor …)`,
        });
        continue;
      }

      // Variation i dagsordning: samma proteinkälla får inte ligga tre dagar
      // i rad (t.ex. kyckling mån+tis+ons). Två dagar i rad är OK – det ger
      // en realistisk vecka utan att tvinga in onödiga byten.
      const prevSame = groupAtDay(day.day_index - 1) === group;
      const threeInRow = prevSame && groupAtDay(day.day_index - 2) === group;
      if (threeInRow) {
        rejections.push({
          day_index: day.day_index,
          title: day.title,
          reason: `är samma proteinkälla tre dagar i rad (${day.protein_source || group}) – sprid ut rätterna så inte t.ex. kyckling hamnar måndag, tisdag och onsdag`,
        });
        continue;
      }

      // Strikt länkhantering: en länk som inte går att verifiera – eller som
      // leder till ett helt annat recept – stryks direkt.
      if (!day.own_recipe && day.source_url) {
        const check = linkResults.get(day.day_index) ?? { ok: false as const, reason: "länken gick inte att nå" };
        if (!check.ok) {
          rejections.push({
            day_index: day.day_index,
            title: day.title,
            reason: check.reason,
          });
          // Källan gav ingen länk som höll – prova nästa sajt för dagen.
          rotateSource(day.day_index);
          continue;
        }
        day.source_url = check.url;
        day.title = betterTitle(day.title, check.pageTitle);
      }
      if (avoidSet.has(dishKey(day.title))) continue;

      accepted.set(day.day_index, day);
      avoidSet.add(dishKey(day.title));
      if (isAiDish) aiCount += 1;
      else externalCount += 1;
      if (isFish) fishCount += 1;
      proteinCounts.set(group, groupCount + 1);
    }
  }

  // Räddningsrundor får endast använda det återstående AI-utrymmet.
  for (let rescue = 0; rescue < 2; rescue++) {
    const stillMissing = allSlots.filter((s) => !accepted.has(s));
    if (stillMissing.length === 0 || aiCount >= aiBudget) break;

    const vegSoFar = vegAlready + [...accepted.values()].filter((d) => d.is_vegetarian).length;
    const vegNeeded = Math.max(0, rules.min_vegetarian_per_week - vegSoFar);
    const vegSlots = new Set(stillMissing.slice(0, Math.min(vegNeeded, stillMissing.length)));
    const lowSoFar =
      lowCalorieAlready + [...accepted.values()].filter((d) => isLowCalorie(d, rules)).length;
    const lowNeeded = Math.max(0, rules.min_low_calorie_per_week - lowSoFar);
    const lowSlots = new Set(
      [...stillMissing].reverse().slice(0, Math.min(lowNeeded, stillMissing.length)),
    );

    const proposals = await askForDays(
      stillMissing,
      preferences,
      avoidTitles,
      rejections,
      rules,
      stillMissing.map((slot) => ({
        slot,
        kind: "egen" as const,
        ...(vegSlots.has(slot) ? { veg: true } : {}),
        ...(lowSlots.has(slot) ? { lowCal: true } : {}),
      })),
    );

    for (const day of proposals) {
      if (accepted.has(day.day_index) || !stillMissing.includes(day.day_index)) continue;
      if (aiCount >= aiBudget || avoidSet.has(dishKey(day.title))) continue;
      // Egna recept utan länk – ingen länkverifiering behövs.
      day.own_recipe = true;
      day.source_url = null;

      const violation = ruleViolation(
        day,
        rules,
        undefined,
        undefined,
        vegSlots.has(day.day_index),
        lowSlots.has(day.day_index),
      );
      if (violation) {
        rejections.push({ day_index: day.day_index, title: day.title, reason: violation });
        continue;
      }

      const isFish = !day.is_vegetarian && isFishDish(day);
      if (isFish && fishCount >= Math.max(0, rules.max_fish_per_week)) {
        rejections.push({
          day_index: day.day_index,
          title: day.title,
          reason: `är ytterligare en fiskrätt – veckan får ha högst ${rules.max_fish_per_week} fiskrätter`,
        });
        continue;
      }

      const group = proteinGroup(day);
      const groupCount = proteinCounts.get(group) ?? 0;
      if (proteinCap > 0 && groupCount >= proteinCap) {
        rejections.push({
          day_index: day.day_index,
          title: day.title,
          reason: `är ännu en rätt med ${day.protein_source || group} – veckan får ha högst ${proteinCap} rätter med samma proteinkälla`,
        });
        continue;
      }

      accepted.set(day.day_index, day);
      aiCount += 1;
      avoidSet.add(dishKey(day.title));
      if (isFish) fishCount += 1;
      proteinCounts.set(group, groupCount + 1);
    }
  }

  const missing = allSlots.filter((s) => !accepted.has(s));
  if (missing.length > 0) {
    throw new Error(
      `Kunde inte få fram godkända rätter för alla dagar (saknas ${missing.length} st). Försök igen.`,
    );
  }


  const days = allSlots.map((s) => accepted.get(s)!);

  // Kvarvarande dagar kan redan ligga över taket (äldre veckor); de nya rätterna
  // får aldrig öka överskottet, så ett dagbyte kan föra veckan tillbaka under taket.
  if (aiCount > aiBudget || externalCount > budgets.external) {
    assertRecipeCaps(rules, aiAlready + aiCount, externalAlready + externalCount);
  }

  const lowCount = days.filter((d) => isLowCalorie(d, rules)).length + lowCalorieAlready;
  if (lowCount < rules.min_low_calorie_per_week) {
    throw new Error(
      `Veckan fick bara ${lowCount} lågkalorirätter, minst ${rules.min_low_calorie_per_week} krävs. Försök igen.`,
    );
  }

  const vegCount = days.filter((d) => d.is_vegetarian).length + vegAlready;
  if (vegCount < rules.min_vegetarian_per_week) {
    throw new Error(
      `Veckan fick bara ${vegCount} vegetariska rätter, minst ${rules.min_vegetarian_per_week} krävs. Försök igen.`,
    );
  }

  return days;
}
