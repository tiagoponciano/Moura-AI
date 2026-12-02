import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { PROPOSAL_KINDS, type ProposalKind } from "../lib/proposal-request";

type ProposalKindFieldProps = {
  value: ProposalKind;
  onChange: (kind: ProposalKind) => void;
};

/** Which proposal template to generate: one plan, or the three plans side by side. */
export function ProposalKindField({ value, onChange }: ProposalKindFieldProps) {
  return (
    <div className="flex flex-col gap-1">
      <Label className="text-xs">Modelo</Label>
      <Select
        value={value}
        onValueChange={(kind) => onChange(kind as ProposalKind)}
      >
        <SelectTrigger aria-label="Modelo">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {PROPOSAL_KINDS.map((kind) => (
            <SelectItem key={kind.id} value={kind.id}>
              {kind.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
