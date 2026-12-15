/**
 * Hämtning av veckomenyer och recept ur databasen.
 *
 * Dessa används av både publika sidor (startsidan, receptbanken) och av
 * genereringen, så de går via den publika klienten – RLS släpper igenom
 * det som får visas.
 */

import type { Recipe, WeekMenu } from "../menu-types";
import { RECIPE_COLUMNS } from "../menu-types";
import { isWeekendDay } from "../menu-rules";
import { publicClient } from "./clients.server";
import { fetchRules } from "./rules-db.server";

/** ISO-veckonummer för ett datum (svensk standard: veckan som innehåller torsdagen). */
export function isoWeek(dateStr: string): { week: number; year: number } {
  const d = new Date(dateStr + "T00:00:00Z");
  const target = new Date(d);
  target.setUTCDate(target.getUTCDate() + 3);
  const year = target.getUTCFullYear();
  const firstThursday = new Date(Date.UTC(year, 0, 4));
  firstThursday.setUTCDate(firstThursday.getUTCDate() + 3 - ((firstThursday.getUTCDay() + 6) % 7));
  const week = 1 + Math.round((target.getTime() - firstThursday.getTime()) / (7 * 24 * 3600 * 1000));
  return { week, year };
}

/** Hämtar en veckomeny med alla dagars recept. Null om veckan inte är planerad. */
export async function fetchWeek(weekStart: string): Promise<WeekMenu | null> {
  const supabase = publicClient();
  const rules = await fetchRules();
  const { data: menu, error } = await supabase
    .from("weekly_menus")
    .select("id, week_start, week_number, year, note, status, locked_at, newsletter_sent_at")
    .eq("week_start", weekStart)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!menu) return null;

  const { data: items, error: itemsError } = await supabase
    .from("menu_items")
    .select(`day_index, is_weekend, recipes(${RECIPE_COLUMNS})`)
    .eq("menu_id", menu.id)
    .order("day_index");
  if (itemsError) throw new Error(itemsError.message);

  return {
    ...menu,
    // Låsning kan stängas av i regelverket – då behandlas alla veckor som utkast.
    status: menu.status === "locked" && rules.lock_weeks !== false ? "locked" : "draft",
    days: (items ?? [])
      .filter((i) => i.recipes)
      .map((i) => ({
        day_index: i.day_index,
        is_weekend: i.is_weekend ?? isWeekendDay(i.day_index, rules),
        recipe: i.recipes as unknown as Recipe,
      })),
  };
}

export async function fetchRecipes(): Promise<Recipe[]> {
  const supabase = publicClient();
  const { data, error } = await supabase
    .from("recipes")
    .select(RECIPE_COLUMNS)
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []) as unknown as Recipe[];
}

/** Actual planned meals, not recipe creation order, determine recent use. */
export async function fetchRecentMealTitles(weekStart: string): Promise<string[]> {
  const start = new Date(`${weekStart}T00:00:00Z`);
  start.setUTCDate(start.getUTCDate() - 28);
  const end = new Date(`${weekStart}T00:00:00Z`);
  end.setUTCDate(end.getUTCDate() + 14);
  const { data, error } = await publicClient().from("weekly_menus")
    .select("menu_items(recipes(title))")
    .gte("week_start", start.toISOString().slice(0, 10))
    .lte("week_start", end.toISOString().slice(0, 10))
    .neq("week_start", weekStart);
  if (error) throw new Error(error.message);
  const weeks = (data ?? []) as unknown as {
    menu_items: { recipes: { title: string } | { title: string }[] | null }[];
  }[];
  return weeks.flatMap((week) => week.menu_items.flatMap((item) => {
    const recipes = Array.isArray(item.recipes) ? item.recipes : item.recipes ? [item.recipes] : [];
    return recipes.map((recipe) => recipe.title);
  }));
}

export async function fetchRecipe(id: string): Promise<Recipe | null> {
  const supabase = publicClient();
  const { data, error } = await supabase
    .from("recipes")
    .select(RECIPE_COLUMNS)
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return (data as unknown as Recipe) ?? null;
}
