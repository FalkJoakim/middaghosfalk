import { createMiddleware } from "@tanstack/react-start";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/**
 * Kräver både inloggning och att kontots e-post finns i hushållets lista.
 * Är listan tom adopteras första inloggade adressen (uppstart).
 */
export const requireHousehold = createMiddleware({ type: "function" })
  .middleware([requireSupabaseAuth])
  .server(async ({ next, context }) => {
    const { assertHouseholdEmail } = await import("./menu.server");
    const email = (context.claims as { email?: string }).email;
    const householdEmail = await assertHouseholdEmail(email);
    return next({ context: { householdEmail } });
  });
