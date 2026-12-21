import { redirect } from "next/navigation";
import { currentPrincipal, readPolicy } from "@/lib/toolAccess";
import { getTools } from "@/config/tools";
import { isPreview } from "@/lib/access-policy";
import AdminAccess from "./AdminAccess";
export default async function AdminPage() {
  const principal = await currentPrincipal();
  if (!principal) redirect("/login");
  if (!principal.admin) redirect("/dashboard");
  const registry = (await getTools()).map(({id,name,category})=>({id,name,category}));
  try {
    const policy = await readPolicy();
    return <AdminAccess initial={policy} registry={registry} adminEmail={principal.email} preview={isPreview()}/>;
  } catch {
    return <div className="mx-auto max-w-lg p-5"><h1 className="text-xl font-bold">Administración</h1><p role="alert" className="mt-3 text-sm text-muted-foreground">No se pudo conectar al almacenamiento de permisos. No se han aplicado cambios.</p></div>;
  }
}
