import "server-only";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { ConversationGuide } from "../lib/conversation-steps";
import type { TemplateEntry, TemplateSchema } from "../lib/templates";

const PUBLIC = join(process.cwd(), "public");

const readPublic = (path: string) => readFile(join(PUBLIC, path));

async function loadIndexEntry(id: string) {
  const index = JSON.parse(
    (await readPublic("templates/index.json")).toString(),
  ) as TemplateEntry[];
  return index.find((template) => template.id === id);
}

/** Server-only. A template's hand-written conversation guide, if it has one. */
export async function loadTemplateGuide(
  id: string,
): Promise<ConversationGuide | undefined> {
  const entry = await loadIndexEntry(id);
  if (!entry?.guide) return undefined;
  return JSON.parse((await readPublic(entry.guide)).toString());
}

/** Server-only. The deck bundled with the app, used until an admin uploads one. */
export const loadBundledProposalTemplate = () =>
  readPublic("templates/proposal/proposal.pptx");

/** Server-only. The three-plan deck. Always the bundled one: admins upload only the one-plan deck. */
export const loadThreePlansTemplate = () =>
  readPublic("templates/proposal/three-plans.pptx");

/** The object the admin's deck is kept under in the `proposal-template` bucket. */
export const PROPOSAL_TEMPLATE_OBJECT = "proposal.pptx";

type Supabase = NonNullable<
  Awaited<ReturnType<typeof createSupabaseServerClient>>
>;

/**
 * Server-only. Moura's proposal deck, with its `{{tags}}`: the one an admin
 * uploaded when there is one, the bundled one otherwise or when the upload
 * cannot be read.
 */
export async function loadProposalTemplate(
  supabase: Supabase,
): Promise<Uint8Array> {
  const { data: row, error: rowError } = await supabase
    .from("proposal_template")
    .select("id")
    .maybeSingle();
  if (rowError) {
    console.error("Failed to look up the proposal template", rowError.message);
  }
  if (row) {
    const { data, error } = await supabase.storage
      .from("proposal-template")
      .download(PROPOSAL_TEMPLATE_OBJECT);
    if (data) return new Uint8Array(await data.arrayBuffer());
    console.error("Failed to read the uploaded proposal template", error);
  }
  return loadBundledProposalTemplate();
}

/**
 * Server-only. A template's entry, schema and file. The id is only compared to
 * `index.json`, and the paths come from that file, never from the request.
 */
export async function loadTemplateFiles(id: string) {
  const entry = await loadIndexEntry(id);
  if (!entry) return undefined;

  const [schema, docx] = await Promise.all([
    readPublic(entry.schema),
    readPublic(entry.file),
  ]);
  return {
    entry,
    schema: JSON.parse(schema.toString()) as TemplateSchema,
    docx,
  };
}
