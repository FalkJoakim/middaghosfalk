/**
 * Veckobrevet: mottagarlista och utskick via Resend.
 *
 * - Mottagarna (email_recipients) administreras under Inställningar.
 * - sendNewsletterNow skickar veckans brev till alla aktiva mottagare.
 * - sendTestNewsletter skickar en granskningskopia till en adress.
 * - Själva brevets utseende byggs i src/lib/newsletter.ts.
 */

import { mondayOf } from "../menu-types";
import { newsletterSubject, renderNewsletterHtml } from "../newsletter";
import { sendEmail, newsletterAllowed } from "../email/resend.server";
import { adminClient, siteUrl } from "./clients.server";
import { fetchWeek } from "./weeks.server";

/* ------------------------------------------------------------------ */
/* Mottagare                                                           */
/* ------------------------------------------------------------------ */

export async function listRecipientsRow() {
  const supabase = await adminClient();
  const { data, error } = await supabase
    .from("email_recipients")
    .select("id, email, active, last_sent_at")
    .order("created_at");
  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function addRecipientRow(email: string) {
  const supabase = await adminClient();
  const { error } = await supabase.from("email_recipients").insert({ email });
  // Dubletter är okej – adressen finns ju redan i listan.
  if (error && !error.message.includes("duplicate")) throw new Error(error.message);
  return listRecipientsRow();
}

export async function removeRecipientRow(id: string) {
  const supabase = await adminClient();
  const { error } = await supabase.from("email_recipients").delete().eq("id", id);
  if (error) throw new Error(error.message);
  return listRecipientsRow();
}

/* ------------------------------------------------------------------ */
/* Utskick                                                             */
/* ------------------------------------------------------------------ */

export type SendResult = {
  sent: number;
  total: number;
  /** Orsak till att inget skickades, när inget skickades. */
  skipped: string | null;
};

function fromAddress(): string {
  const email = process.env["NEWSLETTER_FROM_EMAIL"] ?? "veckomeny@falk.pm";
  const name = process.env["NEWSLETTER_FROM_NAME"] ?? "Veckomenyn";
  return `${name} <${email}>`;
}

/** Skickar ett veckobrev till en mottagare via Resend. Fel kastas. */
async function sendOneNewsletter(
  to: string,
  subject: string,
  html: string,
  weekStart: string,
): Promise<boolean> {
  await sendEmail({
    to,
    from: fromAddress(),
    subject,
    html,
    text: "Se veckans meny på hemsidan.",
    // Unik nyckel per utskick så att ett nytt brev för samma vecka går att skicka.
    idempotencyKey: `veckobrev-${weekStart}-${to}-${Date.now()}`,
  });
  return true;
}

/** Skickar veckobrevet för en vecka till alla aktiva mottagare. */
export async function sendNewsletterNow(weekStartOverride?: string): Promise<SendResult> {
  const weekStart = weekStartOverride ?? mondayOf(new Date());
  const menu = await fetchWeek(weekStart);
  if (!menu || !menu.days || menu.days.length === 0) {
    return {
      sent: 0,
      total: 0,
      skipped: "Det finns ingen meny för veckan ännu. Generera en först.",
    };
  }

  const supabase = await adminClient();
  const { data: recipients, error } = await supabase
    .from("email_recipients")
    .select("id, email")
    .eq("active", true);
  if (error) throw new Error(error.message);
  if (!recipients || recipients.length === 0) {
    return { sent: 0, total: 0, skipped: "Det finns inga aktiva mottagare." };
  }

  const subject = newsletterSubject(menu);
  const html = renderNewsletterHtml(menu, siteUrl());
  let sent = 0;
  const sentIds: string[] = [];
  for (const recipient of recipients) {
    // Spärr under parallellkörning – se newsletterAllowed.
    if (!newsletterAllowed(recipient.email)) continue;
    const ok = await sendOneNewsletter(recipient.email, subject, html, weekStart);
    if (ok) {
      sent += 1;
      sentIds.push(recipient.id);
    }
  }
  if (sentIds.length === 0) {
    return {
      sent: 0,
      total: recipients.length,
      skipped: "Utskicket är spärrat (NEWSLETTER_ENABLED är inte \"true\").",
    };
  }

  const now = new Date().toISOString();
  await supabase
    .from("email_recipients")
    .update({ last_sent_at: now })
    .in("id", sentIds);

  return { sent, total: recipients.length, skipped: null };
}

/** Skickar en testkopia av veckobrevet så layouten kan granskas först. */
export async function sendTestNewsletter(
  email: string,
  weekStartOverride?: string,
): Promise<SendResult> {
  const to = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) {
    return { sent: 0, total: 0, skipped: "Ogiltig e-postadress." };
  }

  const weekStart = weekStartOverride ?? mondayOf(new Date());
  const menu = await fetchWeek(weekStart);
  if (!menu || !menu.days || menu.days.length === 0) {
    return {
      sent: 0,
      total: 0,
      skipped: "Det finns ingen meny för veckan ännu. Generera en först.",
    };
  }

  const ok = await sendOneNewsletter(
    to,
    `[TEST] ${newsletterSubject(menu)}`,
    renderNewsletterHtml(menu, siteUrl()),
    `test-${weekStart}-${Date.now()}`,
  );

  return ok
    ? { sent: 1, total: 1, skipped: null }
    : { sent: 0, total: 1, skipped: "Mottagaren är avregistrerad eller spärrad." };
}
