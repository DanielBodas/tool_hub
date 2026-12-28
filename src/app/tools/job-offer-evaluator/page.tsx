import { ToolBaseLayout } from "@/components/ToolBaseLayout";
import { ToolWorkspace, type ToolPageProps } from "@/components/ToolWorkspace";
import { JobOfferEvaluatorModule } from "@/modules/job-offer-evaluator/JobOfferEvaluatorModule";
import { metadata } from "@/modules/job-offer-evaluator/metadata";
export default async function Page({ searchParams }: ToolPageProps) {
  return <ToolWorkspace toolId={metadata.id} toolName={metadata.name} searchParams={searchParams}>
    <ToolBaseLayout toolName={metadata.name} shortName={metadata.shortName} deviceInsets><JobOfferEvaluatorModule previewExample={process.env.VERCEL_ENV==="preview"&&process.env.VERCEL_GIT_COMMIT_REF==="feature/job-opportunity-tracker"}/></ToolBaseLayout>
  </ToolWorkspace>;
}
