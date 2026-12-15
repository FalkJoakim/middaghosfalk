/**
 * Skapande och ändring av veckomenyer.
 *
 * - buildWeek: genererar en hel ny vecka (anropas från Inställningar) och
 *   ersätter eventuell befintlig meny för samma veckostart.
 * - replaceDayRow: byter ut en enda dag ("Detta låter inte gott"-knappen).
 *   Resten av veckan ligger kvar och räknas in i reglerna (veg/fisk/källor)
 *   så att den nya dagen passar in i helheten.
 */

import type { WeekMenu } from "../menu-types";
import { isFishDish, isLowCalorie, isWeekendDay, proteinGroup, sourceNameForUrl } from "../menu-rules";
import { adminClient } from "./clients.server";
import { fetchFavoriteRecipes } from "./favorites.server";
import { pickFavoriteDays, planWeek, sourceRotation, type PlannedDay } from "./planner.server";
import { fetchRules, rulesFingerprint } from "./rules-db.server";
import { fetchRecentMealTitles, fetchWeek, isoWeek } from "./weeks.server";

/** Den databasrad ett planerat recept mappas till. */
function recipeInsertRow(day: PlannedDay, rules: Awaited<ReturnType<typeof fetchRules>>) {
  return {
    title: day.title,
    description: day.description,
    servings: day.servings,
    time_minutes: day.time_minutes,
    tags: day.tags,
    ingredients: day.ingredients,
    steps: day.steps,
    source: day.own_recipe ? "egen" : "extern",
    is_ai: day.own_recipe,
    protein_source: day.protein_source,
    protein_grams: day.protein_grams,
    calories_per_serving: day.calories_per_serving,
    source_url: day.source_url,
    source_name: day.source_url
      ? (sourceNameForUrl(day.source_url, rules) ?? "Extern")
      : "Eget recept",
    is_vegetarian: day.is_vegetarian,
    difficulty: day.difficulty,
  };
}

/**
 * Byter plats på två dagar i samma vecka ("måndagens rätt passar bättre på
 * fredag"). Recepten följer med dagarna, inget genereras om. Helgmarkeringen
 * (is_weekend) ligger kvar på dagen – den beskriver dagen, inte rätten.
 */
export async function swapDaysRow(
  weekStart: string,
  dayA: number,
  dayB: number,
): Promise<WeekMenu> {
  if (dayA === dayB) throw new Error("Välj en annan dag att byta med.");
  const supabase = await adminClient();

  const menu = await fetchWeek(weekStart);
  if (!menu) throw new Error("Det finns ingen meny för den veckan.");
  if (menu.status === "locked") {
    throw new Error("Veckan är låst sedan veckobrevet skickades och kan inte ändras.");
  }
  const a = menu.days.find((d) => d.day_index === dayA);
  const b = menu.days.find((d) => d.day_index === dayB);
  if (!a || !b) throw new Error("Dagen finns inte i menyn.");

  const { error: errorA } = await supabase
    .from("menu_items")
    .update({ recipe_id: b.recipe.id })
    .eq("menu_id", menu.id)
    .eq("day_index", dayA);
  if (errorA) throw new Error(errorA.message);

  const { error: errorB } = await supabase
    .from("menu_items")
    .update({ recipe_id: a.recipe.id })
    .eq("menu_id", menu.id)
    .eq("day_index", dayB);
  if (errorB) throw new Error(errorB.message);

  return (await fetchWeek(weekStart))!;
}

/** Byter ut en enda dag i en befintlig vecka mot ett nytt förslag. */
export async function replaceDayRow(weekStart: string, dayIndex: number): Promise<WeekMenu> {
  const supabase = await adminClient();
  const rules = await fetchRules();

  const menu = await fetchWeek(weekStart);
  if (!menu) throw new Error("Det finns ingen meny för den veckan.");
  if (menu.status === "locked") {
    throw new Error("Veckan är låst sedan veckobrevet skickades och kan inte ändras.");
  }
  const current = menu.days.find((d) => d.day_index === dayIndex);
  if (!current) throw new Error("Dagen finns inte i menyn.");

  // Resten av veckan behålls – dess dagar är "reserverade" för planeraren,
  // som då bara fyller i den enda luckan men ändå räknar på hela veckans regler.
  const keep = menu.days.filter((d) => d.day_index !== dayIndex);
  const reserved = keep.map((d) => d.day_index);
  const vegAlready = keep.filter((d) => d.recipe.is_vegetarian).length;
  // AI-recept som redan ligger kvar i veckan räknas av mot maxtaket. Är taket
  // redan fullt måste den nya dagen bli ett länkat recept.
  const aiAlready = keep.filter((d) => !d.recipe.source_url).length;
  const wantExternal =
    Boolean(current.recipe.source_url) || aiAlready >= Math.max(0, rules.max_ai_recipes);

  const recentTitles = await fetchRecentMealTitles(weekStart);
  const favorites = await fetchFavoriteRecipes();
  const reservedProteinGroups = Object.fromEntries(
    keep.map((d) => [d.day_index, proteinGroup(d.recipe)]),
  );
  const [day] = await planWeek(
    menu.note ?? "",
    [
      current.recipe.title,
      ...keep.map((d) => d.recipe.title),
      ...recentTitles,
      ...favorites.map((r) => r.title),
    ],
    rules,
    reserved,
    vegAlready,
    wantExternal ? 1 : 0,
    await sourceRotation(rules),
    keep.filter((d) => !d.recipe.is_vegetarian && isFishDish(d.recipe)).length,
    keep.map((d) => proteinGroup(d.recipe)),
    reservedProteinGroups,
    keep.filter((d) => isLowCalorie(d.recipe, rules)).length,
    aiAlready,
    keep.filter((d) => Boolean(d.recipe.source_url)).length,
  );
  if (!day) throw new Error("Kunde inte ta fram ett nytt förslag. Försök igen.");

  const { data: saved, error: saveError } = await supabase
    .from("recipes")
    .insert(recipeInsertRow(day, rules))
    .select("id")
    .single();
  if (saveError) throw new Error(saveError.message);

  const { error: updateError } = await supabase
    .from("menu_items")
    .update({ recipe_id: saved!.id })
    .eq("menu_id", menu.id)
    .eq("day_index", dayIndex);
  if (updateError) throw new Error(updateError.message);

  return (await fetchWeek(weekStart))!;
}

/** Genererar en helt ny veckomeny och sparar den (ersätter ev. befintlig). */
export async function buildWeek(weekStart: string, _useAi: boolean, preferences: string) {
  const supabase = await adminClient();

  // En låst vecka (den som veckobrevet redan bygger på) får aldrig skrivas om.
  const { data: existingWeek, error: existingWeekError } = await supabase
    .from("weekly_menus")
    .select("status")
    .eq("week_start", weekStart)
    .maybeSingle();
  if (existingWeekError) throw new Error(existingWeekError.message);
  if (existingWeek?.status === "locked" && (await fetchRules()).lock_weeks !== false) {
    throw new Error("Veckan är låst sedan veckobrevet skickades och kan inte genereras om.");
  }

  const recentTitles = await fetchRecentMealTitles(weekStart);
  const rules = await fetchRules();

  // Hushållets favoriter får återkomma: ett antal dagar bokas i förväg till
  // hjärtmarkerade rätter enligt regelverket (favorite_days_per_week).
  const favorites = await fetchFavoriteRecipes();
  const favoriteDays = pickFavoriteDays(favorites, rules, recentTitles);

  const reservedProteinGroups = Object.fromEntries(
    favoriteDays.map((f) => [f.slot, proteinGroup(f.recipe)]),
  );
  const plan = await planWeek(
    preferences,
    [...favorites.map((f) => f.title), ...recentTitles],
    rules,
    favoriteDays.map((f) => f.slot),
    favoriteDays.filter((f) => f.recipe.is_vegetarian).length,
    undefined,
    await sourceRotation(rules),
    favoriteDays.filter((f) => !f.recipe.is_vegetarian && isFishDish(f.recipe)).length,
    favoriteDays.map((f) => proteinGroup(f.recipe)),
    reservedProteinGroups,
    favoriteDays.filter((f) => isLowCalorie(f.recipe, rules)).length,
    // Favoritdagar som är AI-recept räknas av mot veckans AI-tak.
    favoriteDays.filter((f) => !f.recipe.source_url).length,
    favoriteDays.filter((f) => Boolean(f.recipe.source_url)).length,
  );

  const { data: savedRecipes, error: saveError } = await supabase
    .from("recipes")
    .insert(plan.map((d) => recipeInsertRow(d, rules)))
    .select("id, title");
  if (saveError) throw new Error(saveError.message);

  const { week, year } = isoWeek(weekStart);

  await supabase.from("weekly_menus").delete().eq("week_start", weekStart);
  const { data: menu, error } = await supabase
    .from("weekly_menus")
    .insert({
      week_start: weekStart,
      week_number: week,
      year,
      note: preferences || null,
      status: "draft",
      rules_fingerprint: await rulesFingerprint(rules),
    })
    .select("id")
    .single();
  if (error) throw new Error(error.message);

  // Koppla dagarna till recepten: AI-genererade dagar + bokade favoritdagar.
  const { error: itemsError } = await supabase.from("menu_items").insert([
    ...plan.map((d, index) => ({
      menu_id: menu.id,
      day_index: d.day_index,
      recipe_id: savedRecipes![index]!.id,
      is_weekend: isWeekendDay(d.day_index, rules),
    })),
    ...favoriteDays.map((f) => ({
      menu_id: menu.id,
      day_index: f.slot,
      recipe_id: f.recipe.id,
      is_weekend: isWeekendDay(f.slot, rules),
    })),
  ]);
  if (itemsError) throw new Error(itemsError.message);

  return (await fetchWeek(weekStart))!;
}
