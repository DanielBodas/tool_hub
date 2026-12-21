import { ToolBaseLayout } from "@/components/ToolBaseLayout";
import { ToolWorkspace, type ToolPageProps } from "@/components/ToolWorkspace";
import { FinanceTrackerModule } from "@/modules/finance-tracker/FinanceTrackerModule";
import { metadata } from "@/modules/finance-tracker/metadata";
export default async function Page({ searchParams }: ToolPageProps) {
  return <ToolWorkspace toolId={metadata.id} toolName={metadata.name} searchParams={searchParams}>
    <ToolBaseLayout toolName="Gestor Financiero"><FinanceTrackerModule /></ToolBaseLayout>
  </ToolWorkspace>;
}
