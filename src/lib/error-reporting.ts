/** Loggar fel från React-felgränsen. Byt mot t.ex. Sentry om det behövs. */
export function reportError(error: unknown, context: Record<string, unknown> = {}) {
  if (typeof window === "undefined") return;
  console.error("[Middag hos Falk]", error, { route: window.location.pathname, ...context });
}
