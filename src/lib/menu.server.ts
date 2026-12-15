/**
 * Samlingsfil för all serverlogik kring menyer.
 *
 * Tidigare låg allt i den här filen; nu är det uppdelat i moduler för
 * läsbarhet. Alla exports ligger kvar här så att befintliga imports
 * (`from "./menu.server"`) fungerar precis som förut.
 *
 *  - clients.server.ts    – databasklienter och sajtens bas-url
 *  - rules-db.server.ts   – läsa/spara hushållsregler
 *  - weeks.server.ts      – läsa veckomenyer och recept
 *  - planner.server.ts    – AI-generering + regelkontroll + länkverifiering
 *  - week-build.server.ts – bygga ny vecka / byta ut en dag
 *  - schedule.server.ts   – veckorytm: planera två veckor, låsa och skicka
 *  - favorites.server.ts  – hjärtmarkerade recept
 *  - newsletter.server.ts – mottagarlista och mejlutskick
 *  - access.server.ts     – hushållstillgång (allowed_emails)
 */

export { adminClient, publicClient, siteUrl } from "./menu/clients.server";
export { fetchRules, saveRules } from "./menu/rules-db.server";
export { fetchRecipe, fetchRecipes, fetchWeek, isoWeek } from "./menu/weeks.server";
export {
  fetchFavoriteIds,
  fetchFavoriteNotes,
  fetchFavoriteRecipes,
  saveFavoriteNoteRow,
  toggleFavoriteRow,
} from "./menu/favorites.server";
export { buildWeek, replaceDayRow, swapDaysRow } from "./menu/week-build.server";
export {
  ensureUpcomingWeeks,
  isWeekLocked,
  lockWeek,
  runSaturdayNewsletter,
} from "./menu/schedule.server";
export {
  addRecipientRow,
  listRecipientsRow,
  removeRecipientRow,
  sendNewsletterNow,
  sendTestNewsletter,
  type SendResult,
} from "./menu/newsletter.server";
export {
  addAllowedEmailRow,
  assertHouseholdEmail,
  listAllowedEmails,
  removeAllowedEmailRow,
} from "./menu/access.server";
