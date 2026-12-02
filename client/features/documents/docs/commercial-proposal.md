# Commercial proposal

How a project's commercial proposal is generated. Describes the code as it is now.

## What this is

On the documents page, the "Proposta" tab of the selected project takes a template, its price or prices and a validity, and downloads Moura's proposal as `.pptx` or PDF. Two templates exist, chosen with the "Modelo" menu: "Um plano" (one plan, one price) and "Três planos" (Essencial, Regularização Assistida and Gestão Completa side by side, one price each). The client, the building and the city come from the project's shared data. No model takes part: the app builds plain values, fills the deck's `{{tags}}` itself (`fillPptx`), and only a PDF goes to an outside service, which converts the filled deck.

Invariants:

- The route stores nothing: each download generates the deck again from the project's current data. The browser keeps the file in the project's files (`client/features/projects/docs/project-files.md`).
- The plan and its texts are fixed in the code (`PROPOSAL_PLANS`) and the three plans are written in the three-plan deck's design; the prices, the validity and the project data are the only variable parts.
- Every tag of the shipped deck has a value in `proposalValues`: a test fails otherwise. A value the deck does not use is fine; that part of the proposal is written in the design.

## Surface

`POST /api/documents/projects/:id/proposal` with `{ kind, validityDays?, format }` plus the fields of the kind (`proposalRequestBody`, a union on `kind`).

| Field          | Rule                                                                      |
| -------------- | ------------------------------------------------------------------------- |
| `kind`         | `single-plan` or `three-plans`                                            |
| `planId`       | `single-plan` only: one of `PROPOSAL_PLANS` (today `complete-management`) |
| `price`        | `single-plan` only: reais, greater than 0 and up to 10,000,000            |
| `prices`       | `three-plans` only: `{ essential, assisted, complete }`, each as `price`  |
| `validityDays` | Whole number from 1 to 90; defaults to 10                                 |
| `format`       | `pptx` or `pdf`                                                           |

Returns the file as an attachment (`proposta.pptx` or `proposta.pdf`). Errors: 400 invalid id or body, 404 `Project not found` (also for an archived project), 503 when a PDF is asked and `PDF_SERVICE_URL` is missing, 502 when the deck cannot be filled or the PDF service fails.

| Export                           | File                       | Contract                                                                                                                                                                |
| -------------------------------- | -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `proposalValues`                 | `lib/proposal.ts`          | The value of every tag, from the project data and the request                                                                                                           |
| `fillPptx(template, values)`     | `lib/render-pptx.ts`       | `{ file, missing }`: the filled deck and the tags that had no value                                                                                                     |
| `pptxTags(template)`             | `lib/render-pptx.ts`       | Every tag of the deck                                                                                                                                                   |
| `loadProposalTemplate(supabase)` | `server/template-files.ts` | The deck an admin uploaded, or the bundled `public/templates/proposal/proposal.pptx` when none was or it cannot be read                                                 |
| `checkProposalTemplate(file)`    | `lib/proposal-template.ts` | Whether a deck is a readable `.pptx` that uses only tags in `PROPOSAL_TAGS` and has `REQUIRED_TAGS` (`client`, `price`); the others it leaves out come back as `unused` |

## Rules and behavior

Values of the one-plan deck's tags (`proposalValues`):

| Tag                                              | Taken from                                                                      |
| ------------------------------------------------ | ------------------------------------------------------------------------------- |
| `client`                                         | `owner_name` of the project; empty when not filled                              |
| `project_name`                                   | `property_building_name`, else `property_company_name`, else the project's name |
| `city_state`                                     | `property_city`; the project data has no state, so only the city                |
| `date`                                           | Today, `dd/mm/aaaa`, São Paulo time                                             |
| `plan_title`, `plan_description`                 | The plan's title and description                                                |
| `plan_items`                                     | The plan's items, each starting with `☑ `                                       |
| `price`                                          | The number written as `R$ 4.500,00`                                             |
| `validity_days`                                  | The chosen validity, in days, as text                                           |
| `excluded_items`                                 | Four fixed exclusions, each starting with `• `                                  |
| `notes`                                          | Five fixed lines from Moura's deck, with the chosen validity in the fourth      |
| `contact_phone`, `contact_site`, `contact_email` | Moura's contact, fixed                                                          |

How `fillPptx` fills the deck, slide by slide (`ppt/slides/slideN.xml`), paragraph by paragraph of every text box:

1. The paragraph's text is its runs joined; a paragraph without a tag is left as it is. Tags are `{{name}}`, with optional spaces inside the braces.
2. A paragraph that is only one tag whose value is a list becomes one paragraph per entry, each a copy of the original with its first run's formatting. An empty list removes the paragraph.
3. Otherwise every tag is replaced by its text (a list is joined with spaces). A tag with no value becomes empty and is reported in `missing`.
4. The new text goes into the first run, keeping its formatting, and the other runs are emptied, so a tag split across runs by PowerPoint still works.

Everything outside the slides' text (layouts, images, notes) is copied unchanged. A PDF is the filled `.pptx` converted by the PDF service's LibreOffice route.

## What this does NOT do

- It does not save the proposal's price or a history of proposals.
- It does not write the city's state; fill it into the city field if it should appear.
- Empty project data is not an error: the deck is generated with an empty client or city.
- The three plans, their items and "O mais escolhido!" (always on Regularização Assistida) are written in the three-plan deck's design, not modeled in code.
- The fixed notes, exclusions and contact are not editable in the screen.
- Tags in tables, charts or speaker notes are not filled; only text boxes.

## Gotchas

- A tag shows up empty in the deck → it has no value in `proposalValues` → add the value; the `pptxTags` test lists the difference.
- A new tag typed in PowerPoint is not replaced → it sits in a table, a chart or the notes → move it into a text box.
- "Não foi possível gerar a proposta agora." in production after moving the template → the file is read from disk, and `outputFileTracingIncludes` in `next.config.ts` ships only `public/templates/proposal/**` with this route → keep the template at `public/templates/proposal/proposal.pptx`.
- A PDF fails while the `.pptx` works → the PDF service is down or not configured → download the `.pptx`.

## Setup

None for the `.pptx`. `PDF_SERVICE_*` for PDFs (`document-generation.md`).

## The template an admin uploads

The Proposta tab of the admin console sends the deck every proposal is filled from. `PUT /api/documents/proposal-template` takes a multipart `file` (`.pptx`, up to 20 MB), refuses it with 400 and the lists `unknown` (a tag that is not in `PROPOSAL_TAGS`, the keys of `proposalValues`) and `missing` (`client` and `price` are required, so a deck with no tags cannot replace the shipped one); other tags may be left out, and keeps it as `proposal.pptx` in the private `proposal-template` bucket with one row in `proposal_template` (file name, size, who, when). `GET` returns that row, the tags the app fills and, as `inUse`, the tags the deck in use uses and leaves unused, `GET .../file` the deck in use, and `DELETE` removes the upload so the bundled deck is used again. All four are for admins; the proposal route only reads the deck, with the signed-in user's session. A deck that cannot be read from the bucket falls back to the bundled one and logs an error. The migration is `supabase/migrations/20261126000100_proposal_template.sql`.

## Preview

The "Proposta" tab has two columns. On the left: the plan, the price and the validity, the cover data read from the project (client, building and city; `ProposalSummary`, edited in "Dados do projeto"), and the buttons. On the right, the preview of the PDF fills the height of the screen (`ProposalPreviewPane`). With PDF output on, "Ver prévia" asks the route for the PDF with what is on screen, made by the same route and the same PDF service as the download, so what is previewed is what is downloaded; the button then reads "Atualizar prévia". "Baixar PDF" reuses the previewed file instead of converting again, unless the plan, price, validity or the project's data changed since: the pane then says the preview is out of date and the download makes a new one (`useProposal`). The preview is one request when asked, not one per keystroke, because each PDF is a conversion on the PDF service. Without PDF output the pane says so and only "Baixar .pptx" exists.

## The three-plan template

`kind: "three-plans"` fills `public/templates/proposal/three-plans.pptx` (`loadThreePlansTemplate`), which is always the bundled deck: the admin console uploads only the one-plan deck, and `PROPOSAL_TAGS` and the upload check are about that one. Its tags are the cover (`client`, `project_name`, `city_state`, `date`), `price_essential`, `price_assisted`, `price_complete` and `validity_days` (`threePlansValues`); a test fails if the deck uses a tag without a value or the reverse. The plans are in the order the deck shows them, left to right. The form asks for the three prices and refuses to generate until all are filled (`proposalChoice`).

The deck is made from Moura's designed `.pptx` with `node scripts/tag-proposal.mjs "<designed deck>" public/templates/proposal/three-plans.pptx three-plans`. Besides the tags, the script turns the essential plan's description, which the PDF export left as three overlapping text boxes, into one paragraph in one box, and widens its title box, so a PDF converted by LibreOffice does not stack the lines. The design's own typo ("esencial") in the notes is left as Moura wrote it.

## The one-plan deck the app ships

`public/templates/proposal/proposal.pptx` is Moura's designed proposal (logo, photo, background, check-list icons), made from the `.pptx` exported from the PDF Moura sends clients, with `scripts/tag-proposal.mjs` (`node scripts/tag-proposal.mjs "<designed deck>" public/templates/proposal/proposal.pptx`). It tags only what changes between proposals: the four lines of the cover (`client`, `project_name`, `city_state`, `date`), the plan's title and description (`plan_title`, `plan_description`), the `price` and the `validity_days` line of the notes. The plan's items, the exclusions, the other notes and the contacts are written in the design, so `plan_items`, `excluded_items`, `notes` and the three `contact_*` tags are unused by this deck (the values stay in `proposalValues` for a deck that wants them). The cover's four lines are separate paragraphs in a smaller type, so a long client or building name keeps all four on the page. `features/documents/lib/fixtures/list-deck.pptx` is a plain deck that uses every tag and lists, kept for the tests of `fillPptx`.
