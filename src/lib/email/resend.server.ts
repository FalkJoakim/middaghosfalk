/**
 * Utskick via Resend (ersätter Lovables hanterade mejl-API).
 * Server-only: läser RESEND_API_KEY. Importera aldrig från klientkod.
 */

export class EmailSendError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: string,
  ) {
    super(message);
    this.name = "EmailSendError";
  }
}

export type EmailMessage = {
  to: string;
  from: string;
  subject: string;
  html: string;
  text?: string | undefined;
  replyTo?: string | undefined;
  /** Resend ignorerar dubbletter med samma nyckel inom 24 timmar. */
  idempotencyKey?: string | undefined;
};

export async function sendEmail(message: EmailMessage): Promise<{ id: string }> {
  const apiKey = process.env["RESEND_API_KEY"];
  if (!apiKey) throw new Error("RESEND_API_KEY är inte konfigurerad");

  const headers: Record<string, string> = {
    Authorization: `Bearer ${apiKey}`,
    "Content-Type": "application/json",
  };
  if (message.idempotencyKey) headers["Idempotency-Key"] = message.idempotencyKey;

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers,
    body: JSON.stringify({
      from: message.from,
      to: [message.to],
      subject: message.subject,
      html: message.html,
      ...(message.text ? { text: message.text } : {}),
      ...(message.replyTo ? { reply_to: message.replyTo } : {}),
    }),
  });

  if (!response.ok) {
    let code: string | undefined;
    let detail = "";
    try {
      const body = (await response.json()) as { name?: string; message?: string };
      code = body.name;
      detail = body.message ?? "";
    } catch {
      detail = await response.text().catch(() => "");
    }
    throw new EmailSendError(`Resend svarade ${response.status}: ${detail}`, response.status, code);
  }

  return (await response.json()) as { id: string };
}

/**
 * Spärr för parallellkörning: om NEWSLETTER_ENABLED inte är "true" går brev
 * bara till adresserna i NEWSLETTER_TEST_RECIPIENTS (kommaseparerad lista).
 * Standardläget är alltså avstängt, så klonen kan aldrig skicka ett andra
 * veckobrev till hela familjen av misstag.
 */
export function newsletterAllowed(to: string): boolean {
  if (process.env["NEWSLETTER_ENABLED"] === "true") return true;
  const allow = (process.env["NEWSLETTER_TEST_RECIPIENTS"] ?? "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  return allow.includes(to.trim().toLowerCase());
}
