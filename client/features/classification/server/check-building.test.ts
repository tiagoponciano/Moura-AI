import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { SYSTEMS } from "../lib/rulesets/systems";
import { checkBuilding } from "./check-building";

const DATE = "2026-11-19";
/** A C-2 shop: the answers the risk rules still need, besides what a person states. */
const shop = {
  division: "C-2",
  area_m2: 820,
  height_m: 9,
  storeys: 3,
  fire_load_class: "medium",
  special_risks: false,
  risk_exempt: false,
};

describe("checkBuilding", () => {
  it("settles a C-2 shop of 820 square meters and 9 m as risk III, citing the annex", () => {
    const result = checkBuilding(shop, DATE);
    expect(result.status).toBe("decided");
    expect(result.risk).toBe("III");
    expect(result.source).toContain("Anexo A");
  });

  it("says what is missing instead of guessing the risk", () => {
    const result = checkBuilding({ division: "C-2" }, DATE);
    expect(result.status).toBe("pending");
    expect(result.risk).toBeUndefined();
    expect(result.missing.length).toBeGreaterThan(0);
  });

  it("is not covered for a division without rules, with no risk invented", () => {
    const result = checkBuilding({ division: "L-1", area_m2: 100 }, DATE);
    expect(result.status).toBe("not_covered");
    expect(result.risk).toBeUndefined();
  });

  it("does not report a conflict when nothing was declared", () => {
    expect(checkBuilding(shop, DATE).conflicts).toEqual([]);
  });

  it("flags a declared risk that differs from the norm, once the risk is settled", () => {
    const base = checkBuilding(shop, DATE);
    expect(base.status).toBe("decided");
    const wrong = base.risk === "II" ? "IV" : "II";
    const result = checkBuilding(
      { ...shop, declared_risk: wrong as "II" },
      DATE,
    );
    expect(result.conflicts.join(" ")).toContain(
      `pela norma o risco é ${base.risk}`,
    );
  });

  it("agrees with a declared risk that matches the norm", () => {
    const base = checkBuilding(shop, DATE);
    expect(base.status).toBe("decided");
    const result = checkBuilding(
      { ...shop, declared_risk: base.risk as "III" },
      DATE,
    );
    expect(result.conflicts).toEqual([]);
  });
});

const answered = {
  single_block: true,
  single_use: true,
  storage_over_3_5m: false,
  has_basement: false,
};

describe("checkBuilding systems", () => {
  it("lists every system as waiting and asks what is missing, instead of marking any as required", () => {
    const result = checkBuilding(shop, DATE);
    expect(result.questions.map((question) => question.fact)).toEqual(
      Object.keys(answered),
    );
    expect(result.questions[0].ask).toContain("um só bloco");
    expect(result.systems?.required).toEqual([]);
    expect(result.systems?.needs_info.map((system) => system.id)).toContain(
      "extinguishers",
    );
  });

  it("settles the systems once the questions are answered, each with its source", () => {
    const result = checkBuilding({ ...shop, answers: answered }, DATE);
    const systems = result.systems!;
    expect(result.questions).toEqual([]);
    expect(systems.needs_info).toEqual([]);
    const extinguishers = systems.required.find(
      (system) => system.id === "extinguishers",
    );
    expect(extinguishers?.source).toContain("Tabela 5");
    expect(systems.not_required).toContain("emergency_plan");
    expect(systems.provisional).toBe(true);
  });

  it("drops an answer of the wrong type and keeps asking for it", () => {
    const result = checkBuilding(
      { ...shop, answers: { ...answered, single_block: "sim" } },
      DATE,
    );
    expect(result.questions.map((question) => question.fact)).toEqual([
      "single_block",
    ]);
  });

  it("does not ask again for what the user said they do not know", () => {
    const rest: Record<string, boolean> = { ...answered };
    delete rest.has_basement;
    const result = checkBuilding(
      { ...shop, answers: rest, unknown: ["has_basement"] },
      DATE,
    );
    expect(result.questions).toEqual([]);
  });
});

describe("the RPCI form", () => {
  const schema = JSON.parse(
    readFileSync(
      join(
        __dirname,
        "../../../public/templates/cbmsc/in-1-anexo-c.schema.json",
      ),
      "utf8",
    ),
  ) as { fields: { description: string }[] };

  it("names only systems the rules know, so the assistant can fill its table from the result", () => {
    const named = schema.fields
      .map((field) => /Id do sistema: (\w+)/.exec(field.description)?.[1])
      .filter((id): id is string => id !== undefined);
    expect(named).toHaveLength(14);
    for (const id of named) expect(Object.keys(SYSTEMS)).toContain(id);
  });
});
