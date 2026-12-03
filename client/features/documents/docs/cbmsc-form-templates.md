# CBMSC form templates

How an official CBMSC form becomes fillable by the assistant now: the tagged copy, the button in the preview of the forms table and the check against the live document. For developers preparing another form. The catalog itself is in `client/docs/cbmsc-forms-catalog.md`; the chat and document generation are in `document-filling.md`.

## What this is

Official forms have no `{{tags}}`, only `____`, `( )` and empty table cells, so the assistant works from a reviewed copy in `public/templates/cbmsc/` with tags in the blanks. Each copy is an ordinary template in `public/templates/index.json`, with an extra `cbmsc` object naming the form it came from. Every form in the catalog's seed has one. Five have hand-written fields; the others get theirs from the document's structure, so their labels are a best reading of the form and the dialog asks the user to check the result.

Invariants:

- **The seed migration is the list of forms.** `client/scripts/prepare-cbmsc-templates.mjs` reads it, and `template-files.test.ts` fails if a seeded form has no template. `FORMS` in that script holds the hand-written ones; a new form in the catalog after the seed has no template, and its button says "Assistente em preparação".
- **A copy is tied to the text it was made from.** `cbmsc.sourceTextHash` is compared to the live Google Doc when the form opens, and a different text blocks the assistant until the copy is regenerated and reviewed.
- **A template is found by IN and annex, not by Google Doc id,** so replacing a form's link in the catalog keeps its template.

## Surface

| Method | Path                                  | Who      | Returns                                                                                          |
| ------ | ------------------------------------- | -------- | ------------------------------------------------------------------------------------------------ |
| `GET`  | `/api/documents/forms/:docId/version` | approved | 200 `{ textHash }`; 404 for a malformed id; 502 when Google cannot be read; 503 without Supabase |

| Export                                  | File                          | Contract                                                       |
| --------------------------------------- | ----------------------------- | -------------------------------------------------------------- |
| `docxTextHash(docx)`                    | `lib/cbmsc-forms/doc-text.ts` | SHA-256 hex of the body text; see Rules                        |
| `fetchGoogleDocTextHash(id)`            | `lib/cbmsc-forms/google.ts`   | Server-only. Hash of the current export; throws on any failure |
| `findFormTemplate(templates, form)`     | `lib/cbmsc-forms.ts`          | The entry with the form's IN and annex, or `undefined`         |
| `assistantState(template, currentHash)` | `lib/cbmsc-forms.ts`          | See the table below                                            |
| `toDocumentText(schema, values)`        | `lib/form-values.ts`          | The text each tag receives                                     |

## Data shapes

```jsonc
// index.json entry of a prepared form
{
  "id": "in-1-anexo-d",
  "name": "IN 1 – Anexo D – Consulta técnica",
  "type": "docx",
  "file": "/templates/cbmsc/in-1-anexo-d.docx",
  "schema": "/templates/cbmsc/in-1-anexo-d.schema.json",
  "cbmsc": {
    "normative": 1,            // the IN number
    "annex": "D",
    "sourceTextHash": "9172…"  // docxTextHash of the official form, 64 hex characters
  }
}

// schema field for a ( ) option
{ "name": "has_re", "type": "boolean", "label": "Tem RE", "description": "…", "mark": true }
```

## Rules and behavior

### The button

`CbmscFormPreview` shows it for every form. Choosing it selects the template, which replaces the page with the chat and field panel. The preview opened from a row of the forms table is the only way in. The chat title has a back button (`form-chat-title.tsx`), and `chatEmptyState` writes the empty state from the current conversation step (see `conversation-steps.md`).

| State         | Condition                         | Button                               | Note under the actions                           |
| ------------- | --------------------------------- | ------------------------------------ | ------------------------------------------------ |
| `unavailable` | No template for this IN and annex | Disabled, "Assistente em preparação" | —                                                |
| `checking`    | Version request in flight         | Disabled, "Conferindo a versão…"     | —                                                |
| `ready`       | Live hash equals `sourceTextHash` | "Preencher com o assistente"         | —                                                |
| `outdated`    | Live hash differs                 | Disabled, "Modelo em revisão"        | "O CBMSC alterou este formulário…"               |
| `unverified`  | Version request failed            | "Preencher com o assistente"         | "Não foi possível confirmar a versão no Google…" |

The version is requested once each time a prepared form is selected. `unverified` stays usable on purpose: a Google outage says nothing about the text, while `outdated` is a known change.

### Text hash

`docxTextHash` joins every `<w:t>` of `word/document.xml`, collapses whitespace, trims and hashes. So run splits, whitespace and formatting do not change it, while any word in the body does. Headers and footers are not included.

### What a mark prints

A field with `mark: true` prints `X` when true and nothing when false, so `( )` becomes `( X )`. Any other boolean prints `Sim` or `Não`. The RPCI (IN 1, Annex C) uses marks for the sixteen cells of its "Exigidos?" table (`field_029` to `field_044`): a required system prints `X` in its cell and a system that is not stays empty. The paragraph of each cell has no indent and is centered: the Google export left them with a negative indent of 1 cm, which put the `X` outside the cell, clipped out of the PDF. A test (`template-layout.test.ts`) keeps any form from shipping a cell that holds only a tag with a negative indent. Paragraphs that hold a label and its value with a small negative indent (`in-1-anexo-e`, `-f`, `in-2-anexo-j` and a few others) render fine: every value and mark of those forms was checked in the converted PDF. In the RPCI, `field_001` is the report's own number at the top, while the property's number from the project fills `field_016`. The assistant fills fourteen of them from the result of `check_building`, not from memory (`document-filling.md`); the two "Outros" cells are left to the person.

### Generating a copy

`pnpm run prepare-cbmsc-templates` (from `client/`) downloads each form in `FORMS` and writes `<id>.docx`, `<id>.schema.json` and its `index.json` entry. It walks the text runs in order and applies each step at the next run its pattern matches, throwing when one matches nothing:

| Step helper or key | Finds                                     | Writes                                                        |
| ------------------ | ----------------------------------------- | ------------------------------------------------------------- |
| `text(...)`        | A run holding only underscores            | `{{name}}  `, with spaces so the next label does not touch it |
| `mark(...)`        | The next `( )`                            | `( {{name}} )`                                                |
| `match`, `to`      | A custom pattern                          | A custom replacement                                          |
| `clearNextBlocks`  | The next N runs of underscores and spaces | Empties them, for a free-text block spanning several runs     |

A tagged run also loses its `w:color`, because blanks are drawn in light gray. Each copy also loses the red header note on how to copy the Google Doc ("Essa versão do documento é de uso exclusivo do CBMSC…"), which means nothing on a finished form; the rest of the header stays, and the hash is not affected because it reads only the body. A form's `projectKeys` ties its fields to the project (`project-fields.md`).

### Preparing another form

Without an entry in `FORMS`, `autoTagDocument` (`scripts/cbmsc-auto-fields.mjs`) finds the blanks in document order:

| Found                                                     | Becomes                                                                  |
| --------------------------------------------------------- | ------------------------------------------------------------------------ |
| A run of underscores, or a date or time made of them      | A text field named by the text before it; consecutive runs are one field |
| `( )` next to Sim, Não or NA                              | A `choice` field per table row                                           |
| Any other `( )`                                           | A `mark` boolean                                                         |
| `Fone: ( )`                                               | A text field inside the parentheses                                      |
| Empty cells at the end of a row, under Sim, Não, NA       | A `choice` field per row                                                 |
| An empty cell at least 1400 twips wide, by the table grid | A text field named by its row and column                                 |
| A label ending in `:` or `Nº` with nothing after it       | A text field after the label                                             |

It leaves alone signature lines, `Data: … Hora: …`, and everything from "Resposta" or "Bombeiro militar" on, which the CBMSC fills. On IN 1, 2, 7, 9, 10 and 15 it also ties fields to project keys, from the label and the role of the last heading or label that named one.

To write a form by hand instead:

1. Add it to `FORMS`, reading its runs first: the blanks must be listed in document order, and blanks the CBMSC or a signature fills stay out.
2. Run the script, render the `.docx` with a value in every field, and look at every page. `template-files.test.ts` proves tags and fields match, not that a value landed in the right place.
3. Commit the `.docx`, the schema and `index.json` together.

## What this does NOT do

- Generated forms are not all read page by page: `reviewed: false` marks them, and the dialog says "Os campos deste formulário foram identificados automaticamente. Confira o documento gerado."
- Instruction rows with no blank, such as "(Especificar os Equipamentos…)" in IN 28 Anexo C, get no field. Neither do labels without a colon, like "Nome do responsável" or "Se não, explicar" in a cell of their own.
- The drawing of IN 27 Anexo C is not filled, only its observations, and LibreOffice can clip the text inside its shapes.
- No warning to admins when a copy goes stale: users see "Modelo em revisão", and the site check does not compare text.
- Option groups are independent booleans: nothing stops both `( ) externa` and `( ) interna` from being marked.
- The date and signature blocks stay blank, to be filled when signing.
- The assistant reads only what is typed. Files attached in the chat are stored for reference and never reach the model (`client/docs/attachments.md`).

## Gotchas

- **A value prints over the signature line** → a multi-line blank block is one run with spaces, which `text(...)` does not match, so the step moved on to the next plain blank. → Use `match: BLANK_BLOCK` with `clearNextBlocks`.
- **The button stays on "Modelo em revisão"** → the CBMSC edited the form. → Rerun the script, compare the new copy with the form and review it. A step that no longer matches makes the script throw.
- **`POST /api/documents/chat` answers 400 after adding a key to a schema field** → `templateField` in `lib/chat-request.ts` is a strict object. → Add the key there too.
