import { z } from "zod";
import { type ProjectData } from "@/lib/projects/project";
import {
  DEFAULT_VALIDITY_DAYS,
  formatDate,
  formatPrice,
  proposalParties,
} from "./proposal";

/** The three plans of the comparison proposal, in the order the deck shows them. */
export const THREE_PLANS = [
  { id: "essential", title: "ESSENCIAL" },
  { id: "assisted", title: "REGULARIZAÇÃO ASSISTIDA" },
  { id: "complete", title: "GESTÃO COMPLETA DE PREVENÇÃO" },
] as const;

const price = z.number().positive().max(10_000_000);

/** Body of `POST /api/documents/projects/:id/proposal` for the three-plan proposal: one price per plan. */
export const threePlansBody = z.strictObject({
  kind: z.literal("three-plans"),
  prices: z.strictObject({
    essential: price,
    assisted: price,
    complete: price,
  }),
  validityDays: z.number().int().min(1).max(90).default(DEFAULT_VALIDITY_DAYS),
  format: z.enum(["pptx", "pdf"]),
});

export type ThreePlansRequest = z.infer<typeof threePlansBody>;

/** The value of every tag of the three-plan deck, from the project's shared data and the prices chosen. */
export function threePlansValues(
  project: { name: string; data: ProjectData },
  request: ThreePlansRequest,
  today: Date,
) {
  const parties = proposalParties(project);
  return {
    client: parties.client,
    project_name: parties.projectName,
    city_state: parties.city,
    date: formatDate(today),
    price_essential: formatPrice(request.prices.essential),
    price_assisted: formatPrice(request.prices.assisted),
    price_complete: formatPrice(request.prices.complete),
    validity_days: String(request.validityDays),
  };
}
