import type { HouseholdRules } from "../menu-rules";

/** Treat spelling and punctuation variants as the same dish. */
export function dishKey(title: string): string {
  return title.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ").trim();
}

export function remainingRecipeBudgets(
  rules: HouseholdRules,
  aiAlready: number,
  externalAlready: number,
) {
  return {
    ai: Math.max(0, rules.max_ai_recipes - aiAlready),
    external: Math.max(0, rules.max_external_recipes - externalAlready),
  };
}

export function assertRecipeCaps(rules: HouseholdRules, ai: number, external: number) {
  if (ai > rules.max_ai_recipes || external > rules.max_external_recipes) {
    throw new Error(`Receptmixen överskrider regelverket: ${ai} AI-recept (högst ${rules.max_ai_recipes}) och ${external} källrecept (högst ${rules.max_external_recipes}). Den befintliga menyn har inte ändrats.`);
  }
}