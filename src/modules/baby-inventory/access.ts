import { readToolContext } from "@/lib/toolAccess";
export async function babyAccess() { const workspace = await readToolContext("baby-inventory"); return { allowed: !!workspace, signedIn: !!workspace }; }
