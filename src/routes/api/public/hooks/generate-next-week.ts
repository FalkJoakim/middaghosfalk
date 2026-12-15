/**
 * Nattlig planering inför lördagsbrevet.
 *
 * Ser till att de två nästkommande kalenderveckorna är planerade enligt
 * gällande regelverk. Låsta veckor rörs aldrig; en utkastvecka byggs om
 * om regelverket ändrats sedan den skapades.
 */

import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/public/hooks/generate-next-week")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        // Endast cron-jobbet (med hushållets hemliga nyckel) får trigga generering.
        const token = /^Bearer ([^\s,]+)$/.exec(request.headers.get("authorization") ?? "")?.[1];
        const expected = process.env["MENU_CRON_TOKEN"];
        if (!expected) return new Response("Server configuration error", { status: 500 });
        if (token !== expected) return new Response("Unauthorized", { status: 401 });

        const { ensureUpcomingWeeks } = await import("@/lib/menu.server");

        try {
          const planning = await ensureUpcomingWeeks();
          return Response.json({ ok: true, planning });
        } catch (error) {
          console.error("Kunde inte planera kommande veckor:", error);
          return Response.json({ ok: false, error: (error as Error).message }, { status: 500 });
        }
      },
    },
  },
});
