import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { PriceTexts } from "../lib/proposal-choice";
import type { ProposalKind } from "../lib/proposal-request";
import { THREE_PLANS } from "../lib/three-plans-proposal";

type ProposalPricesProps = {
  kind: ProposalKind;
  value: PriceTexts;
  onChange: (value: PriceTexts) => void;
};

/** The price fields of the chosen template: one price, or one per plan. */
export function ProposalPrices({ kind, value, onChange }: ProposalPricesProps) {
  const fields =
    kind === "single-plan"
      ? ([["single", "Valor (R$)"]] as const)
      : THREE_PLANS.map((plan) => [plan.id, `${plan.title} (R$)`] as const);

  return (
    <>
      {fields.map(([key, label]) => (
        <div key={key} className="flex flex-col gap-1">
          <Label htmlFor={`proposal-price-${key}`} className="text-xs">
            {label}
          </Label>
          <Input
            id={`proposal-price-${key}`}
            inputMode="decimal"
            placeholder="4.500,00"
            value={value[key]}
            onChange={(event) =>
              onChange({ ...value, [key]: event.target.value })
            }
          />
        </div>
      ))}
    </>
  );
}
