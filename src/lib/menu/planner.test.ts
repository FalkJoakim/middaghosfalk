import { afterEach, expect, vi, test } from "vitest";
import { DEFAULT_RULES } from "../menu-rules";
import type { Recipe } from "../menu-types";

vi.mock("./source-catalog.server", () => ({
  isCatalogSource: () => true,
  fetchSourceCandidates: async () => [{ title: "Linsgryta", url: "https://www.ica.se/recept/linsgryta/" }],
}));
const { planWeek, pickFavoriteDays } = await import("./planner.server");
const originalFetch = globalThis.fetch;
vi.stubEnv("ANTHROPIC_API_KEY", "test-only");
afterEach(() => { globalThis.fetch = originalFetch; });
const rules = {
  ...DEFAULT_RULES, max_ai_recipes: 3, max_external_recipes: 4, max_favorite_recipes: 1,
  min_vegetarian_per_week: 0, min_low_calorie_per_week: 0, max_same_protein_per_week: 0,
  allowed_sources: [{ name: "ICA", domains: ["ica.se"] }],
};
function recipe(id: string, title: string): Recipe {
  return { id, title, description: "", servings: 4, time_minutes: 30, tags: [],
    ingredients: [{ item: "linser", qty: "2 dl" }], steps: ["Koka", "Servera"],
    source: "egen", protein_source: "linser", protein_grams: 35,
    calories_per_serving: 500, source_url: null, source_name: "Eget recept",
    is_vegetarian: true, is_ai: true, difficulty: "enkel" };
}

test("högst en favorit väljs även om många är hjärtmarkerade", () => {
  expect(pickFavoriteDays([recipe("1", "Linsgryta"), recipe("2", "Bönbiffar"), recipe("3", "Halloumi")], rules)).toHaveLength(1);
});
test("favoriter från närliggande veckor återanvänds inte", () => {
  expect(pickFavoriteDays([recipe("1", "Krämig linsgryta")], rules, ["Kramig linsgryta"])).toHaveLength(0);
});
test("en favorit kan inte kringgå AI-tak noll", () => {
  expect(pickFavoriteDays([recipe("1", "Linsgryta")], { ...rules, max_ai_recipes: 0 })).toHaveLength(0);
});
test("räddningsrundor får inte göra ett fjärde AI-recept när länkar misslyckas", async () => {
  let calls = 0;
  globalThis.fetch = (async () => {
    calls++;
    const days = Array.from({ length: 7 }, (_, day_index) => ({
      ...recipe(`${calls}-${day_index}`, `Rätt ${calls} ${day_index}`), day_index, own_recipe: true,
    }));
    return new Response(JSON.stringify({ content: [{ type: "text", text: JSON.stringify({ days }) }] }));
  }) as typeof fetch;
  await expect(planWeek("", [], rules)).rejects.toThrow("saknas");
  expect(calls).toBe(5);
});
test("AI:n får inte återskapa en oavsiktlig favorit eller nyligen använd rätt", async () => {
  globalThis.fetch = (async () => new Response(JSON.stringify({ content: [{ type: "text", text: JSON.stringify({
    days: [{ ...recipe("1", "Krämig linsgryta"), day_index: 0, own_recipe: true }],
  }) }] }))) as typeof fetch;
  await expect(planWeek("", ["Kramig linsgryta"], { ...rules, dinners_per_week: 1, max_external_recipes: 0 })).rejects.toThrow("saknas");
});