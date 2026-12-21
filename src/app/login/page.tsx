import { redirect } from "next/navigation";
import { readHubAccess } from "@/lib/hub-access";
import { isPreview, previewCodeEnabled } from "@/lib/access-policy";
import { LoginForm } from "./LoginForm";

export default async function LoginPage() {
  const { allowed } = await readHubAccess();
  if (allowed) redirect("/dashboard");
  return <LoginForm preview={isPreview() || previewCodeEnabled()} />;
}
