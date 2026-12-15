import { createServerFn } from "@tanstack/react-start";

import { requireHousehold } from "./household-auth";

import type { HouseholdRules } from "./menu-rules";
import {
  addAllowedEmailRow,
  addRecipientRow,
  buildWeek,
  fetchFavoriteIds,
  fetchFavoriteNotes,
  fetchRecipe,
  fetchRecipes,
  fetchRules,
  fetchWeek,
  listAllowedEmails,
  listRecipientsRow,
  removeAllowedEmailRow,
  removeRecipientRow,
  replaceDayRow,
  saveRules,
  swapDaysRow,
  sendNewsletterNow,
  sendTestNewsletter,


  saveFavoriteNoteRow,
  toggleFavoriteRow,
} from "./menu.server";


// --- Skyddat: kräver inloggat hushåll ---

export const getRules = createServerFn({ method: "GET" })
  .middleware([requireHousehold])
  .handler(async () => fetchRules());

export const updateRules = createServerFn({ method: "POST" })
  .middleware([requireHousehold])
  .inputValidator((data: Partial<HouseholdRules>) => data)
  .handler(async ({ data }) => saveRules(data));

export const generateWeek = createServerFn({ method: "POST" })
  .middleware([requireHousehold])
  .inputValidator((data: { weekStart: string; useAi: boolean; preferences: string }) => data)
  .handler(async ({ data }) => buildWeek(data.weekStart, data.useAi, data.preferences));

export const getRecipients = createServerFn({ method: "GET" })
  .middleware([requireHousehold])
  .handler(async () => listRecipientsRow());

export const addRecipient = createServerFn({ method: "POST" })
  .middleware([requireHousehold])
  .inputValidator((data: { email: string }) => data)
  .handler(async ({ data }) => addRecipientRow(data.email.trim().toLowerCase()));

export const removeRecipient = createServerFn({ method: "POST" })
  .middleware([requireHousehold])
  .inputValidator((data: { id: string }) => data)
  .handler(async ({ data }) => removeRecipientRow(data.id));

export const sendNewsletter = createServerFn({ method: "POST" })
  .middleware([requireHousehold])
  .inputValidator((data: { weekStart?: string }) => data)
  .handler(async ({ data }) => sendNewsletterNow(data.weekStart));

export const sendNewsletterTest = createServerFn({ method: "POST" })
  .middleware([requireHousehold])
  .inputValidator((data: { email: string; weekStart?: string }) => data)
  .handler(async ({ data, context }) =>
    sendTestNewsletter(data.email || (context.claims?.["email"] as string) || "", data.weekStart),
  );


// --- Publikt: veckomeny och recept ---

export const getWeek = createServerFn({ method: "GET" })
  .inputValidator((data: { weekStart: string }) => data)
  .handler(async ({ data }) => fetchWeek(data.weekStart));

export const getRecipes = createServerFn({ method: "GET" }).handler(async () => fetchRecipes());

export const getRecipeById = createServerFn({ method: "GET" })
  .inputValidator((data: { id: string }) => data)
  .handler(async ({ data }) => fetchRecipe(data.id));

export const getFavorites = createServerFn({ method: "GET" }).handler(async () =>
  fetchFavoriteIds(),
);

export const getFavoriteNotes = createServerFn({ method: "GET" })
  .middleware([requireHousehold])
  .handler(async () => fetchFavoriteNotes());

export const saveFavoriteNote = createServerFn({ method: "POST" })
  .middleware([requireHousehold])
  .inputValidator((data: { recipeId: string; note: string }) => data)
  .handler(async ({ data }) => saveFavoriteNoteRow(data.recipeId, data.note));

export const toggleFavorite = createServerFn({ method: "POST" })
  .middleware([requireHousehold])
  .inputValidator((data: { recipeId: string }) => data)
  .handler(async ({ data }) => toggleFavoriteRow(data.recipeId));

// --- Hushållets behörighetslista ---

export const getAllowedEmails = createServerFn({ method: "GET" })
  .middleware([requireHousehold])
  .handler(async () => listAllowedEmails());

export const addAllowedEmail = createServerFn({ method: "POST" })
  .middleware([requireHousehold])
  .inputValidator((data: { email: string }) => data)
  .handler(async ({ data }) => addAllowedEmailRow(data.email));

export const removeAllowedEmail = createServerFn({ method: "POST" })
  .middleware([requireHousehold])
  .inputValidator((data: { id: string }) => data)
  .handler(async ({ data }) => removeAllowedEmailRow(data.id));

/** Byter ut en enskild dag i en vecka mot ett nytt förslag. */
export const replaceMenuDay = createServerFn({ method: "POST" })
  .middleware([requireHousehold])
  .inputValidator((data: { weekStart: string; dayIndex: number }) => data)
  .handler(async ({ data }) => replaceDayRow(data.weekStart, data.dayIndex));

/** Byter plats på två dagar i samma vecka (t.ex. måndag ↔ fredag). */
export const swapMenuDays = createServerFn({ method: "POST" })
  .middleware([requireHousehold])
  .inputValidator((data: { weekStart: string; dayA: number; dayB: number }) => data)
  .handler(async ({ data }) => swapDaysRow(data.weekStart, data.dayA, data.dayB));
