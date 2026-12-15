import { afterEach, describe, expect, it } from "vitest";

import { newsletterAllowed } from "./resend.server";
import { extractJsonObject } from "../menu/planner.server";

describe("newsletterAllowed – spärr under parallellkörning", () => {
  const original = { ...process.env };
  afterEach(() => {
    process.env = { ...original };
  });

  it("stoppar alla utskick som standard", () => {
    delete process.env["NEWSLETTER_ENABLED"];
    delete process.env["NEWSLETTER_TEST_RECIPIENTS"];
    expect(newsletterAllowed("maria@example.com")).toBe(false);
  });

  it("släpper bara igenom testmottagare när spärren är på", () => {
    delete process.env["NEWSLETTER_ENABLED"];
    process.env["NEWSLETTER_TEST_RECIPIENTS"] = " Joakim@Example.com , test@example.com";
    expect(newsletterAllowed("joakim@example.com")).toBe(true);
    expect(newsletterAllowed("maria@example.com")).toBe(false);
  });

  it("skickar till alla när NEWSLETTER_ENABLED är true", () => {
    process.env["NEWSLETTER_ENABLED"] = "true";
    expect(newsletterAllowed("maria@example.com")).toBe(true);
  });
});

describe("extractJsonObject", () => {
  it("tar ut JSON ur ett kodblock", () => {
    expect(extractJsonObject('Här:\n```json\n{"days":[]}\n```')).toBe('{"days":[]}');
  });
  it("tar ut JSON med text runt", () => {
    expect(JSON.parse(extractJsonObject('Visst! {"days":[{"day_index":0}]} Klart.'))).toEqual({
      days: [{ day_index: 0 }],
    });
  });
  it("ger tomt objekt när inget JSON finns", () => {
    expect(extractJsonObject("ingenting")).toBe("{}");
  });
});
