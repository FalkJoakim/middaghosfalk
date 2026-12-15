import { queryOptions } from "@tanstack/react-query";

import {
  getAllowedEmails,
  getFavoriteNotes,
  getFavorites,
  getRecipeById,
  getRecipes,
  getRecipients,
  getRules,
  getWeek,
} from "./menu.functions";


export const weekQuery = (weekStart: string) =>
  queryOptions({
    queryKey: ["week", weekStart],
    queryFn: () => getWeek({ data: { weekStart } }),
  });

export const recipesQuery = () =>
  queryOptions({ queryKey: ["recipes"], queryFn: () => getRecipes() });

export const recipeQuery = (id: string) =>
  queryOptions({ queryKey: ["recipe", id], queryFn: () => getRecipeById({ data: { id } }) });

export const recipientsQuery = () =>
  queryOptions({ queryKey: ["recipients"], queryFn: () => getRecipients() });

export const rulesQuery = () => queryOptions({ queryKey: ["rules"], queryFn: () => getRules() });

export const favoritesQuery = () =>
  queryOptions({ queryKey: ["favorites"], queryFn: () => getFavorites() });

export const favoriteNotesQuery = (enabled = true) =>
  queryOptions({
    queryKey: ["favorite-notes"],
    queryFn: () => getFavoriteNotes(),
    enabled,
  });

export const allowedEmailsQuery = () =>
  queryOptions({ queryKey: ["allowed-emails"], queryFn: () => getAllowedEmails() });
