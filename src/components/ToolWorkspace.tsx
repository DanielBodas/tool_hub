import { currentPrincipal, readToolContext, publicWorkspace } from "@/lib/toolAccess";
import { WorkspaceProvider } from "./WorkspaceProvider";
import { ToolSecurityGate } from "./ToolSecurityGate";
import type { ReactNode } from "react";

export type ToolPageProps = { searchParams: Promise<{viewAs?: string | string[]}> };
export async function ToolWorkspace({ toolId, toolName, searchParams, children }: { toolId: string; toolName: string; searchParams: ToolPageProps["searchParams"]; children: ReactNode }) {
  const principal = await currentPrincipal();
  const viewAs = (await searchParams).viewAs;
  const workspace = typeof viewAs === "string" || viewAs === undefined ? await readToolContext(toolId, viewAs, principal) : null;
  if (!workspace) return <ToolSecurityGate toolId={toolId} toolName={toolName} userBlocked={!!principal}/>;
  const info = publicWorkspace(workspace);
  return <WorkspaceProvider key={info.token} info={info}>{children}</WorkspaceProvider>;
}
