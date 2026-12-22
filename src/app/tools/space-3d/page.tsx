import { ToolBaseLayout } from "@/components/ToolBaseLayout";
import { ToolWorkspace, type ToolPageProps } from "@/components/ToolWorkspace";
import { Space3DModule } from "@/modules/space-3d/Space3DModule";
import { metadata } from "@/modules/space-3d/metadata";
export default async function Page({ searchParams }: ToolPageProps) {
  return <ToolWorkspace toolId={metadata.id} toolName={metadata.name} searchParams={searchParams}>
    <ToolBaseLayout toolName={metadata.name} fullViewport><Space3DModule /></ToolBaseLayout>
  </ToolWorkspace>;
}

