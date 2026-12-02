import { readFileSync } from "node:fs";
import { join } from "node:path";
import PizZip from "pizzip";
import { describe, expect, it } from "vitest";
import { proposalRequestBody, proposalRequestValues } from "./proposal-request";
import { fillPptx, pptxTags } from "./render-pptx";
import { threePlansValues } from "./three-plans-proposal";

const DECK = new Uint8Array(
  readFileSync(
    join(process.cwd(), "public/templates/proposal/three-plans.pptx"),
  ),
);

const request = {
  kind: "three-plans" as const,
  prices: { essential: 3500, assisted: 6900, complete: 10400 },
  validityDays: 15,
  format: "pptx" as const,
};
const project = {
  name: "Obra 7",
  data: { owner_name: "Padaria Silva", property_city: "Joinville" },
};
const today = new Date("2026-11-11T15:00:00Z");

describe("threePlansValues", () => {
  it("writes one price per plan and the cover from the project", () => {
    expect(threePlansValues(project, request, today)).toEqual({
      client: "Padaria Silva",
      project_name: "Obra 7",
      city_state: "Joinville",
      date: "11/11/2026",
      price_essential: "R$ 3.500,00",
      price_assisted: "R$ 6.900,00",
      price_complete: "R$ 10.400,00",
      validity_days: "15",
    });
  });
});

describe("the three-plan deck", () => {
  it("uses only tags that have a value, and every value is used", () => {
    expect(pptxTags(DECK)).toEqual(
      new Set(Object.keys(threePlansValues(project, request, today))),
    );
  });

  it("is filled with each plan's own price and the validity", () => {
    const { file, missing } = fillPptx(
      DECK,
      proposalRequestValues(project, request, today),
    );
    expect(missing).toEqual([]);
    const zip = new PizZip(file);
    const slide3 = zip.file("ppt/slides/slide3.xml")!.asText();
    const order = ["3.500,00", "6.900,00", "10.400,00"].map((price) =>
      slide3.indexOf(price),
    );
    expect(order.every((at) => at > 0)).toBe(true);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(zip.file("ppt/slides/slide4.xml")!.asText()).toContain("15");
    expect(pptxTags(file).size).toBe(0);
  });
});

describe("proposalRequestBody", () => {
  it("picks the fields by kind", () => {
    expect(proposalRequestBody.safeParse(request).success).toBe(true);
    expect(
      proposalRequestBody.safeParse({ ...request, kind: "single-plan" })
        .success,
    ).toBe(false);
  });

  it("refuses a missing or non-positive price for a plan", () => {
    expect(
      proposalRequestBody.safeParse({
        ...request,
        prices: { essential: 1, assisted: 2 },
      }).success,
    ).toBe(false);
    expect(
      proposalRequestBody.safeParse({
        ...request,
        prices: { ...request.prices, assisted: 0 },
      }).success,
    ).toBe(false);
  });

  it("defaults the validity to 10 days", () => {
    const withoutValidity: Partial<typeof request> = { ...request };
    delete withoutValidity.validityDays;
    const parsed = proposalRequestBody.parse(withoutValidity);
    expect(parsed.validityDays).toBe(10);
  });
});
