import { ToolBaseLayout } from "@/components/ToolBaseLayout";
import { ToolSecurityGate } from "@/components/ToolSecurityGate";
import { spaceAccess } from "@/modules/space-3d/access";
import { Space3DModule } from "@/modules/space-3d/Space3DModule";
import { metadata } from "@/modules/space-3d/metadata";
export default async function SpacePage() {
  const { allowed, signedIn } = await spaceAccess();
  if (!allowed) return <ToolSecurityGate toolId={metadata.id} toolName={metadata.name} userBlocked={signedIn} pinMaxLength={64} />;
  return <ToolBaseLayout toolName={metadata.name}><Space3DModule /></ToolBaseLayout>;
}
