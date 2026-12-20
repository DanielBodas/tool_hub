import { getTools } from "@/config/tools";
import { redirect } from "next/navigation";
import { readHubAccess } from "@/lib/hub-access";
import { isToolVisibleForUser } from "@/lib/toolAccess";
import DashboardStore from "./DashboardStore";

export default async function DashboardPage() {
  const { allowed, session, cookieStore } = await readHubAccess();
  if (!allowed) redirect("/login");

  const tools = (await getTools())
    .filter(({ id }) => isToolVisibleForUser(id, session?.user?.email, session?.user?.role, cookieStore))
    .map(({ id, name, shortName, description, category, href }) => ({ id, name, shortName, description, category, href }));

  return <DashboardStore tools={tools} />;
}
