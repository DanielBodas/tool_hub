import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { isUserAllowedForTool } from "@/lib/toolAccess";
import { TOOL_ID } from "./model";

export const INVENTORY_COOKIE = `auth_tool_${TOOL_ID}`;
export const PIN_MAX_AGE = 30 * 24 * 60 * 60;
const configuredPin = () => process.env.BABY_INVENTORY_PIN?.trim() || "";
const hasStrongSecret = () => (process.env.NEXTAUTH_SECRET?.length ?? 0) >= 24;
const protectedPreview = () => process.env.VERCEL_ENV === "preview" && process.env.BABY_INVENTORY_PROTECTED_PREVIEW === "1";
const adminConfigured = () => !!process.env.ADMIN_CODE && process.env.ADMIN_CODE !== "1234";

function equals(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

function signature(expiry: string, pin: string) {
  return createHmac("sha256", process.env.NEXTAUTH_SECRET!)
    .update(`${TOOL_ID}:${expiry}:${pin}`).digest("base64url");
}

export function mintInventoryPinCookie(input: string) {
  const pin = configuredPin();
  if (!hasStrongSecret() || pin.length < 16 || !equals(input.trim(), pin)) return null;
  const expiry = String(Math.floor(Date.now() / 1000) + PIN_MAX_AGE);
  return expiry + "." + signature(expiry, pin);
}

function validInventoryPinCookie(cookie?: string) {
  const pin = configuredPin();
  if (!cookie || !hasStrongSecret() || pin.length < 16) return false;
  const parts = cookie.split(".");
  if (parts.length !== 2 || !/^\d{10}$/.test(parts[0]) || Number(parts[0]) <= Math.floor(Date.now() / 1000)) return false;
  return equals(parts[1], signature(parts[0], pin));
}

export async function babyAccess() {
  if (process.env.VERCEL && !hasStrongSecret()) return { signedIn: false, allowed: false };
  const session = await getServerSession(authOptions);
  // Only the branch explicitly protected by Vercel Authentication may trust the legacy panel PIN.
  // Never rely on the default panel code for Production.
  const allowedBySession = !!session && (session.user?.role === "admin"
    ? protectedPreview() || adminConfigured()
    : isUserAllowedForTool(TOOL_ID, session.user?.email, session.user?.role));
  return {
    signedIn: !!session,
    allowed: allowedBySession || validInventoryPinCookie((await cookies()).get(INVENTORY_COOKIE)?.value),
  };
}
