import { ToolWorkspace, type ToolPageProps } from "@/components/ToolWorkspace";
import { ToolBaseLayout } from "@/components/ToolBaseLayout";
import { TicketsModule } from "@/modules/tickets/TicketsModule";
export default function Page({ searchParams }: ToolPageProps) {
  return (
    <ToolWorkspace
      toolId="tickets"
      toolName="AfterBuy"
      searchParams={searchParams}
    >
      <ToolBaseLayout toolName="AfterBuy">
        <TicketsModule />
      </ToolBaseLayout>
    </ToolWorkspace>
  );
}
