import type { Database } from "@/lib/supabase/database.types";
import type { CbmscForm, SiteCheck, SiteForm } from "./types";

type FormKey = Pick<CbmscForm, "normative" | "annex" | "name">;

/** IN number, then annex (single letters before two letters), then name. */
export function compareForms(a: FormKey, b: FormKey): number {
  return (
    a.normative - b.normative ||
    a.annex.length - b.annex.length ||
    a.annex.localeCompare(b.annex) ||
    a.name.localeCompare(b.name, "pt-BR")
  );
}

/** The INs the app offers; the site check ignores the forms of every other IN. */
const TRACKED_NORMATIVES = [1, 2, 7, 9, 10, 15, 24, 27, 28];

/** `null` (a title outside the pattern) stays tracked so an admin sees it. */
export const isTrackedNormative = (normative: number | null) =>
  normative === null || TRACKED_NORMATIVES.includes(normative);

export type NormativeGroup<T> = { normative: number; forms: T[] };

/** Forms grouped by IN, groups and forms in `compareForms` order. */
export function groupByNormative<T extends FormKey>(
  forms: T[],
): NormativeGroup<T>[] {
  const groups: NormativeGroup<T>[] = [];
  for (const form of [...forms].sort(compareForms)) {
    const last = groups.at(-1);
    if (last?.normative === form.normative) last.forms.push(form);
    else groups.push({ normative: form.normative, forms: [form] });
  }
  return groups;
}

export const formLabel = (form: Pick<CbmscForm, "normative" | "annex">) =>
  `IN ${form.normative} · Anexo ${form.annex}`;

export const FORM_COLUMNS = "google_doc_id, normative, annex, name, active";

type FormRow = Pick<
  Database["public"]["Tables"]["cbmsc_forms"]["Row"],
  "google_doc_id" | "normative" | "annex" | "name" | "active"
>;

export const fromFormRow = (row: FormRow): CbmscForm => ({
  googleDocId: row.google_doc_id,
  normative: row.normative,
  annex: row.annex,
  name: row.name,
  active: row.active,
});

export const fromSiteCheckRow = (
  row: Database["public"]["Tables"]["cbmsc_site_check"]["Row"],
): SiteCheck => ({
  checkedAt: row.checked_at,
  status: row.status,
  failures: row.failures,
  forms: row.forms as SiteForm[],
});
