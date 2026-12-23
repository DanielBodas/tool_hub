import { metadata } from "@/modules/tickets/metadata";
import { ToolWorkspace, type ToolPageProps } from "@/components/ToolWorkspace";
import { ToolBaseLayout } from "@/components/ToolBaseLayout";
import { TicketsModule } from "@/modules/tickets/TicketsModule";
export default function Page({ searchParams }: ToolPageProps) {
  return (
    <ToolWorkspace
      toolId="tickets"
      toolName={metadata.name}
      searchParams={searchParams}
    >
      <ToolBaseLayout toolName={metadata.name}>
        <TicketsModule />
      </ToolBaseLayout>
    </ToolWorkspace>
  );
}
