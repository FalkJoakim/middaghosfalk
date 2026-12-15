import { describe, expect, test } from "vitest";
import { DEFAULT_RULES } from "../menu-rules";
import { assertRecipeCaps, dishKey, remainingRecipeBudgets } from "./selection-policy";

const rules = { ...DEFAULT_RULES, max_ai_recipes: 3, max_external_recipes: 4, max_favorite_recipes: 1 };

describe("hushållets receptmix", () => {
  test("en AI-favorit räknas mot högst tre AI-recept", () => {
    expect(remainingRecipeBudgets(rules, 1, 0).ai).toBe(2);
    expect(() => assertRecipeCaps(rules, 4, 3)).toThrow();
  });
  test("en länkad favorit räknas mot högst fyra källrecept", () => {
    expect(remainingRecipeBudgets(rules, 0, 1).external).toBe(3);
    expect(() => assertRecipeCaps(rules, 2, 5)).toThrow();
  });
  test("tre AI och fyra externa accepteras", () => {
    expect(() => assertRecipeCaps(rules, 3, 4)).not.toThrow();
  });
  test("å ä ö och skiljetecken får inte kringgå återanvändningskontrollen", () => {
    expect(dishKey("Krämig linslasagne – med keso")).toBe(dishKey("Kramig linslasagne med keso"));
    expect(dishKey("Kycklinggryta")).not.toBe(dishKey("Linsgryta"));
  });
});