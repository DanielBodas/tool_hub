import { ToolBaseLayout } from "@/components/ToolBaseLayout";
import { ToolWorkspace, type ToolPageProps } from "@/components/ToolWorkspace";
import { BabyInventoryModule } from "@/modules/baby-inventory/BabyInventoryModule";
import { metadata } from "@/modules/baby-inventory/metadata";
export default async function Page({ searchParams }: ToolPageProps) {
  return <ToolWorkspace toolId={metadata.id} toolName={metadata.name} searchParams={searchParams}>
    <ToolBaseLayout toolName={metadata.name} shortName={metadata.shortName} deviceInsets><BabyInventoryModule /></ToolBaseLayout>
  </ToolWorkspace>;
}
