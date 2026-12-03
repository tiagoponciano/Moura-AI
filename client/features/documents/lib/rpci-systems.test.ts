import { readFileSync } from "node:fs";
import { join } from "node:path";
import PizZip from "pizzip";
import { describe, expect, it } from "vitest";
import {
  type ConversationGuide,
  conversationSteps,
} from "./conversation-steps";
import { renderDocx } from "./render-docx";
import type { TemplateSchema } from "./templates";

const CBMSC = join(__dirname, "../../../public/templates/cbmsc");
const template = readFileSync(join(CBMSC, "in-1-anexo-c.docx"));
const schema = JSON.parse(
  readFileSync(join(CBMSC, "in-1-anexo-c.schema.json"), "utf8"),
) as TemplateSchema;

/** The text of every paragraph of the rendered form, in order. */
function paragraphs(values: Record<string, boolean | string>): string[] {
  const xml =
    new PizZip(renderDocx(template, schema, values))
      .file("word/document.xml")
      ?.asText() ?? "";
  return (xml.match(/<w:p[ >][\s\S]*?<\/w:p>/g) ?? []).map((p) =>
    p.replace(/<[^>]+>/g, "").trim(),
  );
}

const systems = schema.fields.filter((field) => {
  const n = Number(field.name.slice(-3));
  return n >= 29 && n <= 44;
});

describe("the RPCI systems table (IN 1, Annex C)", () => {
  it("has a mark for each of the sixteen cells under Exigidos?", () => {
    expect(systems).toHaveLength(16);
    expect(
      systems.every((field) => field.type === "boolean" && field.mark),
    ).toBe(true);
  });

  it("prints an X in the cell of a system that is required and nothing in one that is not", () => {
    const cells = paragraphs({ field_034: true, field_035: false });
    const at = (name: string) => cells.indexOf(name);
    expect(cells[at("Extintores") + 1]).toBe("X");
    expect(cells[at("Gás combustível") + 1]).toBe("");
  });
});

describe("the RPCI table layout", () => {
  it("keeps each mark inside its cell: no negative indent, which the PDF clips out of sight", () => {
    const xml = new PizZip(template).file("word/document.xml")!.asText();
    const cells = (xml.match(/<w:p[ >][\s\S]*?<\/w:p>/g) ?? []).filter((p) =>
      /\{\{field_0(29|3\d|4[0-4])\}\}/.test(p.replace(/<[^>]+>/g, "")),
    );
    expect(cells).toHaveLength(16);
    for (const cell of cells) {
      expect(cell).not.toMatch(/<w:ind [^>]*w:left="-/);
      expect(cell).toContain('<w:jc w:val="center"/>');
    }
  });
});

describe("the RPCI conversation", () => {
  const guide = JSON.parse(
    readFileSync(join(CBMSC, "in-1-anexo-c.guide.json"), "utf8"),
  ) as ConversationGuide;

  it("asks for the whole systems table in one step, so the norm check can ask everything together", () => {
    const steps = conversationSteps(schema, guide);
    const last = steps.at(-1)!;
    expect(last.fields).toEqual(systems.map((field) => field.name));
    expect(last.question).toContain("divisão");
  });
});
