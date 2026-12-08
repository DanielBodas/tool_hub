import { cookies } from "next/headers";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { isUserAllowedForTool } from "@/lib/toolAccess";
import { TOOL_ID } from "./model";
import { DEVICE_COOKIE, deviceFingerprint, deviceIsApproved } from "./device";

export async function babyAccess() {
  if (process.env.VERCEL && (!process.env.NEXTAUTH_SECRET || process.env.NEXTAUTH_SECRET.length < 24)) {
    return { signedIn: false, allowed: false, identity: null, canPair: false, fingerprint: null };
  }
  const session = await getServerSession(authOptions);
  const admin = session?.user?.role === "admin";
  const canPair = !!session && admin;
  const fingerprint = canPair ? deviceFingerprint((await cookies()).get(DEVICE_COOKIE)?.value) : null;
  const configuredAdmin = !!process.env.ADMIN_CODE && process.env.ADMIN_CODE !== "1234";
  return {
    signedIn: !!session,
    identity: session ? admin ? "PIN de administrador" : session.user?.email ?? null : null,
    canPair,
    fingerprint,
    allowed: !!session && (admin
      ? configuredAdmin || (canPair && deviceIsApproved(fingerprint))
      : isUserAllowedForTool(TOOL_ID, session.user?.email, session.user?.role)),
  };
}
