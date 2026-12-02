import { describe, expect, it } from "vitest";
import {
  EMPTY_PRICE_TEXTS,
  parseReais,
  proposalChoice,
} from "./proposal-choice";

describe("parseReais", () => {
  it("reads thousands dots and a decimal comma", () => {
    expect(parseReais("4.500,00")).toBe(4500);
  });

  it("is not a number for text", () => {
    expect(parseReais("abc")).toBeNaN();
  });
});

describe("proposalChoice", () => {
  it("is ready for one plan once its price is typed", () => {
    expect(
      proposalChoice("single-plan", "p", EMPTY_PRICE_TEXTS, "10").ready,
    ).toBe(false);
    const { choice, ready } = proposalChoice(
      "single-plan",
      "p",
      { ...EMPTY_PRICE_TEXTS, single: "1.500,00" },
      "10",
    );
    expect(ready).toBe(true);
    expect(choice).toEqual({
      kind: "single-plan",
      planId: "p",
      price: 1500,
      validityDays: 10,
    });
  });

  it("needs all three prices for the three-plan proposal", () => {
    const texts = { ...EMPTY_PRICE_TEXTS, essential: "1", assisted: "2" };
    expect(proposalChoice("three-plans", "p", texts, "10").ready).toBe(false);
    const full = proposalChoice(
      "three-plans",
      "p",
      { ...texts, complete: "3,5" },
      "30",
    );
    expect(full.ready).toBe(true);
    expect(full.choice).toEqual({
      kind: "three-plans",
      prices: { essential: 1, assisted: 2, complete: 3.5 },
      validityDays: 30,
    });
  });

  it("ignores the other kind's prices", () => {
    const texts = { ...EMPTY_PRICE_TEXTS, single: "100" };
    expect(proposalChoice("three-plans", "p", texts, "10").ready).toBe(false);
  });

  it("falls back to the default validity when it is not a number", () => {
    expect(
      proposalChoice("single-plan", "p", EMPTY_PRICE_TEXTS, "x").choice
        .validityDays,
    ).toBe(10);
  });
});
