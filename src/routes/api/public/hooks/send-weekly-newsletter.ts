/**
 * Veckobrevet, vid den dag och timme hushållet valt i Inställningar → Regelverk.
 *
 * Cron-jobbet anropar rutten varje hel timme. Handlern kör bara när svensk
 * veckodag och timme matchar inställningen, så brevet går ut vid rätt lokal
 * tid året om (även över sommar-/vintertid).
 *
 * Rutinen: planera klart de två kommande veckorna → lås nästkommande vecka →
 * skicka brevet för den låsta versionen.
 */

import { createFileRoute } from "@tanstack/react-router";

/** Svensk lokal tid: veckodag (0 = måndag) och timme. */
function stockholmNow(now: Date): { weekday: number; hour: number } {
  const parts = new Intl.DateTimeFormat("en-GB", {
    weekday: "short",
    hour: "numeric",
    hour12: false,
    timeZone: "Europe/Stockholm",
  }).formatToParts(now);
  const weekdayName = parts.find((p) => p.type === "weekday")?.value ?? "Mon";
  const hour = Number(parts.find((p) => p.type === "hour")?.value ?? "0");
  const index = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(weekdayName);
  return { weekday: index < 0 ? 0 : index, hour };
}

export const Route = createFileRoute("/api/public/hooks/send-weekly-newsletter")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const token = /^Bearer ([^\s,]+)$/.exec(request.headers.get("authorization") ?? "")?.[1];
        const expected = process.env["MENU_CRON_TOKEN"];
        if (!expected) return new Response("Server configuration error", { status: 500 });
        if (token !== expected) return new Response("Unauthorized", { status: 401 });

        const url = new URL(request.url);
        const force = url.searchParams.get("force") === "1";
        const now = new Date();

        const { runSaturdayNewsletter, fetchRules } = await import("@/lib/menu.server");

        if (!force) {
          const rules = await fetchRules();
          const local = stockholmNow(now);
          if (local.weekday !== rules.newsletter_weekday || local.hour !== rules.newsletter_hour) {
            return Response.json({ ok: true, skipped: "wrong_local_time" });
          }
        }

        try {
          const result = await runSaturdayNewsletter(now);
          return Response.json({ ok: true, ...result });
        } catch (error) {
          console.error("Kunde inte skicka veckobrevet:", error);
          return Response.json({ ok: false, error: (error as Error).message }, { status: 500 });
        }
      },
    },
  },
});
