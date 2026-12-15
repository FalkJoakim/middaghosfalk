import { DAY_NAMES, formatWeekRange, type WeekMenu } from "./menu-types";
import { buildShoppingList, mergeQuantities } from "./shopping";

const CREAM = "#FBF6EE";
const PAPER = "#FFFDF8";
const INK = "#2E2A24";
const MUTED = "#7A7166";
const TERRACOTTA = "#B4552F";
const OLIVE = "#6B7A4B";
const LINE = "#E7DDCC";

const HEAD_FONT = "'Fraunces', Georgia, 'Times New Roman', serif";
const BODY_FONT = "'Karla', 'Helvetica Neue', Arial, sans-serif";

function esc(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function newsletterSubject(menu: WeekMenu): string {
  return `Vecka ${menu.week_number}: ${menu.days
    .slice(0, 3)
    .map((d) => d.recipe.title)
    .join(" · ")}${menu.days.length > 3 ? " …" : ""}`;
}

export function newsletterPreheader(menu: WeekMenu): string {
  return `Sju middagar och färdig inköpslista för ${formatWeekRange(menu.week_start)}.`;
}

function metaLine(label: string, value: string): string {
  return `<div style="margin:4px 0 0 0;font:400 13px/1.6 ${BODY_FONT};color:${INK};">
    <span style="color:${MUTED};">${esc(label)}:</span> ${value}
  </div>`;
}

function recipeLink(recipe: WeekMenu["days"][number]["recipe"], siteUrl: string): string {
  return recipe.source_url ? esc(recipe.source_url) : `${esc(siteUrl)}/recept/${esc(recipe.id)}`;
}

function indexRow(
  dayIndex: number,
  recipe: WeekMenu["days"][number]["recipe"],
  siteUrl: string,
): string {
  return `
  <tr>
    <td style="padding:9px 0;border-bottom:1px solid ${LINE};font:400 14px/1.5 ${BODY_FONT};color:${INK};">
      <a href="#dag-${dayIndex}" style="display:inline-block;min-width:74px;font:600 11px/1.5 ${BODY_FONT};letter-spacing:.12em;text-transform:uppercase;color:${OLIVE};text-decoration:none;">${esc(DAY_NAMES[dayIndex] ?? "")} ↓</a>
      <a href="${recipeLink(recipe, siteUrl)}" style="color:${TERRACOTTA};text-decoration:none;font-weight:600;">${esc(recipe.title)}</a>
      <span style="color:${MUTED};"> · ${recipe.time_minutes} min</span>
    </td>
  </tr>`;
}

function dayRow(
  dayIndex: number,
  recipe: WeekMenu["days"][number]["recipe"],
  siteUrl: string,
): string {
  const link = recipeLink(recipe, siteUrl);
  const sourceValue = recipe.source_url
    ? `<a href="${esc(recipe.source_url)}" style="color:${TERRACOTTA};text-decoration:underline;">${esc(recipe.source_name || "Recept")}</a>`
    : `<a href="${esc(siteUrl)}/recept/${esc(recipe.id)}" style="color:${TERRACOTTA};text-decoration:underline;">Eget recept</a>`;

  return `
  <tr>
    <td style="padding:0 0 12px 0;">
      <a id="dag-${dayIndex}" name="dag-${dayIndex}"></a>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${PAPER};border:1px solid ${LINE};border-radius:14px;">
        <tr>
          <td style="padding:18px 20px;">
            <div style="font:600 11px/1.4 ${BODY_FONT};letter-spacing:.14em;text-transform:uppercase;color:${TERRACOTTA};">
              ${esc(DAY_NAMES[dayIndex] ?? "")}
            </div>
            <div style="margin:6px 0 0 0;font:600 21px/1.25 ${HEAD_FONT};color:${INK};">
              <a href="${link}" style="color:${INK};text-decoration:none;">${esc(recipe.title)}</a>
            </div>
            <div style="margin:6px 0 10px 0;font:400 14px/1.55 ${BODY_FONT};color:${MUTED};">${esc(recipe.description)}</div>
            ${metaLine("Tillagningstid", `${recipe.time_minutes} min`)}
            ${metaLine("Proteinkälla", `${esc(recipe.protein_source || "–")}${recipe.protein_grams ? ` (ca ${recipe.protein_grams} g/portion)` : ""}`)}
            ${recipe.calories_per_serving ? metaLine("Energi", `ca ${recipe.calories_per_serving} kcal/portion`) : ""}
            ${metaLine("Portionsstorlek", `${recipe.servings} portioner`)}
            ${metaLine("Källa", sourceValue)}
            ${
              recipe.is_vegetarian
                ? `<div style="margin:10px 0 0 0;font:600 11px/1.4 ${BODY_FONT};letter-spacing:.1em;text-transform:uppercase;color:${OLIVE};">Vegetariskt</div>`
                : ""
            }
            <div style="margin:14px 0 0 0;">
              <a href="${link}" style="display:inline-block;background:${TERRACOTTA};color:#FFF7F1;font:600 13px/1 ${BODY_FONT};padding:11px 18px;border-radius:999px;text-decoration:none;">Se receptet</a>
              <a href="#inkopslista" style="display:inline-block;margin-left:10px;border:1px solid ${LINE};color:${OLIVE};font:600 13px/1 ${BODY_FONT};padding:11px 18px;border-radius:999px;text-decoration:none;">Inköpslistan</a>
            </div>
            <div style="margin:12px 0 0 0;font:400 12px/1.4 ${BODY_FONT};">
              <a href="#inneholl" style="color:${MUTED};text-decoration:none;">↑ Tillbaka till innehåll</a>
            </div>
          </td>
        </tr>
      </table>
    </td>
  </tr>`;
}


export function renderNewsletterHtml(menu: WeekMenu, siteUrl = "https://middag.falk.pm"): string {
  const shopping = buildShoppingList(menu);

  const days = menu.days.map((day) => dayRow(day.day_index, day.recipe, siteUrl)).join("");
  const indexRows = menu.days.map((day) => indexRow(day.day_index, day.recipe, siteUrl)).join("");
  const totalItems = shopping.reduce((sum, g) => sum + g.lines.length, 0);

  const shoppingBlocks = shopping
    .map(
      (group) => `
        <tr>
          <td style="padding:0 0 16px 0;">
            <div style="font:600 11px/1.4 ${BODY_FONT};letter-spacing:.14em;text-transform:uppercase;color:${OLIVE};padding-bottom:6px;">
              ${esc(group.category)} <span style="color:${MUTED};font-weight:400;">(${group.lines.length})</span>
            </div>
            ${group.lines
              .map(
                (line) => `<div style="font:400 14px/1.7 ${BODY_FONT};color:${INK};border-bottom:1px solid ${LINE};padding:5px 0;">
                  ${esc(line.item)}${line.quantities.length ? `<span style="color:${MUTED};"> — ${esc(mergeQuantities(line.quantities))}</span>` : ""}
                </div>`,
              )
              .join("")}
          </td>
        </tr>`,
    )
    .join("");


  return `<!doctype html>
<html lang="sv">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>${esc(newsletterSubject(menu))}</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,400;9..144,600&family=Karla:wght@400;500;600&display=swap" />
</head>
<body style="margin:0;padding:0;background:${CREAM};">
<div style="display:none;font-size:1px;color:${CREAM};max-height:0;overflow:hidden;">${esc(newsletterPreheader(menu))}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${CREAM};padding:28px 12px;">
  <tr>
    <td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;">

        <tr>
          <td style="padding:0 4px 22px 4px;">
            <div style="font:600 13px/1.4 ${BODY_FONT};letter-spacing:.18em;text-transform:uppercase;color:${TERRACOTTA};">Middag hos Falk</div>
          </td>
        </tr>

        <tr>
          <td style="background:${TERRACOTTA};border-radius:18px;padding:30px 26px;">
            <div style="font:600 11px/1.4 ${BODY_FONT};letter-spacing:.16em;text-transform:uppercase;color:#F6DCCF;">
              Vecka ${menu.week_number} · ${esc(formatWeekRange(menu.week_start))}
            </div>
            <h1 style="margin:10px 0 0 0;font:600 32px/1.15 ${HEAD_FONT};color:#FFF7F1;">Veckans middagar</h1>
            <p style="margin:12px 0 0 0;font:400 15px/1.6 ${BODY_FONT};color:#F7E4D9;">
              ${esc(menu.note ?? "Sju middagar, klara att handla till. Recepten finns kvar på sajten hela veckan.")}
            </p>
            <div style="margin:22px 0 0 0;">
              <a href="${esc(siteUrl)}" style="display:inline-block;background:${PAPER};color:${TERRACOTTA};font:600 14px/1 ${BODY_FONT};padding:13px 22px;border-radius:999px;text-decoration:none;">Öppna veckomenyn</a>
            </div>
          </td>
        </tr>

        <tr><td style="height:22px;"></td></tr>

        <tr>
          <td style="background:${PAPER};border:1px solid ${LINE};border-radius:18px;padding:22px 24px;">
            <a id="inneholl" name="inneholl"></a>
            <div style="font:600 11px/1.4 ${BODY_FONT};letter-spacing:.16em;text-transform:uppercase;color:${MUTED};">Innehåll</div>
            <h2 style="margin:6px 0 10px 0;font:600 22px/1.2 ${HEAD_FONT};color:${INK};">Veckans sju rätter</h2>
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${indexRows}</table>
            <div style="padding:12px 0 0 0;font:400 14px/1.5 ${BODY_FONT};">
              <a href="#inkopslista" style="color:${OLIVE};text-decoration:none;font-weight:600;">Inköpslistan ↓</a>
              <span style="color:${MUTED};"> · ${totalItems} varor i ${shopping.length} avdelningar</span>
            </div>
          </td>
        </tr>

        <tr><td style="height:26px;"></td></tr>



        <tr>
          <td>
            <div style="font:600 11px/1.4 ${BODY_FONT};letter-spacing:.16em;text-transform:uppercase;color:${MUTED};padding:0 4px 12px 4px;">Måndag till söndag</div>
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${days}</table>
          </td>
        </tr>

        <tr><td style="height:12px;"></td></tr>

        <tr>
          <td style="background:${PAPER};border:1px solid ${LINE};border-radius:18px;padding:26px 24px;">
            <a id="inkopslista" name="inkopslista"></a>
            <h2 style="margin:0 0 4px 0;font:600 24px/1.2 ${HEAD_FONT};color:${INK};">Inköpslistan</h2>
            <p style="margin:0 0 20px 0;font:400 14px/1.6 ${BODY_FONT};color:${MUTED};">
              Allt som behövs för veckans sju middagar, sorterat efter var i affären du hittar det.
            </p>
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${shoppingBlocks}</table>
            <div style="margin:20px 0 0 0;">
              <a href="${esc(siteUrl)}/inkopslista" style="display:inline-block;border:1px solid ${TERRACOTTA};color:${TERRACOTTA};font:600 14px/1 ${BODY_FONT};padding:12px 20px;border-radius:999px;text-decoration:none;">Se listan på sajten</a>
            </div>
            <div style="margin:14px 0 0 0;font:400 12px/1.4 ${BODY_FONT};">
              <a href="#inneholl" style="color:${MUTED};text-decoration:none;">↑ Tillbaka till innehåll</a>
            </div>
          </td>
        </tr>

        <tr>
          <td style="padding:26px 6px 0 6px;font:400 12px/1.7 ${BODY_FONT};color:${MUTED};">
            Du får det här brevet varje måndag morgon från Veckomenyn.<br />
            <a href="${esc(siteUrl)}/installningar" style="color:${MUTED};text-decoration:underline;">Hantera utskicket</a>
          </td>
        </tr>

      </table>
    </td>
  </tr>
</table>
</body>
</html>`;
}
