import { redirect } from "next/navigation";
import { readHubAccess } from "@/lib/hub-access";

export default async function IndexPage() {
  const { allowed } = await readHubAccess();
  redirect(allowed ? "/dashboard" : "/login");
}
