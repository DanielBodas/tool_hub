import { ToolBaseLayout } from "@/components/ToolBaseLayout";
import { ToolWorkspace, type ToolPageProps } from "@/components/ToolWorkspace";
import { FamilyCalendarModule } from "@/modules/family-calendar/FamilyCalendarModule";
import { metadata } from "@/modules/family-calendar/metadata";
export default async function Page({ searchParams }: ToolPageProps) {
  return <ToolWorkspace toolId={metadata.id} toolName={metadata.name} searchParams={searchParams}>
    <ToolBaseLayout toolName={metadata.name}><FamilyCalendarModule /></ToolBaseLayout>
  </ToolWorkspace>;
}
