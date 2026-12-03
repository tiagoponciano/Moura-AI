import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import PizZip from "pizzip";
import { describe, expect, it } from "vitest";

const CBMSC = join(__dirname, "../../../public/templates/cbmsc");

describe("the forms' tagged cells", () => {
  it("never hold only a tag with a negative indent: the PDF clips that text out of the cell", () => {
    const clipped: string[] = [];
    for (const file of readdirSync(CBMSC).filter((f) => f.endsWith(".docx"))) {
      const xml =
        new PizZip(readFileSync(join(CBMSC, file)))
          .file("word/document.xml")
          ?.asText() ?? "";
      for (const paragraph of xml.match(/<w:p[ >][\s\S]*?<\/w:p>/g) ?? []) {
        const text = paragraph.replace(/<[^>]+>/g, "").trim();
        if (
          /^(\{\{\w+\}\}\s*)+$/.test(text) &&
          /<w:ind [^>]*w:left="-/.test(paragraph)
        ) {
          clipped.push(`${file}: ${text}`);
        }
      }
    }
    expect(clipped).toEqual([]);
  });
});
