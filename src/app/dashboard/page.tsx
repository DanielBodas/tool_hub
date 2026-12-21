import { getTools } from "@/config/tools";
import { redirect } from "next/navigation";
import { readHubAccess } from "@/lib/hub-access";
import { readPolicy, visibleTools } from "@/lib/toolAccess";
import DashboardStore from "./DashboardStore";
export default async function DashboardPage() {
  const { principal } = await readHubAccess();
  if (!principal) redirect("/login");
  const registry = await getTools();
  let ids: string[] = [];
  if (principal.admin) ids = registry.map(t => t.id);
  else try { ids = visibleTools(await readPolicy(), principal, registry.map(t => t.id)); } catch {}
  const tools = registry.filter(t => ids.includes(t.id)).map(({id,name,shortName,description,category,href}) => ({id,name,shortName,description,category,href}));
  return <DashboardStore tools={tools}/>;
}
