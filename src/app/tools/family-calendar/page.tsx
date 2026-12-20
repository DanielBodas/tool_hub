import Link from "next/link";
import { ToolBaseLayout } from "@/components/ToolBaseLayout";
import { familyAccess } from "@/modules/family-calendar/access";
import { FamilyCalendarModule } from "@/modules/family-calendar/FamilyCalendarModule";
import { metadata } from "@/modules/family-calendar/metadata";

export default async function FamilyCalendarPage() {
  const allowed = await familyAccess();
  const previewIntegrations = process.env.VERCEL_ENV === "preview" && process.env.FAMILY_CALENDAR_PROTECTED_PREVIEW === "1";
  return <ToolBaseLayout toolName={metadata.name}>
    {allowed ? <FamilyCalendarModule previewIntegrations={previewIntegrations} /> : <div className="app-panel mx-auto my-6 max-w-sm p-5 text-center">
      <h1 className="text-xl font-bold">Calendario privado</h1>
      <p className="my-3 text-sm text-muted-foreground">Entra en ToolHub con tu cuenta autorizada para abrir el calendario.</p>
      <Link href="/login" className="inline-flex min-h-11 items-center rounded-xl bg-primary px-4 font-semibold text-primary-foreground">Ir a ToolHub</Link>
    </div>}
  </ToolBaseLayout>;
}
