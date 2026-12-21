import { readToolContext } from "@/lib/toolAccess";
export async function spaceAccess() { const workspace = await readToolContext("space-3d"); return { allowed: !!workspace, signedIn: !!workspace }; }
