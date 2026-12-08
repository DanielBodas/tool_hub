import Link from "next/link";
import { ToolBaseLayout } from "@/components/ToolBaseLayout";
import { BabyInventoryModule } from "@/modules/baby-inventory/BabyInventoryModule";
import { PairDevice } from "@/modules/baby-inventory/PairDevice";
import { babyAccess } from "@/modules/baby-inventory/access";

export default async function BabyInventoryPage() {
  const { allowed, signedIn, identity, canPair, fingerprint } = await babyAccess();
  return <ToolBaseLayout toolName="Inventario y ofertas de bebé" shortName="Compras de bebé" deviceInsets>
    {allowed ? <BabyInventoryModule /> : <div className="mx-auto mt-12 max-w-sm rounded-2xl border border-border bg-card p-6 text-center">
      <h1 className="text-xl font-bold">Inventario privado</h1>
      <p className="mt-2 text-sm text-muted-foreground">{signedIn ? "Esta sesión no tiene acceso al inventario." : "Entra con tu cuenta de ToolHub para ver el inventario."}</p>
      {identity && <p className="mt-2 break-all text-sm font-semibold">Sesión: {identity}</p>}
      {canPair && <PairDevice fingerprint={fingerprint} />}
      {signedIn && !canPair && <p className="mt-2 text-sm text-muted-foreground">Para cambiar de cuenta, sal de ToolHub con el icono de arriba y vuelve a entrar.</p>}
      <Link href={signedIn ? "/dashboard" : "/login"} className="mt-4 inline-flex min-h-11 items-center rounded-xl bg-primary px-4 font-bold text-primary-foreground">{signedIn ? "Volver al panel" : "Iniciar sesión"}</Link>
    </div>}
  </ToolBaseLayout>;
}
