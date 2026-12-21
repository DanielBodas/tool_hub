import { ToolBaseLayout } from "@/components/ToolBaseLayout";
import { ToolWorkspace, type ToolPageProps } from "@/components/ToolWorkspace";
import { BabyWeightTrackerModule } from "@/modules/baby-weight-tracker/BabyWeightTrackerModule";
import { metadata } from "@/modules/baby-weight-tracker/metadata";
export default async function Page({ searchParams }: ToolPageProps) {
  return <ToolWorkspace toolId={metadata.id} toolName={metadata.name} searchParams={searchParams}>
    <ToolBaseLayout toolName="Seguimiento de Peso"><BabyWeightTrackerModule /></ToolBaseLayout>
  </ToolWorkspace>;
}
