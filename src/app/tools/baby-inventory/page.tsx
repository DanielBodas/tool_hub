import { ToolBaseLayout } from "@/components/ToolBaseLayout";
import { ToolSecurityGate } from "@/components/ToolSecurityGate";
import { BabyInventoryModule } from "@/modules/baby-inventory/BabyInventoryModule";
import { babyAccess } from "@/modules/baby-inventory/access";
import { metadata } from "@/modules/baby-inventory/metadata";

export default async function BabyInventoryPage() {
  const { allowed, signedIn } = await babyAccess();
  if (!allowed) {
    return <ToolSecurityGate toolId={metadata.id} toolName={metadata.name} userBlocked={signedIn} pinMaxLength={64} />;
  }
  return <ToolBaseLayout toolName={metadata.name} shortName="Compras de bebé" deviceInsets>
    <BabyInventoryModule />
  </ToolBaseLayout>;
}
