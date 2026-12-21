import { ToolBaseLayout } from "@/components/ToolBaseLayout";
import { ToolWorkspace, type ToolPageProps } from "@/components/ToolWorkspace";
import { JobOfferEvaluatorModule } from "@/modules/job-offer-evaluator/JobOfferEvaluatorModule";
import { metadata } from "@/modules/job-offer-evaluator/metadata";
export default async function Page({ searchParams }: ToolPageProps) {
  return <ToolWorkspace toolId={metadata.id} toolName={metadata.name} searchParams={searchParams}>
    <ToolBaseLayout toolName="Evaluador de Ofertas de Empleo" shortName="Ofertas de empleo" deviceInsets><JobOfferEvaluatorModule /></ToolBaseLayout>
  </ToolWorkspace>;
}
