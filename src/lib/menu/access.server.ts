/**
 * Hushållstillgång – vilka e-postadresser som hör till hushållet.
 *
 * Bara adresser i allowed_emails får komma åt regelverk, generering,
 * veckobrev och mottagare. Menyer, recept och inköpslistor är publika.
 */

import { adminClient } from "./clients.server";

function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

export async function listAllowedEmails() {
  const supabase = await adminClient();
  const { data, error } = await supabase
    .from("allowed_emails")
    .select("id, email, created_at")
    .order("created_at");
  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function addAllowedEmailRow(email: string) {
  const supabase = await adminClient();
  const { error } = await supabase.from("allowed_emails").insert({ email: normalizeEmail(email) });
  // Dubletter är okej – adressen finns ju redan i listan.
  if (error && !error.message.includes("duplicate")) throw new Error(error.message);
  return listAllowedEmails();
}

export async function removeAllowedEmailRow(id: string) {
  const supabase = await adminClient();
  const rows = await listAllowedEmails();
  // Skydd: annars kan hushållet låsa ute sig självt helt.
  if (rows.length <= 1) throw new Error("Minst en adress måste finnas kvar i hushållet.");
  const { error } = await supabase.from("allowed_emails").delete().eq("id", id);
  if (error) throw new Error(error.message);
  return listAllowedEmails();
}

/**
 * Kollar om e-postadressen hör till hushållet.
 * Är listan tom adopteras första inloggade adressen automatiskt (uppstart).
 */
export async function assertHouseholdEmail(email: string | undefined) {
  const normalized = normalizeEmail(email ?? "");
  if (!normalized) throw new Error("Ingen e-postadress hittades på kontot.");
  const rows = await listAllowedEmails();
  if (rows.length === 0) {
    await addAllowedEmailRow(normalized);
    return normalized;
  }
  if (!rows.some((r) => r.email === normalized)) {
    throw new Error("Det här kontot hör inte till hushållet. Be någon lägga till din adress.");
  }
  return normalized;
}
