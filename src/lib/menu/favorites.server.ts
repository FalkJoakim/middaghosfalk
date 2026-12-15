/**
 * Favoriter – hjärtmarkerade recept.
 *
 * Favoriterna har två roller:
 *  1. Receptbanken visar bara favoriter (en "gillat-lista" att gå tillbaka till).
 *  2. Vid ny veckogenerering öronmärks ett antal dagar för favoriter
 *     (se max_favorite_recipes i regelverket och pickFavoriteDays i planeraren).
 */

import type { Recipe } from "../menu-types";
import { RECIPE_COLUMNS } from "../menu-types";
import { adminClient } from "./clients.server";
import { dishKey } from "./selection-policy";

/** Alla recept-id som hushållet har hjärtmarkerat. */
export async function fetchFavoriteIds(): Promise<string[]> {
  // Admin-klient: favoriter är inte längre läsbara för anonyma (RLS),
  // och all läsning sker ändå server-side.
  const supabase = await adminClient();
  const { data, error } = await supabase.from("recipe_favorites").select("recipe_id");
  if (error) throw new Error(error.message);
  return (data ?? []).map((r) => r.recipe_id as string);
}

/** Själva favoritrecepten, senast markerade först. */
export async function fetchFavoriteRecipes(): Promise<Recipe[]> {
  const supabase = await adminClient();
  const { data, error } = await supabase
    .from("recipe_favorites")
    .select(`recipes(${RECIPE_COLUMNS})`)
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  const seen = new Set<string>();
  // Samma rätt kan finnas som flera receptrader – räkna den bara en gång.
  return ((data ?? []).map((r) => r.recipes).filter(Boolean) as unknown as Recipe[]).filter((r) => {
    const key = dishKey(r.title);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** Slår på/av favorit för ett recept. Returnerar nya listan med favorit-id. */
export async function toggleFavoriteRow(recipeId: string): Promise<string[]> {
  const supabase = await adminClient();
  const { data: existing, error: readError } = await supabase
    .from("recipe_favorites")
    .select("id")
    .eq("recipe_id", recipeId)
    .maybeSingle();
  if (readError) throw new Error(readError.message);

  if (existing) {
    const { error } = await supabase.from("recipe_favorites").delete().eq("id", existing.id);
    if (error) throw new Error(error.message);
  } else {
    // Är samma rätt (annan receptrad) redan hjärtmarkerad? Då blir det ingen dubblett.
    const { data: recipe } = await supabase.from("recipes").select("title").eq("id", recipeId).maybeSingle();
    const { data: favs } = await supabase.from("recipe_favorites").select("id, recipes(title)");
    const key = recipe ? dishKey(recipe.title) : "";
    const twin = (favs ?? []).find((f) => {
      const r = f.recipes as unknown as { title: string } | null;
      return r && dishKey(r.title) === key;
    });
    if (twin) {
      // Flytta den befintliga markeringen (med anteckning) till receptraden som klickades,
      // så hjärtat fylls här och ingen dubblett uppstår.
      const { error } = await supabase
        .from("recipe_favorites")
        .update({ recipe_id: recipeId })
        .eq("id", twin.id);
      if (error) throw new Error(error.message);
      return fetchFavoriteIds();
    }
    const { error } = await supabase.from("recipe_favorites").insert({ recipe_id: recipeId });
    if (error) throw new Error(error.message);
  }
  return fetchFavoriteIds();
}

/** Hushållets anteckningar per favoritmarkerat recept: { recipe_id: text }. */
export async function fetchFavoriteNotes(): Promise<Record<string, string>> {
  const supabase = await adminClient();
  const { data, error } = await supabase.from("recipe_favorites").select("recipe_id, note");
  if (error) throw new Error(error.message);
  const out: Record<string, string> = {};
  for (const row of data ?? []) {
    const note = (row.note as string | null) ?? "";
    if (note.trim()) out[row.recipe_id as string] = note;
  }
  return out;
}

/**
 * Sparar (eller rensar) anteckningen för ett recept. Om receptet inte är
 * favoritmarkerat ännu markeras det samtidigt, så man kan skriva direkt.
 */
export async function saveFavoriteNoteRow(
  recipeId: string,
  note: string,
): Promise<Record<string, string>> {
  const supabase = await adminClient();
  const text = note.slice(0, 2000);
  const { data: existing, error: readError } = await supabase
    .from("recipe_favorites")
    .select("id")
    .eq("recipe_id", recipeId)
    .maybeSingle();
  if (readError) throw new Error(readError.message);

  if (existing) {
    const { error } = await supabase
      .from("recipe_favorites")
      .update({ note: text })
      .eq("id", existing.id);
    if (error) throw new Error(error.message);
  } else {
    const { error } = await supabase
      .from("recipe_favorites")
      .insert({ recipe_id: recipeId, note: text });
    if (error) throw new Error(error.message);
  }
  return fetchFavoriteNotes();
}
