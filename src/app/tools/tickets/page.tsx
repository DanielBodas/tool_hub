import { ToolWorkspace, type ToolPageProps } from "@/components/ToolWorkspace";
import { ToolBaseLayout } from "@/components/ToolBaseLayout";
import { TicketsModule } from "@/modules/tickets/TicketsModule";
export default function Page({ searchParams }: ToolPageProps) {
  return (
    <ToolWorkspace
      toolId="tickets"
      toolName="Tickets y garantías"
      searchParams={searchParams}
    >
      <ToolBaseLayout toolName="Tickets y garantías">
        <TicketsModule />
      </ToolBaseLayout>
    </ToolWorkspace>
  );
}
