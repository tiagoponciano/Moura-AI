import { DEFAULT_VALIDITY_DAYS } from "./proposal";
import type { ProposalRequestBody } from "./proposal-request";
import { THREE_PLANS } from "./three-plans-proposal";

/** The price fields as typed: one for the one-plan proposal, one per plan for the three-plan one. */
export type PriceTexts = {
  single: string;
  essential: string;
  assisted: string;
  complete: string;
};

export const EMPTY_PRICE_TEXTS: PriceTexts = {
  single: "",
  essential: "",
  assisted: "",
  complete: "",
};

/** The request body without its format: what is on screen. */
export type ProposalChoice =
  | { kind: "single-plan"; planId: string; price: number; validityDays: number }
  | {
      kind: "three-plans";
      prices: Record<(typeof THREE_PLANS)[number]["id"], number>;
      validityDays: number;
    };

/** "4.500,00" as reais, or NaN when it is not a number. */
export function parseReais(text: string): number {
  return Number(text.replace(/\./g, "").replace(",", "."));
}

const isPrice = (reais: number) => Number.isFinite(reais) && reais > 0;

/** What the screen asks for, and whether every price needed for the chosen kind is filled in. */
export function proposalChoice(
  kind: ProposalRequestBody["kind"],
  planId: string,
  texts: PriceTexts,
  validity: string,
): { choice: ProposalChoice; ready: boolean } {
  const validityDays = Number(validity) || DEFAULT_VALIDITY_DAYS;
  if (kind === "single-plan") {
    const price = parseReais(texts.single);
    return {
      choice: { kind, planId, price, validityDays },
      ready: isPrice(price),
    };
  }
  const prices = {
    essential: parseReais(texts.essential),
    assisted: parseReais(texts.assisted),
    complete: parseReais(texts.complete),
  };
  return {
    choice: { kind, prices, validityDays },
    ready: Object.values(prices).every(isPrice),
  };
}
