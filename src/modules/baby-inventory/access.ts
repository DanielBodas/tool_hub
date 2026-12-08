import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { isUserAllowedForTool } from "@/lib/toolAccess";
import { TOOL_ID } from "./model";

export async function babyAccess() {
  if (process.env.VERCEL && (!process.env.NEXTAUTH_SECRET || process.env.NEXTAUTH_SECRET.length < 24)) {
    return { signedIn: false, allowed: false, identity: null };
  }
  const session = await getServerSession(authOptions);
  return {
    signedIn: !!session,
    identity: session ? session.user?.role === "admin" ? "PIN de administrador" : session.user?.email ?? null : null,
    allowed: !!session && (
      session.user?.role === "admin"
        ? !!process.env.ADMIN_CODE && process.env.ADMIN_CODE !== "1234"
        : isUserAllowedForTool(TOOL_ID, session.user?.email, session.user?.role)
    ),
  };
}
