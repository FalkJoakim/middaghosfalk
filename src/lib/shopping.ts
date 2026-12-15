import type { WeekMenu } from "./menu-types";

export type ShoppingLine = { item: string; quantities: string[] };
export type ShoppingGroup = { category: string; lines: ShoppingLine[] };

/**
 * Kategorierna följer gångordningen i en typisk ICA-butik.
 * Ordningen i listan är också den ordning avdelningarna visas i.
 */
const CATEGORY_RULES: { name: string; match: RegExp }[] = [
  {
    name: "Frukt & grönt",
    match:
      /lök|vitlök|purjo|morot|palsternack|rotselleri|potatis|spenat|grönkål|kål|broccoli|blomkål|gurka|avokado|mango|äpple|päron|banan|lime|citron|apelsin|tomat(?!puré|er i)|squash|zucchini|aubergine|paprika|chili|ingefära|basilika|dill|persilja|koriander|mynta|timjan|rosmarin|sallad|ruccola|sparris|ärt|bönor(?! i burk)|majs|rädisa|pumpa|kantarell|svamp/i,
  },
  { name: "Bröd", match: /bröd|tortilla|pitabröd|naan|baguette|hamburgerbröd|knäcke/i },
  {
    name: "Chark & protein",
    match: /kyckling|kycklingfilé|kycklinglår|lax|torsk|sej|fisk|räk|skaldjur|falukorv|korv|skinka|kalkon|färs/i,
  },
  {
    name: "Mejeri",
    match: /grädde|mjölk|yoghurt|kvarg|gräddfil|crème fraiche|creme fraiche|smör|parmesan|fetaost|mozzarella|halloumi|keso|ost|ägg/i,
  },
  {
    name: "Torrvaror & skafferi",
    match:
      /pasta|spaghetti|tagliatelle|nudlar|couscous|bulgur|quinoa|ris|linser|kikärt|bönor|tomatpuré|krossade tomater|kokosmjölk|olja|vinäger|buljong|fond|ströbröd|mjöl|socker|salt|peppar|curry|paprikapulver|spiskummin|senap|soja|honung|nötter|mandel|frön|sesam/i,
  },
  { name: "Frys", match: /fryst|frysta|djupfryst|ärtor|spenat, fryst|bladspenat/i },
];

const QTY_RE = /^(\d+(?:[.,]\d+)?)\s*(g|kg|ml|cl|dl|l|st|msk|tsk|krm|förp|förpackningar|burk|burkar|påse|påsar|pkt|kruka|krukor|knippe|knippen|kvist|kvistar|knyte|knyten|ark)$/i;

// Normalisera plural till singular så att "1 kruka" + "2 krukor" slås ihop.
const PLURAL_MAP: Record<string, string> = {
  krukor: "kruka",
  knippen: "knippe",
  kvistar: "kvist",
  knyten: "knyte",
  burkar: "burk",
  påsar: "påse",
  förpackningar: "förp",
};

function parseQty(qty: string): { value: number; unit: string } | null {
  const m = qty.trim().match(QTY_RE);
  if (!m) return null;
  const raw = m[2]!.toLowerCase();
  return { value: parseFloat(m[1]!.replace(",", ".")), unit: PLURAL_MAP[raw] ?? raw };
}

/** Pluralformer för de räknbara enheter vi normaliserar till singular. */
const PLURAL_UNITS: Record<string, string> = {
  kruka: "krukor",
  knippe: "knippen",
  kvist: "kvistar",
  knyte: "knyten",
  burk: "burkar",
  påse: "påsar",
  förp: "förpackningar",
};

function pluralizeUnit(unit: string, value: number): string {
  if (value === 1) return unit;
  return PLURAL_UNITS[unit] ?? unit;
}

function formatQty(value: number, unit: string): string {
  // Slå över till större enhet när det blir lättläst (1500 g -> 1,5 kg)
  if (unit === "g" && value >= 1000) return formatQty(value / 1000, "kg");
  if (unit === "ml" && value >= 1000) return formatQty(value / 1000, "l");
  if (unit === "cl" && value >= 100) return formatQty(value / 100, "l");
  const rounded = Math.round(value * 100) / 100;
  const str =
    Number.isInteger(rounded) ? String(rounded) : String(rounded).replace(".", ",");
  return `${str} ${pluralizeUnit(unit, rounded)}`;
}

/**
 * Slår samman kvantiteter för samma vara. Summerar när alla mängder
 * har samma enhet (700 g + 800 g -> 1,5 kg); annars listas de som förut.
 */
export function mergeQuantities(quantities: string[]): string {
  const parsed = quantities.map(parseQty);
  if (parsed.every((p) => p !== null) && parsed.length > 0) {
    const unit = parsed[0]!.unit;
    if (parsed.every((p) => p!.unit === unit)) {
      const total = parsed.reduce((sum, p) => sum + p!.value, 0);
      return formatQty(total, unit);
    }
  }
  return quantities.join(" + ");
}

function categorize(item: string): string {
  for (const rule of CATEGORY_RULES) {
    if (rule.match.test(item)) return rule.name;
  }
  return "Övrigt";
}

/** Fraser som bara beskriver kvalitet/tillagning och inte skiljer varan åt. */
const DESCRIPTOR_PHRASES: RegExp[] = [
  /\bav\s+(god|hög|bra|fin)\s+kvalit(et|é)\b/g,
  /\bgärna\s+\w+\b/g,
  /\bhelst\s+\w+\b/g,
  /\beller\s+liknande\b/g,
  /\bvalfri(tt|a)?\b/g,
  /\bca\.?\b/g,
  /\bt\.?\s?ex\.?\b/g,
  /\btill\s+(servering|garnering|stekning|kokning|pensling)\b/g,
  /\bför\s+(servering|stekning)\b/g,
];

const DESCRIPTOR_WORDS = new Set([
  "färsk", "färska", "färskt",
  "hackad", "hackade", "hackat", "finhackad", "finhackade", "grovhackad", "grovhackade",
  "riven", "rivna", "rivet",
  "skivad", "skivade", "skivat",
  "strimlad", "strimlade", "strimlat",
  "skalad", "skalade", "skalat",
  "stor", "stora", "liten", "små", "medelstor", "medelstora",
  "god", "goda", "bra", "fin", "fina", "ekologisk", "ekologiska",
  "mogen", "mogna", "naturell",
  "svensk", "svenska", "extra",
]);

/** Oregelbunden plural som stamningen inte klarar. */
const IRREGULAR: Record<string, string> = {
  morötter: "morot",
  ägg: "ägg",
  ärtor: "ärta",
  bönor: "böna",
  nötter: "nöt",
  tänder: "tand",
  händer: "hand",
};


/** Synonymer som ska räknas som samma vara. */
const SYNONYMS: Record<string, string> = {
  "creme fraiche": "crème fraiche",
  "cremefraiche": "crème fraiche",
  "crème fraîche": "crème fraiche",
  "olivolja extra virgin": "olivolja",
  "rapsolja": "matolja",
  "matlagningsgrädde": "grädde",
  "vispgrädde": "grädde",
  "gul lök": "lök",
  "gullök": "lök",
  "vitlöksklyfta": "vitlök",
  "vitlöksklyftor": "vitlök",
  "svartpeppar": "peppar",
  "nymalen peppar": "peppar",
  "flingsalt": "salt",
  "havssalt": "salt",
};

/** Enkel plural→singular för vanliga svenska matvaruändelser. */
function singularize(word: string): string {
  if (IRREGULAR[word]) return IRREGULAR[word]!;
  if (word.length <= 4) return word;
  for (const suffix of ["orna", "arna", "erna", "or", "ar", "er", "en", "na"]) {
    if (word.endsWith(suffix)) {
      const stem = word.slice(0, -suffix.length);
      if (stem.length >= 3) return stem;
    }
  }
  return word;
}

/**
 * Normaliserar ett ingrediensnamn till en jämförelsenyckel så att
 * "Krossade tomater" och "Krossade tomater av god kvalitet" blir samma rad.
 */
export function canonicalItemKey(item: string): string {
  let s = item.toLowerCase().trim();
  s = s.replace(/\([^)]*\)/g, " "); // parenteser
  s = s.split(",")[0] ?? s; // allt efter komma är beskrivning
  for (const re of DESCRIPTOR_PHRASES) s = s.replace(re, " ");
  s = s.replace(/[^\p{L}\p{N}\s-]/gu, " ");
  const words = s
    .split(/\s+/)
    .filter((w) => w && !DESCRIPTOR_WORDS.has(w) && !/^\d+([.,]\d+)?$/.test(w));
  let base = words.join(" ").trim();
  if (SYNONYMS[base]) base = SYNONYMS[base]!;
  const normalized = base
    .split(" ")
    .map((w) => singularize(w))
    .join(" ");
  return SYNONYMS[normalized] ?? normalized ?? base;
}

/** Väljer det kortaste, renaste namnet bland varianterna. */
function bestName(names: string[]): string {
  // Föredra varianter som inte är synonym-original (t.ex. "lök" före "gul lök").
  const preferred = names.filter(
    (n) =>
      !SYNONYMS[n.toLowerCase().trim()] &&
      !n.includes(",") &&
      !n.includes("("),
  );
  const pool = preferred.length > 0 ? preferred : names;
  // Om alla varianter är beskrivande (t.ex. "gul lök") används nyckelnamnet.
  if (preferred.length === 0 && names.every((n) => canonicalItemKey(n) !== n.toLowerCase().trim())) {
    const key = canonicalItemKey(names[0]!);
    return key.charAt(0).toUpperCase() + key.slice(1);
  }
  const sorted = [...pool].sort(
    (a, b) => a.length - b.length || a.localeCompare(b, "sv"),
  );
  const name = sorted[0]!.trim();
  return name.charAt(0).toUpperCase() + name.slice(1);
}

export function buildShoppingList(menu: WeekMenu): ShoppingGroup[] {
  const map = new Map<string, { names: string[]; quantities: string[] }>();

  for (const day of menu.days) {
    for (const ing of day.recipe.ingredients ?? []) {
      const raw = ing.item?.trim();
      if (!raw) continue;
      const key = canonicalItemKey(raw) || raw.toLowerCase();
      const entry = map.get(key) ?? { names: [], quantities: [] };
      entry.names.push(raw);
      if (ing.qty) entry.quantities.push(ing.qty);
      map.set(key, entry);
    }
  }

  const lines: ShoppingLine[] = [...map.values()].map((e) => ({
    item: bestName(e.names),
    quantities: e.quantities,
  }));

  const grouped = new Map<string, ShoppingLine[]>();
  for (const line of lines) {
    const cat = categorize(line.item);
    const list = grouped.get(cat) ?? [];
    list.push(line);
    grouped.set(cat, list);
  }

  const order = [...CATEGORY_RULES.map((r) => r.name), "Övrigt"];
  return order
    .filter((c) => grouped.has(c))
    .map((c) => ({
      category: c,
      lines: (grouped.get(c) ?? []).sort((a, b) => a.item.localeCompare(b.item, "sv")),
    }));
}
