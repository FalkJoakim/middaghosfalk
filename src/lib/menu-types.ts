export type Ingredient = { item: string; qty: string };

export type Recipe = {
  id: string;
  title: string;
  description: string;
  servings: number;
  time_minutes: number;
  tags: string[];
  ingredients: Ingredient[];
  steps: string[];
  source: string;
  protein_source: string;
  protein_grams: number;
  calories_per_serving: number;
  source_url: string | null;
  source_name: string;
  is_vegetarian: boolean;
  is_ai: boolean;
  difficulty: string;
};

export const RECIPE_COLUMNS =
  "id, title, description, servings, time_minutes, tags, ingredients, steps, source, protein_source, protein_grams, calories_per_serving, source_url, source_name, is_vegetarian, is_ai, difficulty";

export type MenuDay = {
  day_index: number;
  recipe: Recipe;
  is_weekend: boolean;
};

/** 'draft' = får ändras, 'locked' = låst inför/efter veckobrevet. */
export type WeekStatus = "draft" | "locked";

export type WeekMenu = {
  id: string;
  week_start: string;
  week_number: number;
  year: number;
  note: string | null;
  status: WeekStatus;
  locked_at: string | null;
  newsletter_sent_at: string | null;
  days: MenuDay[];
};

export const DAY_NAMES = [
  "Måndag",
  "Tisdag",
  "Onsdag",
  "Torsdag",
  "Fredag",
  "Lördag",
  "Söndag",
];

export const DAY_ABBR = ["MÅN", "TIS", "ONS", "TOR", "FRE", "LÖR", "SÖN"];

export function mondayOf(date: Date): string {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const day = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - day);
  return d.toISOString().slice(0, 10);
}

export function formatWeekRange(weekStart: string): string {
  const start = new Date(weekStart + "T00:00:00Z");
  const end = new Date(start);
  end.setUTCDate(end.getUTCDate() + 6);
  const fmt = new Intl.DateTimeFormat("sv-SE", {
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  });
  return `${fmt.format(start)} – ${fmt.format(end)}`;
}

export function nextMondayOf(date: Date): string {
  const d = new Date(date);
  d.setDate(d.getDate() + 7);
  return mondayOf(d);
}

/** Måndagen om två veckor – veckan som ligger som utkast. */
export function weekAfterNextMondayOf(date: Date): string {
  const d = new Date(date);
  d.setDate(d.getDate() + 14);
  return mondayOf(d);
}

/** Dagsnummer (1–31) för en viss dag i veckan. */
export function dayNumber(weekStart: string, dayIndex: number): number {
  const d = new Date(weekStart + "T00:00:00");
  d.setDate(d.getDate() + dayIndex);
  return d.getDate();
}

/** Dagens datum som lokal ISO-sträng (åååå-mm-dd). */
export function todayKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** Datum-nyckel för en viss dag i veckan (lokal ISO). */
export function dayKey(weekStart: string, dayIndex: number): string {
  const d = new Date(weekStart + "T00:00:00");
  d.setDate(d.getDate() + dayIndex);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/** Säsongsnamn utifrån aktuell månad. */
export function seasonName(date: Date): string {
  const m = date.getMonth() + 1;
  if (m <= 2 || m === 12) return "Vinter";
  if (m <= 5) return "Vår";
  if (m <= 8) return "Sommar";
  return "Höst";
}

/** Kategorifärg och etikett för ett recept – visas i veckovyn och på receptkort. */
export function recipeCategory(
  recipe: Pick<Recipe, "protein_source" | "is_vegetarian">,
): { label: string; color: string } {
  if (recipe.is_vegetarian) return { label: "Vegetariskt", color: "var(--cat-veg)" };
  const p = (recipe.protein_source ?? "").toLowerCase();
  if (/(fisk|lax|torsk|kolja|räk|sill|tonfisk|sej|makrill|abborre|gös|strömming)/.test(p))
    return { label: "Fisk", color: "var(--cat-fisk)" };
  if (/(kyckling|höna|fågel|kalkon|ank)/.test(p))
    return { label: "Kyckling", color: "var(--cat-kyckling)" };
  if (/(nöt|kött|fläsk|lamm|färs|vilt|korv|skinka|bacon|karré)/.test(p))
    return { label: "Kött", color: "var(--cat-kott)" };
  return { label: "Övrigt", color: "var(--primary)" };
}
