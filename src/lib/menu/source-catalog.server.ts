/**
 * Källkatalog – hämtar RIKTIGA receptlänkar från de godkända källorna.
 *
 * Varför: AI:n kan inte veta vilka url:er som faktiskt finns på t.ex. ICA,
 * så när den fick hitta på länkar själv blev nästan alla underkända vid
 * verifieringen och veckan fylldes med AI-recept trots maxtaket. I stället
 * hämtar vi riktiga länkar här och låter AI:n bara välja bland dem.
 *
 * Strategier per sajt:
 *   - WordPress-sajter (Tasteline, Zeinas Kitchen, Bara en kaka till):
 *     deras öppna sök-API (/wp-json/wp/v2/search) ger titel + url direkt.
 *   - ICA: kategorisidor som /recept/kyckling/ listar receptlänkar i HTML.
 *   - Köket.se och recept.nu: kategorisidor (t.ex. typ-av-maltid/vardagsmiddag)
 *     listar receptlänkar i rotslugs.
 *   - Coop: sidan byggs helt i webbläsaren och kan inte läsas automatiskt,
 *     så källan markeras som ej sökbar och tas bort ur källrotationen.
 */

import type { AllowedSource } from "../menu-rules";

export type SourceCandidate = { url: string; title: string };

const UA = { "User-Agent": "Mozilla/5.0 (compatible; Veckomenyn/1.0)" };
const TIMEOUT_MS = 8000;

async function fetchText(url: string): Promise<string | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, { redirect: "follow", signal: controller.signal, headers: UA });
    if (!res.ok) return null;
    return await res.text();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** Avkodar de vanligaste HTML-entiteterna i titlar från sök-API:er. */
function decodeEntities(text: string): string {
  return text
    .replace(/&#8211;/g, "–")
    .replace(/&#8217;|&#x2019;/g, "’")
    .replace(/&#038;|&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)));
}

/** Gör om en url-slug till en läsbar ungefärlig titel. */
function titleFromSlug(url: string): string {
  const slug = url.replace(/\/$/, "").split("/").pop() ?? "";
  const words = slug.replace(/-\d+$/, "").split("-").filter(Boolean);
  const title = words.join(" ");
  return title.charAt(0).toUpperCase() + title.slice(1);
}

/** Plockar ut ankartexten för en länk om den finns i HTML:en, annars slug-titeln. */
function anchorTitle(html: string, href: string): string {
  const escaped = href.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const m = html.match(new RegExp(`<a[^>]+href="${escaped}"[^>]*>([\\s\\S]*?)</a>`, "i"));
  if (m?.[1]) {
    const text = decodeEntities(m[1].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim());
    if (text.length >= 6) return text;
  }
  return titleFromSlug(href);
}

/** WordPress-sajter: öppet sök-API som returnerar riktiga titlar och url:er. */
async function searchWordPress(baseUrl: string, query: string): Promise<SourceCandidate[]> {
  const json = await fetchText(
    `${baseUrl}/wp-json/wp/v2/search?search=${encodeURIComponent(query)}&per_page=15`,
  );
  if (!json) return [];
  try {
    const rows = JSON.parse(json) as { url?: string; title?: string }[];
    return rows
      .filter((r) => r.url && r.title)
      .map((r) => ({ url: r.url!, title: decodeEntities(r.title!) }));
  } catch {
    return [];
  }
}

/** ICA: kategorisidan /recept/<ord>/ listar receptlänkar som /recept/slug-123456. */
async function searchIca(query: string): Promise<SourceCandidate[]> {
  const html = await fetchText(`https://www.ica.se/recept/${encodeURIComponent(query)}/`);
  if (!html) return [];
  // ICA blandar relativa (/recept/slug-123) och absoluta länkar i HTML:en.
  const hrefs = [...new Set(
    [...html.matchAll(/href="(?:https:\/\/www\.ica\.se)?(\/recept\/[a-z0-9-]+-\d+\/?)"/gi)].map((m) => m[1]!),
  )];
  return hrefs.slice(0, 20).map((href) => ({
    url: `https://www.ica.se${href}`,
    title: anchorTitle(html, href),
  }));
}

/**
 * Köket.se och recept.nu: recept ligger som slugs i roten. Vi skrapar
 * kategorisidor – ingrediens-sidor när sökordet är en ingrediens, annars
 * vardagsmiddag-samlingen.
 */
async function searchRootSlugSite(
  baseUrl: string,
  categoryPaths: (query: string) => string[],
  query: string,
): Promise<SourceCandidate[]> {
  const out = new Map<string, string>();
  for (const path of categoryPaths(query)) {
    const html = await fetchText(`${baseUrl}${path}`);
    if (!html) continue;
    const hrefs = [...new Set(
      [...html.matchAll(/href="(\/[a-z0-9][a-z0-9-]{10,})"/g)]
        .map((m) => m[1]!)
        .filter((h) => !h.startsWith("/mat/") && !h.startsWith("/recept") && !h.includes("#")),
    )];
    for (const href of hrefs.slice(0, 15)) {
      if (!out.has(href)) out.set(href, anchorTitle(html, href));
    }
    if (out.size >= 10) break;
  }
  return [...out.entries()].map(([href, title]) => ({ url: `${baseUrl}${href}`, title }));
}

/**
 * Coop: sidorna byggs i webbläsaren, men deras öppna receptsitemap
 * (/recept/sitemap.xml, ~9 000 recept) listar alla riktiga url:er.
 * Vi hämtar den en gång per körning och filtrerar på sökordet i sluggen.
 */
let coopSitemap: Promise<string[]> | null = null;
function coopUrls(): Promise<string[]> {
  if (!coopSitemap) {
    coopSitemap = (async () => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 15000);
      try {
        const res = await fetch("https://www.coop.se/recept/sitemap.xml", {
          signal: controller.signal,
          headers: UA,
        });
        if (!res.ok) return [];
        const xml = await res.text();
        return [...xml.matchAll(/<loc>(https:\/\/www\.coop\.se\/recept\/[a-z0-9-]+\/)<\/loc>/g)].map(
          (m) => m[1]!,
        );
      } catch {
        return [];
      } finally {
        clearTimeout(timer);
      }
    })();
    void coopSitemap.then((list) => {
      if (list.length === 0) coopSitemap = null; // försök igen nästa gång
    });
  }
  return coopSitemap;
}

const COOP_STEMS: Record<string, string> = {
  vegetarisk: "vegetar",
  nötkött: "not",
  fläsk: "flask",
  bönor: "bon",
};

async function searchCoop(query: string): Promise<SourceCandidate[]> {
  const urls = await coopUrls();
  const stem = COOP_STEMS[query] ?? query.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const hits = urls.filter((u) => u.slice(26).includes(stem));
  return hits
    .sort(() => Math.random() - 0.5)
    .slice(0, 15)
    .map((url) => ({ url, title: titleFromSlug(url) }));
}

/** Sökord som ger bra middagsträffar – väljs slumpmässigt per körning. */
const QUERY_POOL = [
  "kyckling", "lax", "torsk", "fisk", "nötkött", "fläsk", "falukorv",
  "vegetarisk", "pasta", "gryta", "linser", "bönor", "halloumi", "lamm",
];

function hostOf(source: AllowedSource): string | null {
  const domain = source.domains[0];
  if (!domain) return null;
  return domain.replace(/^www\./, "");
}

/** Sant om källan kan ge oss riktiga länkar automatiskt. */
export function isCatalogSource(source: AllowedSource): boolean {
  const host = hostOf(source);
  return host === "tasteline.com"
    || host === "zeinaskitchen.se"
    || host === "baraenkakatill.se"
    || host === "ica.se"
    || host === "koket.se"
    || host === "recept.nu"
    || host === "coop.se";
}

/**
 * Hämtar ett gäng riktiga receptlänkar för en källa. Misslyckas en sajt
 * helt returneras en tom lista – planeraren roterar då vidare till nästa källa.
 */
export async function fetchSourceCandidates(source: AllowedSource): Promise<SourceCandidate[]> {
  const host = hostOf(source);
  if (!host) return [];
  const queries = [...QUERY_POOL].sort(() => Math.random() - 0.5).slice(0, 3);

  const perQuery = await Promise.all(
    queries.map(async (query) => {
      try {
        if (host === "tasteline.com") return await searchWordPress("https://www.tasteline.com", query);
        if (host === "zeinaskitchen.se") return await searchWordPress("https://zeinaskitchen.se", query);
        if (host === "baraenkakatill.se") return await searchWordPress("https://baraenkakatill.se", query);
        if (host === "ica.se") return await searchIca(query);
        if (host === "coop.se") return await searchCoop(query);
        if (host === "koket.se") {
          return await searchRootSlugSite(
            "https://www.koket.se",
            (q) => [`/mat/ingredienser/${encodeURIComponent(q)}`, "/mat/typ-av-maltid/vardagsmiddag"],
            query,
          );
        }
        if (host === "recept.nu") {
          return await searchRootSlugSite(
            "https://www.recept.nu",
            (q) => [`/mat/ingredienser/${encodeURIComponent(q)}`, "/mat/typ-av-maltid/vardagsmiddag"],
            query,
          );
        }
        return [];
      } catch {
        return [];
      }
    }),
  );

  // Slå ihop, rensa dubbletter per url och blanda.
  const seen = new Set<string>();
  const all: SourceCandidate[] = [];
  for (const list of perQuery) {
    for (const c of list) {
      if (seen.has(c.url)) continue;
      seen.add(c.url);
      all.push(c);
    }
  }
  return all.sort(() => Math.random() - 0.5);
}
