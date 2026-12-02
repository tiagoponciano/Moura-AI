"use client";

import { Eye, FileDown, Loader2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { type Project } from "@/lib/projects/project";
import { useProposal } from "../hooks/use-proposal";
import { PDF_ENABLED } from "../lib/pdf-enabled";
import { EMPTY_PRICE_TEXTS, proposalChoice } from "../lib/proposal-choice";
import { DEFAULT_VALIDITY_DAYS, PROPOSAL_PLANS } from "../lib/proposal";
import type { ProposalKind } from "../lib/proposal-request";
import { PlanField } from "./plan-field";
import { ProposalKindField } from "./proposal-kind-field";
import { ProposalPrices } from "./proposal-prices";
import { ProposalPreviewPane } from "./proposal-preview-pane";
import { ProposalSummary } from "./proposal-summary";

type ProposalFormProps = { project: Project };

/** The commercial proposal of a project: the choices and downloads on the left, the PDF preview beside them. */
export function ProposalForm({ project }: ProposalFormProps) {
  const [kind, setKind] = useState<ProposalKind>("single-plan");
  const [planId, setPlanId] = useState(PROPOSAL_PLANS[0].id);
  const [prices, setPrices] = useState(EMPTY_PRICE_TEXTS);
  const [validity, setValidity] = useState(String(DEFAULT_VALIDITY_DAYS));
  const { choice, ready } = proposalChoice(kind, planId, prices, validity);

  const { busy, error, note, preview, stale, run } = useProposal(
    project,
    choice,
  );
  const idle = busy === undefined;

  return (
    <div className="grid min-h-0 flex-1 gap-6 lg:grid-cols-[minmax(300px,380px)_minmax(0,1fr)]">
      <div className="flex flex-col gap-5">
        <div className="grid gap-3">
          <ProposalKindField value={kind} onChange={setKind} />
          {kind === "single-plan" && (
            <PlanField value={planId} onChange={setPlanId} />
          )}
          <div className="grid grid-cols-2 gap-3">
            <ProposalPrices kind={kind} value={prices} onChange={setPrices} />
            <div className="flex flex-col gap-1">
              <Label htmlFor="proposal-validity" className="text-xs">
                Validade (dias)
              </Label>
              <Input
                id="proposal-validity"
                inputMode="numeric"
                value={validity}
                onChange={(event) => setValidity(event.target.value)}
              />
            </div>
          </div>
        </div>
        <ProposalSummary project={project} />
        <div className="flex flex-col gap-2">
          {PDF_ENABLED && (
            <Button
              type="button"
              disabled={!ready || !idle}
              onClick={() => run("pdf", "preview")}
            >
              {busy === "pdf" ? <Loader2 className="animate-spin" /> : <Eye />}
              {preview ? "Atualizar prévia" : "Ver prévia"}
            </Button>
          )}
          <div className="grid grid-cols-2 gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={!ready || !idle}
              onClick={() => run("pptx", "download")}
            >
              <FileDown />
              Baixar .pptx
            </Button>
            {PDF_ENABLED && (
              <Button
                type="button"
                variant="outline"
                disabled={!ready || !idle}
                onClick={() => run("pdf", "download")}
              >
                <FileDown />
                Baixar PDF
              </Button>
            )}
          </div>
        </div>
        {note && <p className="text-xs text-muted-foreground">{note}</p>}
        {error && (
          <p role="alert" className="text-xs text-destructive">
            {error}
          </p>
        )}
      </div>
      <ProposalPreviewPane
        url={preview?.url}
        stale={stale}
        loading={busy === "pdf"}
        available={PDF_ENABLED}
      />
    </div>
  );
}
