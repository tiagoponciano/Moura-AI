import { z } from "zod";
import { type ProjectData } from "@/lib/projects/project";
import { proposalBody, proposalValues } from "./proposal";
import { threePlansBody, threePlansValues } from "./three-plans-proposal";

/** The two proposal templates the app offers. */
export const PROPOSAL_KINDS = [
  { id: "single-plan", label: "Um plano" },
  { id: "three-plans", label: "Três planos" },
] as const;

export type ProposalKind = (typeof PROPOSAL_KINDS)[number]["id"];

/** Body of `POST /api/documents/projects/:id/proposal`: the kind says which template and which fields. */
export const proposalRequestBody = z.discriminatedUnion("kind", [
  proposalBody,
  threePlansBody,
]);

export type ProposalRequestBody = z.infer<typeof proposalRequestBody>;

/** The value of every tag of the deck the request's kind is filled into. */
export function proposalRequestValues(
  project: { name: string; data: ProjectData },
  request: ProposalRequestBody,
  today: Date,
) {
  return request.kind === "single-plan"
    ? proposalValues(project, request, today)
    : threePlansValues(project, request, today);
}
