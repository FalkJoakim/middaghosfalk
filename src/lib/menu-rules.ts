/**
 * Hushållets permanenta regler för veckomenyn.
 * Värdena nedan är standard – de kan ändras i appen (Inställningar → Regelverk)
 * och sparas då i databasen. Fritext-önskemål läggs ovanpå och väger tyngre
 * bara när de inte bryter mot en hård regel.
 */

export type AllowedSource = { name: string; domains: string[] };

export type HouseholdRules = {
  min_protein_grams: number;
  dinners_per_week: number;
  min_vegetarian_per_week: number;
  /** Högsta antal rätter per vecka som får vara AI-genererade recept. */
  max_ai_recipes: number;
  /** Högsta antal rätter per vecka som får vara länkade recept från godkända källor. */
  max_external_recipes: number;
  /** Högsta antal rätter per vecka som får återanvända hjärtmarkerade recept. */
  max_favorite_recipes: number;
  /** Högsta antal rätter per vecka med fisk eller skaldjur som huvudprotein. */
  max_fish_per_week: number;
  /** Högsta antal rätter per vecka som får ha samma proteinkälla (t.ex. kyckling). 0 = ingen gräns. */
  max_same_protein_per_week: number;
  /** Riktvärde för energi per portion (kcal) – mjuk önskan, inte hård gräns. 0 = inget riktvärde. */
  target_calories_per_serving: number;
  /** Högsta antal kalorier per portion för en rätt. 0 = ingen gräns. */
  max_calories_per_serving: number;
  /** En rätt räknas som lågkalori när den ligger under så här många kcal/portion. */
  low_calorie_threshold: number;
  /** Minsta antal lågkalorirätter per vecka. 0 = inget krav. */
  min_low_calorie_per_week: number;
  default_servings: number;
  weekday_min_minutes: number;
  weekday_max_minutes: number;
  /** Dag 0 = måndag. Dagar från och med detta index räknas som helg/mysdagar. */
  weekend_start_day: number;
  /** Ingredienser som aldrig får förekomma – gäller allt, inkl. kött. */
  forbidden_ingredients: string[];
  allowed_sources: AllowedSource[];
  extra_notes: string;
  /** Ordningen som talfälten visas i under Inställningar → Regelverk (tomt = standard). */
  field_order: string[];
  /** Låses veckan när veckobrevet skickas? Av = menyerna går alltid att ändra. */
  lock_weeks: boolean;
  /** Ska veckobrevet skickas alls? Av = planering fortsätter men inga mejl går ut. */
  newsletter_enabled: boolean;
  /** Veckodagen då veckobrevet skickas. 0 = måndag … 6 = söndag. */
  newsletter_weekday: number;
  /** Timmen (svensk tid) då veckobrevet skickas, 0–23. */
  newsletter_hour: number;
};


export const DEFAULT_RULES: HouseholdRules = {
  min_protein_grams: 30,
  dinners_per_week: 7,
  min_vegetarian_per_week: 3,
  max_ai_recipes: 4,
  max_external_recipes: 4,
  max_favorite_recipes: 2,
  max_fish_per_week: 2,
  max_same_protein_per_week: 2,
  target_calories_per_serving: 0,
  max_calories_per_serving: 0,
  low_calorie_threshold: 600,
  min_low_calorie_per_week: 0,
  default_servings: 4,
  weekday_min_minutes: 30,
  weekday_max_minutes: 45,
  weekend_start_day: 4,
  forbidden_ingredients: [
    "kalkon",
    "champinjon",
    "tofu",
    // Kött som hushållet inte äter:
    "nötkött",
    "nötfärs",
    "oxfilé",
    "ryggbiff",
    "entrecôte",
    "högrev",
    "fläskkött",
    "fläskfilé",
    "kotlett",
    "karré",
    "lamm",
    "vilt",
    "älg",
    "rådjur",
    "blandfärs",
    "bacon",
  ],
  allowed_sources: [
    { name: "ICA", domains: ["ica.se"] },
    { name: "Arla", domains: ["arla.se"] },
    { name: "Coop", domains: ["coop.se"] },
    { name: "Portionen under tian", domains: ["portionenundertian.se"] },
    { name: "Köket", domains: ["koket.se"] },
    { name: "Zeinas Kitchen", domains: ["zeinaskitchen.se"] },
  ],
  extra_notes: "",
  field_order: [],
  lock_weeks: true,
  newsletter_enabled: true,
  newsletter_weekday: 5,
  newsletter_hour: 8,
};

export const WEEKDAY_NAMES = [
  "Måndag",
  "Tisdag",
  "Onsdag",
  "Torsdag",
  "Fredag",
  "Lördag",
  "Söndag",
];


export function allowedDomains(rules: HouseholdRules): string[] {
  return rules.allowed_sources.flatMap((s) => s.domains);
}

/** Ord som tyder på att rätten har fisk eller skaldjur som huvudprotein. */
export const FISH_WORDS = [
  "fisk",
  "lax",
  "torsk",
  "sej",
  "kolja",
  "sill",
  "strömming",
  "makrill",
  "tonfisk",
  "abborre",
  "gös",
  "röding",
  "hälleflundra",
  "rödspätta",
  "skaldjur",
  "räk",
  "musslor",
  "musselsås",
  "krabb",
  "hummer",
  "kräft",
  "bläckfisk",
  "sardin",
  "ansjovis",
];

/** Räknas rätten som en fiskrätt? Bedöms på titel, proteinkälla och beskrivning. */
export function isFishDish(parts: { title?: string; protein_source?: string; description?: string }) {
  const text = [parts.title, parts.protein_source, parts.description].join(" ").toLowerCase();
  return FISH_WORDS.some((w) => text.includes(w));
}

/**
 * Gruppen en rätts proteinkälla tillhör – används för att hålla variation:
 * veckan får inte ha samma grupp fler gånger än max_same_protein_per_week.
 * Vegetariska rätter räknas per proteinkälla (t.ex. halloumi, linser) så att
 * inte hela veckans vegetariska dagar blir samma sak.
 */
export function proteinGroup(parts: { protein_source?: string; is_vegetarian?: boolean; title?: string }): string {
  const p = (parts.protein_source ?? "").toLowerCase().trim();
  const text = `${p} ${parts.title ?? ""}`.toLowerCase();
  if (isFishDish(parts)) return "fisk";
  if (/(kyckling|höna|fågel|kalkon|ank)/.test(text)) return "kyckling";
  if (parts.is_vegetarian) return `veg:${p || "okänd"}`;
  return p || "okänt";
}

/** Dag 0 = måndag. */
export function isWeekendDay(dayIndex: number, rules: HouseholdRules): boolean {
  return dayIndex >= rules.weekend_start_day;
}

export function matchesAny(text: string, needles: string[]): string | null {
  const haystack = text.toLowerCase();
  for (const needle of needles) {
    if (needle.trim() && haystack.includes(needle.toLowerCase())) return needle;
  }
  return null;
}

export function sourceNameForUrl(url: string, rules: HouseholdRules): string | null {
  let host: string;
  try {
    host = new URL(url).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return null;
  }
  const match = rules.allowed_sources.find((s) =>
    s.domains.some((d) => host === d.toLowerCase() || host.endsWith(`.${d.toLowerCase()}`)),
  );
  return match?.name ?? null;
}

function dayLabel(index: number): string {
  return ["måndag", "tisdag", "onsdag", "torsdag", "fredag", "lördag", "söndag"][index] ?? "dag";
}

/** Regeltexten som skickas med till AI:n vid varje generering. */
export function rulesPrompt(seasonHint: string, rules: HouseholdRules): string {
  const lastDay = rules.dinners_per_week - 1;
  const weekendStart = rules.weekend_start_day;

  return `HÅRDA REGLER FÖR VECKOMENYN – följ dem undantagslöst:

1. STRUKTUR
- Exakt ${rules.dinners_per_week} middagar, en per dag, dag 0 = måndag till dag ${lastDay} = ${dayLabel(lastDay)}.
- Minst ${rules.min_vegetarian_per_week} av dem ska vara vegetariska (lakto-ovo: ägg och mejeri är tillåtet, aldrig kött eller fisk).
- Övriga rätter ska i första hand vara fisk eller kyckling.
- Högst ${rules.max_fish_per_week} av veckans rätter får ha fisk eller skaldjur som huvudprotein (lax, torsk, räkor osv). Fyll övriga icke-vegetariska dagar med kyckling.
- VARIATION: samma proteinkälla får förekomma högst ${rules.max_same_protein_per_week} gånger i veckan. Undvik tre dagar i rad med samma proteinkälla – två dagar i rad är OK. Sikta på ett växlande mönster i stil med kyckling, bönor, fisk, kyckling, linser, ägg, halloumi. Variera även de vegetariska rätterna (inte linser flera dagar i rad).
- Förbjudna ingredienser – får aldrig förekomma i någon rätt (gäller även kött): ${rules.forbidden_ingredients.join(", ") || "inga"}.
- Alla äter samma mat – ingen specialanpassning för enskilda personer.

2. PROTEIN OCH KALORIER
- Varje middag ska ha en tydlig proteinkälla, angiven i fältet protein_source.
- Minst ${rules.min_protein_grams} g protein per portion. Ange en realistisk uppskattning i protein_grams.
- ${rules.default_servings} portioner per rätt.
- Ange alltid en realistisk uppskattning av energin per portion i fältet calories_per_serving (kcal, heltal, aldrig 0).${
    rules.target_calories_per_serving > 0
      ? `\n- Sikta på ca ${rules.target_calories_per_serving} kcal per portion (gärna inom ±15 %). Det är ett riktvärde, inte en absolut gräns.`
      : ""
  }${
    rules.max_calories_per_serving > 0
      ? `\n- Ingen rätt får överstiga ${rules.max_calories_per_serving} kcal per portion.`
      : ""
  }${
    rules.min_low_calorie_per_week > 0
      ? `\n- Minst ${rules.min_low_calorie_per_week} av veckans rätter ska vara lågkalori, dvs. under ${rules.low_calorie_threshold} kcal per portion (men fortfarande mättande och med minst ${rules.min_protein_grams} g protein).`
      : ""
  }

3. TID OCH DAGSTYP
- Dag 0–${weekendStart - 1} är vardagar: enkla, snabba rätter på ${rules.weekday_min_minutes}–${rules.weekday_max_minutes} min, difficulty "enkel".
- Dag ${weekendStart}–${lastDay} tillåter mer tid och mer avancerade rätter, difficulty får vara "avancerad".
- Första helgdagen (dag ${weekendStart}) ska vara en mysigare rätt, inte bara mättande vardagsmat.

4. KÄLLOR OCH LÄNKAR
- Högst ${rules.max_external_recipes} av veckans rätter får vara länkade recept från godkända källor (own_recipe = false), och högst ${rules.max_ai_recipes} får vara AI-genererade recept (own_recipe = true, source_url = null, med tydliga, kompletta tillagningsinstruktioner i steps).
- Varje dag är märkt som "extern" eller "egen" i uppdraget nedan – följ den märkningen exakt, den håller veckan inom maxtaken.
- Sprid de länkade rätterna över FLERA olika källor – använd inte samma sajt två gånger i veckan om det går.
- Resterande rätter ska vara riktiga, existerande recept från ENBART dessa källor: ${rules.allowed_sources.map((s) => s.name).join(", ")}.
- För dessa: own_recipe = false och source_url ska vara en riktig, fungerande direktlänk till receptsidan på källans egen domän (${allowedDomains(rules).join(", ")}). Hitta aldrig på länkar – använd bara receptlänkar du är säker på att de finns.
- Varje länk kontrolleras automatiskt: sidans titel måste stämma med rättens namn. Konstruera aldrig url:er genom att gissa slug eller id (t.ex. ica.se/recept/<påhittat-namn>-<siffror>/), för då landar man på ett helt annat recept och rätten stryks. Är du osäker på länken – gör rätten till ett eget recept istället.

5. OPTIMERING
- Återanvänd färska råvaror (örter, grönsaker, såser) mellan veckans rätter för att minska matsvinn.
- Prioritera råvaror i säsong. ${seasonHint}
- Balanserat och mättande: god, näringsrik vardagsmat – inte dietmat.
${rules.extra_notes.trim() ? `\n6. EXTRA RIKTLINJER FRÅN HUSHÅLLET\n${rules.extra_notes.trim()}\n` : ""}
Svara alltid på svenska.`;
}

export function seasonHint(date: Date): string {
  const month = date.getMonth() + 1;
  if (month <= 2 || month === 12) {
    return "Det är vintersäsong i Sverige: rotfrukter, kål, purjolök, päron och äpple.";
  }
  if (month <= 5) {
    return "Det är vårsäsong i Sverige: sparris, primörer, spenat, rabarber och tidiga grönsaker.";
  }
  if (month <= 8) {
    return "Det är sommarsäsong i Sverige: tomat, squash, färskpotatis, bär, örter och sallad.";
  }
  return "Det är höstsäsong i Sverige: svamp (dock aldrig champinjon), kål, pumpa, rotfrukter och äpple.";
}

/** Räknas rätten som lågkalori? Kräver att kalorierna är angivna (> 0). */
export function isLowCalorie(
  parts: { calories_per_serving?: number | null },
  rules: HouseholdRules,
): boolean {
  const kcal = parts.calories_per_serving ?? 0;
  return kcal > 0 && kcal <= rules.low_calorie_threshold;
}
