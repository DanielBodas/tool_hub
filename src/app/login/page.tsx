import { redirect } from "next/navigation";
import { readHubAccess } from "@/lib/hub-access";
import { LoginForm } from "./LoginForm";

export default async function LoginPage() {
  const { allowed } = await readHubAccess();
  if (allowed) redirect("/dashboard");
  return <LoginForm />;
}
