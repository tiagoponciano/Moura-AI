# Document filling

How the Documentos module (`/documents`) works now: template registry, chat extraction, the editable form panel and how a filled form reaches generation. For developers adding templates or extending the flow.

## What this is

The user picks a template, describes the property in a chat, and downloads the original form as a PDF or `.docx` with the blanks filled in. The LLM only extracts values into a JSON object through the `fill_fields` tool; `docxtemplater` writes them into the template on the server.

Invariants:

- The LLM never produces document content. Anything outside a `{{tag}}` in the `.docx` is copied byte-for-byte.
- The template's `.schema.json` is the single source of truth for field names, types and requiredness — for the tool input, the panel, and pre-render validation.
- Form state lives only in the `useDocumentFilling` hook (`hooks/use-document-filling.ts`) and is never saved; reloading or switching templates discards it. The conversation is saved per template when chat history is available (`client/docs/chat-history.md`), and reopening it refills only the fields the tool extracted.

## Surface

### Files under `client/public/templates/`

| Path                         | Purpose                                                                  |
| ---------------------------- | ------------------------------------------------------------------------ |
| `index.json`                 | Array of `TemplateEntry`; populates the picker and the selector          |
| `<group>/<name>.docx`        | Original template with `{{tags}}` (`cbmsc/` for fire-department annexes) |
| `<group>/<name>.schema.json` | Field definitions (`TemplateSchema`)                                     |
| `proposal/`                  | Reserved for the commercial proposal; empty                              |

### HTTP

| Method            | Path                                  | Caller               | Returns                                                                                                                                                                                                                                                                          |
| ----------------- | ------------------------------------- | -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET`             | `/api/documents/forms`                | `useCbmscForms`      | `{ forms }`, the active official CBMSC forms; see `client/docs/cbmsc-forms-catalog.md`                                                                                                                                                                                           |
| `GET`             | `/api/documents/forms/:docId/version` | `useFormAssistant`   | `{ textHash }` of the live form; see `cbmsc-form-templates.md`                                                                                                                                                                                                                   |
| `POST`            | `/api/documents/chat`                 | `Chat` component     | AI SDK UI message stream (SSE). `500` with a Portuguese "Nenhum modelo de IA configurado…" message when no model is configured on `/admin` (see `client/docs/llm-configuration.md`); `400`/`413`/`429` from the request checks and quota in `client/docs/chat-request-limits.md` |
| `POST`            | `/api/documents/generate`             | `useDocumentFilling` | The PDF or `.docx`; see `document-generation.md`                                                                                                                                                                                                                                 |
| `GET`, `POST`     | `/api/documents/projects`             | `useProjects`        | See `project-fields.md`                                                                                                                                                                                                                                                          |
| `PATCH`, `DELETE` | `/api/documents/projects/[id]`        | `useProjects`        | `PATCH { name?, data? }` → `{ project }`; `DELETE` → `204`, archives. Errors: 400 for the body or an id that is not a uuid, 404 `Project not found` (also for an archived one), 500 `Failed to update the project` or `Failed to archive the project`                            |

Requires a signed-in, approved user (`client/docs/authentication.md`); without Supabase it answers 503. The route takes the `schema` sent by the client after checking its shape (`documentsChatBody`), not against the template files.

### Library (`client/features/documents/lib/`)

| Export                | Signature                                           | Contract                                                                                                     |
| --------------------- | --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `FILL_FIELDS_TOOL`    | `"fill_fields"`                                     | Tool name shared by the route and the hook                                                                   |
| `loadTemplateIndex`   | `() => Promise<TemplateEntry[]>`                    | Fetches `/templates/index.json`, `cache: "no-store"`; throws on non-2xx                                      |
| `loadTemplateSchema`  | `(template) => Promise<TemplateSchema>`             | Fetches `template.schema`; throws on non-2xx                                                                 |
| `schemaToZod`         | `(schema, "extraction" \| "document") => ZodObject` | See rules below                                                                                              |
| `DATE_PATTERN`        | `RegExp`                                            | `^\d{2}\/\d{2}\/\d{4}$`                                                                                      |
| `isEmptyValue`        | `(value) => boolean`                                | `undefined`, or a string that is empty after trimming                                                        |
| `pickExtractedValues` | `(schema, output) => FieldValues`                   | Filters a tool output down to schema fields with non-empty scalar values                                     |
| `requiredProgress`    | `(schema, values) => { filled, total }`             | Counts required fields considered filled                                                                     |
| `validateForDocument` | `(schema, values) => DocumentValidation`            | `{ ok: true, values }` with empty values dropped and unset booleans as `false`, or `{ ok: false, problems }` |
| `renderDocx`          | `(template, schema, values) => Uint8Array`          | Pure; see `document-generation.md`                                                                           |

Source tracking is app-wide, shared with Classificação, in `client/lib/field-sources.ts`: `recordSources(sources, names, source)` returns a copy of `sources` with each name set to `"assistant"` or `"user"`; `sourceTag(source, value)` returns `undefined` when there is no source or the value is `undefined` or a blank string, otherwise `"IA"` for `assistant` and `"editado"` for `user`. The pill itself is `SourceTagBadge` (`client/components/shared/source-tag-badge.tsx`).

### Feature layout (`client/features/documents/`)

`app/(app)/documents/page.tsx` renders only `DocumentWorkspace` (imported from `@/features/documents`) in a full-height column with no padding and no `PageHeader`, because the top bar breadcrumb already names the page; `app/api/documents/chat/route.ts` declares `maxDuration = 60` and re-exports `handleDocumentsChat` (from `@/features/documents/server`) as `POST`. Everything else lives in the feature:

| File                                                                              | Role                                                                                                                                                          |
| --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `index.ts`                                                                        | Public client entry: exports `DocumentWorkspace` only                                                                                                         |
| `server/index.ts`                                                                 | Public server entry: exports the chat, forms, form version and generate handlers                                                                              |
| `server/generate-handler.ts`, `server/pdf-service.ts`, `server/template-files.ts` | Generation; see `document-generation.md`                                                                                                                      |
| `server/chat-handler.ts`                                                          | Validates the request, streams the model and defines the `fill_fields` tool                                                                                   |
| `server/forms-handler.ts`                                                         | `GET /api/documents/forms`: the active CBMSC forms                                                                                                            |
| `server/instructions.ts`                                                          | `buildInstructions(templateId, schema)`: the system prompt                                                                                                    |
| `hooks/use-cbmsc-forms.ts`                                                        | The CBMSC form catalog                                                                                                                                        |
| `hooks/use-form-assistant.ts`                                                     | Compares a form's template to the live Google Doc                                                                                                             |
| `hooks/use-document-filling.ts`                                                   | Composes the workspace state: template list, schema, values, field sources and the chat's tool result                                                         |
| `hooks/use-pdf-preview.ts`                                                        | The PDF preview: generates it, drops a stale one, ignores late answers                                                                                        |
| `hooks/use-saved-fillings.ts`                                                     | What was saved for each form of the project, and saving the open form                                                                                         |
| `hooks/use-form-export.ts`                                                        | Validates before a document is made, keeps what is wrong, makes the PDF or the .docx                                                                          |
| `lib/load-form-data.ts`                                                           | Loads a form's fields and guide and fills it from the project and what was saved                                                                              |
| `components/document-workspace.tsx`                                               | Client entry point; switches between picker, loading state and chat + form panel; holds the narrow-screen tab                                                 |
| `components/forms-home.tsx`                                                       | The page with no form open: the project bar, then the forms table, the project data or the proposal                                                           |
| `components/project-bar.tsx`                                                      | Project search button, new-project button, view buttons and the project menu                                                                                  |
| `components/shared/project-search-dialog.tsx` (app-wide)                          | Dialog that finds a project by name, city, occupancy or client, each result with its city, occupancy and client under the name; arrows move, Enter opens      |
| `components/shared/project-actions.tsx`                                           | The project menu: rename and archive, each behind a dialog                                                                                                    |
| `lib/projects/filter-projects.ts` (app-wide)                                      | Name filter for the search, ignoring case and accents, every word must match                                                                                  |
| `lib/projects/selection.ts` (app-wide)                                            | Remembers the chosen project in the browser so the other tabs open on it; `useProjects` reads it once the list loads and drops it if the project was archived |
| `components/new-project-dialog.tsx`                                               | Dialog that asks for a project name and shows the creation error                                                                                              |
| `components/shared/project-data-table.tsx` (app-wide)                             | "Dados do projeto": a table of the groups of shared fields, each edited in a dialog with "Salvar" (also used on the project's page)                           |
| `components/form-chat-title.tsx`                                                  | Chat title: form name, project and back button                                                                                                                |
| `components/forms-list.tsx`                                                       | Loads the catalog, shows the table and opens a form's preview in a dialog                                                                                     |
| `components/forms-table.tsx`, `forms-columns.tsx`                                 | The TanStack table: search, filter, sort, pages                                                                                                               |
| `lib/forms-table.ts`                                                              | Rows (form, template, last save in the project), filters, sort and search for the table                                                                       |
| `components/cbmsc-form-preview.tsx`                                               | Google's preview iframe with the fill, download and open actions                                                                                              |
| `components/assistant-button.tsx`                                                 | "Preencher com o assistente"; disabled, saying why, when it cannot be used                                                                                    |
| `components/form-panel.tsx`                                                       | Segmented progress header, `FieldList`, `GenerationProblems` and `GenerationActions`                                                                          |
| `components/field-list.tsx`                                                       | Fields grouped under "Obrigatórios" / "Opcionais", status dot; `{{tag}}` shown on label hover                                                                 |
| `components/field-control.tsx`                                                    | The input for one field, chosen by `type`, without border or background                                                                                       |
| `components/generation-problems.tsx`                                              | "Corrija antes de gerar" list; renders nothing when empty                                                                                                     |
| `components/generation-actions.tsx`                                               | Panel footer: PDF download and open, "Gerar PDF", "Baixar .docx"                                                                                              |
| `lib/cbmsc-forms.ts`                                                              | `fetchCbmscForms` and `filterForms`                                                                                                                           |
| `lib/`                                                                            | Pure logic and data access listed above; no React                                                                                                             |

The chat is the shared `Chat` (`components/chat/chat.tsx`): props `endpoint`, `body?`, `onToolResult?(toolName, output)`, `placeholder?`, `emptyState?`, `history?`, `title?`, `className?`. The workspace passes `title={<TemplateSelect …/>}`, so the template switcher replaces the "Moura AI" label in the chat header, and `className="rounded-none border-0 bg-transparent"`, so the chat has no card frame and sits on the page background. It also passes `history={{ module: "documents", context: { templateId } }}`, which enables "Histórico" and attachments when Supabase is configured. `body` is sent with every message; `onToolResult` fires once per tool call id when the part reaches `output-available`; the empty state shows only the avatar and `emptyState`, and the `placeholder` carries the example message.

## Data shapes

```jsonc
// index.json entry
{
  "id": "in-1-anexo-d",                                  // used in the file name and as the Chat key
  "name": "IN 1 – Anexo D – Consulta técnica",                   // chat title (shown to users)
  "type": "docx",                                   // only value supported
  "file": "/templates/cbmsc/in-1-anexo-d.docx",          // path under public/, leading slash
  "schema": "/templates/cbmsc/in-1-anexo-d.schema.json"
}

// schema field
{
  "name": "area_m2",          // must equal the tag name in the .docx; snake_case English
  "type": "number",           // "string" | "number" | "date" | "boolean" | "choice"
  "label": "Área construída (m²)", // required; panel label and generation problems, Portuguese, 1–80 chars
  "description": "Área total construída do imóvel, em metros quadrados", // LLM hint + panel tooltip, Portuguese
  "required": true            // optional, defaults to false
}

// POST /api/documents/chat body (built by Chat + AI SDK transport)
{
  "id": "3b241101-…", "trigger": "submit-message",  // added by the AI SDK; id = the chat's UUID, used to save it
  "messages": [/* UIMessage[] */],
  "templateId": "in-1-anexo-d",
  "schema": { "fields": [/* … */] }
}

// fill_fields tool input === tool output (execute echoes it)
{ "company_name": "Padaria Silva", "area_m2": 750, "floor_count": 2 }   // any subset of fields
```

Value types in form state (`FieldValues`): `string` for `string` and `date`, `number` for `number`, `boolean` for `boolean`, `undefined` for empty. Numbers are plain (`750`, not `"750 m²"`); dates are `DD/MM/AAAA` strings.

The committed templates and their fields are listed in `cbmsc-form-templates.md`.

## Rules and behavior

### `schemaToZod`

| `type`    | `extraction` mode              | `document` mode            |
| --------- | ------------------------------ | -------------------------- |
| `string`  | `z.string()`                   | `z.string().trim().min(1)` |
| `number`  | `z.number()`                   | same                       |
| `boolean` | `z.boolean()`                  | same                       |
| `choice`  | `z.enum(option values)`        | same                       |
| `date`    | string matching `DATE_PATTERN` | same                       |

Every field is `.optional()` in `extraction`. In `document`, only fields with `required: true` are required. `description` is attached via `.describe()` and reaches the model through the tool's JSON Schema (dates get ` (formato DD/MM/AAAA)` appended). The generated object has `additionalProperties: false`.

### Chat route

1. Reject with 500 if no AI provider is configured, 400 if `schema.fields` is empty.
2. Model: `resolveChatModel()`, the provider and model saved on `/admin` (see `client/docs/llm-configuration.md`).
3. System instructions are in English and list every field as `name (type, required): description`. They require: never invent data, ask when information is missing, omit unknown fields, call `fill_fields` with new or corrected fields only, plain numbers, `DD/MM/AAAA` dates, and always reply in Brazilian Portuguese.
4. `fill_fields` runs server-side and returns its input unchanged. `stopWhen: isStepCount(5)` lets the model reply in text after the tool call within the same request.
5. Stream errors are forwarded to the client with the raw error message (not masked).
6. When history is available, the chat is saved with `module: "documents"` and `context: { templateId }` once the response finishes (`chatPersistence`, see `client/docs/chat-history.md`).

### Merging tool output into the form (`handleToolResult`)

1. Ignore results from tools other than `fill_fields`.
2. `pickExtractedValues`: keep only keys present in the current schema whose value is a string, number or boolean and not empty/whitespace.
3. Shallow-merge into the current values; extracted keys overwrite, untouched keys keep their value (including manual edits).
4. Mark every extracted key as written by `assistant` (`recordSources`).
5. Clear the "Corrija antes de gerar" list.

### Form panel

| `type`    | Control                                                              | Missing highlight (after a generate attempt) | Filled check                   |
| --------- | -------------------------------------------------------------------- | -------------------------------------------- | ------------------------------ |
| `string`  | auto-growing `Textarea` (newlines become line breaks in the `.docx`) | required and empty/whitespace                | non-empty                      |
| `number`  | `Input type="number"`; unparsable or empty → `undefined`             | required and empty                           | has a number                   |
| `date`    | `Input` text, placeholder `DD/MM/AAAA`; not validated while typing   | required and empty                           | non-empty (format not checked) |
| `boolean` | `Switch`                                                             | never (a boolean always has a value)         | never                          |
| `choice`  | `Select`                                                             | never required by generated forms            | never                          |

Fields are listed in schema order inside two groups, "Obrigatórios" (`required: true`) and "Opcionais"; a group with no fields is not rendered, and there is no `*` required mark. Each field is a row: status dot, the `label`, an optional source tag, and the control. Hovering the label shows the `description` and the `{{name}}` tag. Controls have no border, background or focus ring of their own; the row turns `muted` on hover and `accent` while its control has focus. Empty text, number and date controls show the placeholder "Não informado" (`DD/MM/AAAA` for dates).

| Dot                               | When                                      |
| --------------------------------- | ----------------------------------------- |
| Filled `success`                  | "Filled check" above                      |
| Outlined `destructive`, red label | "Missing highlight" above                 |
| Outlined `input`                  | Every other case, including every boolean |

The source tag is `sourceTag(sources[name], value)`: "IA" (`accent`) when the last write came from `fill_fields`, "editado" (`muted`) when it came from the panel, nothing while the value is empty. Any edit in the panel, including typing the same value or toggling a switch, marks the field as `user`; a later `fill_fields` result for that field marks it `assistant` again. Sources reset with the template. Reopening a saved chat replays its tool results, so the fields it fills are tagged "IA".

`FieldList` receives `showMissing` once "Gerar PDF" or "Baixar .docx" has been clicked for the current template, so a fresh form shows no red marks. Selecting another template resets it.

The panel header shows `<filled> de <total> obrigatórios` and one segment per required field (`requiredProgress`), the first `<filled>` segments in `success`. The segments are not tied to specific fields: they count, in order, how many are filled. A required field counts as filled when it is a `boolean` (always) or its value is not empty — the same emptiness rule as the highlight, not full validation: a malformed date still counts as filled. With no required fields no segments are drawn. Under the button, "Baixa o .docx com o layout original do modelo." is static text.

### Generating

The panel footer generates a PDF, by itself once the assistant completes the required fields or through "Gerar PDF", and offers "Baixar .docx". `validateForDocument` sets every `boolean` field the user never toggled to `false` (the switch already shows "Não"), drops empty values and validates with `schemaToZod(schema, "document")`. On a click, a failure lists one line per field: `<label>: obrigatório` when the value is missing, otherwise `<label>: <zod message>` (e.g. `Use o formato DD/MM/AAAA`). Rendering, the PDF microservice and the file name are in `document-generation.md`.

### Template lifecycle

With no form open, the page holds only `FormsHome`: the project bar (`ProjectBar`) on top, then the "Formulários" table, the project data or the proposal. The table (`FormsTable`) lists the official forms by IN and annex with the columns Formulário, Assistente ("Disponível" when the form has a tagged copy) and Iniciado em (the last save of that form in the selected project), a search box (IN, annex or name), the filters Todos, Iniciados and Com assistente with their counts, sorting on Formulário and Iniciado em, and twelve rows a page. A row opens Google's live preview in a dialog (`CbmscFormPreview`) with the assistant, download and Google Docs actions; the assistant button there is where the version check applies. Without Supabase the page says "Anexos do CBMSC em breve". Choosing a prepared form replaces this with the chat and form panel; the chat title has a back button that returns to the table.

Projects are shared by every approved user (`20261105000200_projects.sql` and `20261108000000_projects_rename_archive.sql`: approved users read, add, rename and archive; nobody deletes, and only `name` and `archived_at` are writable). `GET` and `POST /api/documents/projects` list them by name and create one from `{ name }` (1–120 characters after trimming), and a new project becomes the current one. The list hides archived projects. The buttons next to the picker rename the current project (the new name shows in the chat title) or archive it after a confirmation, which clears the selection. A project holds only its name, and the current one lasts until the page reloads and shows in the chat title. It does not fill any field. The current project fills the fields it knows when a form opens; see `project-fields.md`.

From `lg` (1024px) up, the chat and a 360px form panel sit side by side, separated by the panel's left border. Below `lg`, only one is shown at a time and `WorkspaceTabs` (`client/components/shared/workspace-tabs.tsx`, shared with Classificação) switches between "Conversa" and "Campos <filled>/<total>"; the tab starts on "Conversa", is not reset when the template changes, and tool results fill the fields while the "Campos" tab is hidden.

Selecting a template resets values, problems, the generate-attempt flag and the schema, then loads the new schema. The `Chat` is keyed by template id, so switching templates starts an empty conversation. "Nova conversa" clears only the chat, not the fields. "Histórico" lists only chats held with the selected template; reopening one merges its extracted values over the current fields.

## What this does NOT do

- No server-side rendering of documents and no storage of generated files. Files attached in the chat are stored but not read by the model or used to fill fields.
- The LLM does not see the current panel values. Manual edits are not sent back to the model; it may re-send a field the user has corrected, overwriting the edit.
- No support for loops, conditionals or images in templates beyond what plain docxtemplater tags allow. `{{#field}}` sections receive formatted strings (`"Não"` is truthy), so boolean conditionals do not work as expected.
- `.pptx` (commercial proposal) is not supported; `public/templates/proposal/` is empty.
- No validation that every `{{tag}}` in the `.docx` has a schema field. Tags without a value render as empty strings.
- The file name only uses `company_name`. A template without that field always downloads as `<id>.docx`.

## Gotchas

- **Every chat message answers 400 after adding a template** → a field in its `.schema.json` has no `label` (or one over 80 characters), and `documentsChatBody` uses strict objects. → Give every field a short `label`.
- **Restyling the chat for Documentos also changes Classificação** → `Chat` is shared, and Classificação still shows it as a framed card in a side column. → Change the documents look through the `className` and `title` props in `DocumentWorkspace`, not inside `components/chat/`.
- **Tag renders empty in the output** → tag name differs from the schema `name` (typo, accent, different case) or Word split the tag with formatting. → Retype the whole tag in one go with uniform formatting; check spelling against the schema.
- **A 500 from `POST /api/documents/generate`** → docxtemplater threw while parsing (unbalanced `{{`, or a tag split by a field code). → Retype the tag in the template in one go; `template-files.test.ts` catches this for committed templates.
- **Tags with inner spaces** → `{{ field }}` works only because of the custom trimming parser in `renderDocx`; docxtemplater's default parser would look up `" field "` and render empty.
- **New template does not show up** → `index.json` is invalid JSON, still uses the old Portuguese keys (`nome`, `arquivo`), or `file`/`schema` lack the leading `/`. The page shows "Não foi possível carregar…" or the card has no label.
- **Chat shows `Erro: …` immediately** → no model configured on `/admin` ("Nenhum modelo de IA configurado…"), a wrong key, or an invalid model id; provider messages are shown as-is.
- **Number typed as `750,5` in the panel** → `type="number"` inputs follow the browser locale; an unparsable value becomes empty and the field is flagged as missing.

## Setup

- Supabase configured with `SUPABASE_SERVICE_ROLE_KEY`, and a provider, model and key saved on `/admin`; see `.env.example` at the repo root and `client/docs/llm-configuration.md`.

## Checking building data against the norms

The documents route adds a second tool to the assistant: `check_building`, provided by the classification module (`features/classification/server/check-building.ts`) and passed in by `app/api/documents/chat/route.ts` through `createDocumentsChatHandler(extraTools)`. The assistant calls it when the user states the occupation division, area, height, storeys, people, special risks or the risk level of the building. The tool runs the classification rules over what was stated and returns the risk level with its process and source, what is still missing, and the conflicts: a declared risk that differs from the one the norm gives, or an activity that points to another division. It records nothing in the form and decides nothing the rules do not: with answers missing it returns `pending` and the list of what to ask, and for a division without rules it returns `not_covered`. Rule 8 of the instructions tells the assistant to report a conflict, cite the source and ask before recording the conflicting value. The forms still name their fields per template, so the tool takes the building data in its own terms and the assistant, not the code, links them to the form's fields.

Once the risk is settled the tool also returns `systems`: the fire protection systems the rules say are `required` (each with its printed source), those `not_required`, and those in `needs_info`, plus `provisional` while a rule that took part is not yet approved. The answers the rules still need come back in `questions`, each with the `fact` it is recorded under and the question to ask; the assistant asks them all together in one message (first the division, since the tool returns only the questions that apply to it, and with them the risk I exemption and the basement, which the rules ask next) and calls the tool again with the same data plus `answers` (and `unknown` for a "não sei"). Answers go through the same registry as the Classification chat (`pickAnswers`), so a value of the wrong type is dropped and the question stays open. A form field ties itself to a system by naming its id in the description ("Id do sistema: extinguishers"), and the instructions tell the assistant to fill those fields from `systems` only: true for a required system, false for one not required, nothing for one that waits. The RPCI's table (IN 1, Annex C) does this for fourteen systems; its two "Outros" cells have no system and are left to the user.

## Keeping the document in the project

When a project is chosen, "Baixar .docx" also keeps the `.docx` in the project's files (kind `form`), after the download, and the proposal download keeps its `.pptx` as `proposal`. A failure does not hold the download back: the panel notice says "O documento foi baixado, mas não foi guardado no projeto.", and the proposal view shows a short note. See `features/projects/docs/project-files.md`.

## Preview and approval

With PDF output on, once the required fields are complete the PDF is made by itself and the panel footer offers "Ver prévia e aprovar" instead of a plain download (`PreviewDialog`). The dialog shows the PDF as it will come out beside what the document carries: each filled field with the tag of where its value came from (IA, editado or projeto), and a notice listing any required field still empty (`reviewSummary` in `lib/review-summary.ts`; a switch nobody touched prints "Não" and is not missing, as when the document is made). "Voltar e editar" closes it; "Aprovar e baixar PDF" is disabled while a required field is missing, and downloads **the PDF that was previewed**, not a new one, and keeps that same file in the chosen project (`approvePdf` in `lib/approve-pdf.ts`, `usePdfApproval`). When it cannot be kept the dialog says the PDF was downloaded but not kept. "Baixar .docx" stays in the footer, with no preview. Without PDF output (`NEXT_PUBLIC_PDF_ENABLED`) there is no preview: only the `.docx`. The dialog also lists **the norm passages the assistant read in this chat** ("Normas consultadas": the instruction, the article or annex page and an excerpt), taken from the results of `search_norm` and `read_norm_text` (`addConsulted` in `lib/consulted-norms.ts`, kept by `useConsultedNorms` per form, at most twelve). Each has "Confere", which marks it, and "Não confere", which takes it off the list, closes the dialog and sends the assistant a message to search again with other words (through the `outbox` of `Chat`, sent once when the chat is free). Marking is not required to approve. The assistant itself ends a reply with "Está certo? Posso gerar?" only when no required field is missing, so the chat is not interrupted before then. The approval and the marks are not stored anywhere.
