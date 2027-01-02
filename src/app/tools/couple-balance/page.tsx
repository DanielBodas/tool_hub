import { metadata } from "@/modules/couple-balance/metadata";
import { ToolWorkspace, type ToolPageProps } from "@/components/ToolWorkspace";
import { ToolBaseLayout } from "@/components/ToolBaseLayout";
import { CoupleBalanceModule } from "@/modules/couple-balance/CoupleBalanceModule";

export default function Page({ searchParams }: ToolPageProps) {
  return (
    <ToolWorkspace toolId={metadata.id} toolName={metadata.name} searchParams={searchParams}>
      <ToolBaseLayout toolName={metadata.name} fullViewport>
        <CoupleBalanceModule />
      </ToolBaseLayout>
    </ToolWorkspace>
  );
}
