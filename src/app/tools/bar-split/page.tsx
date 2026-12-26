import { ToolBaseLayout } from "@/components/ToolBaseLayout";
import { ToolWorkspace, type ToolPageProps } from "@/components/ToolWorkspace";
import { BarSplitModule } from "@/modules/bar-split/BarSplitModule";
import { metadata } from "@/modules/bar-split/metadata";

export default async function Page({ searchParams }: ToolPageProps) {
  return <ToolWorkspace toolId={metadata.id} toolName={metadata.name} searchParams={searchParams}>
    <ToolBaseLayout toolName={metadata.name}><BarSplitModule /></ToolBaseLayout>
  </ToolWorkspace>;
}
