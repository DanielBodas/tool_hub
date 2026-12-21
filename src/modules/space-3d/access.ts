import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { loadAllToolEnvs } from "@/lib/env";
import { isUserAllowedForTool } from "@/lib/toolAccess";

export const SPACE_ID = "space-3d";
export const SPACE_COOKIE = "auth_tool_space-3d";
export const SPACE_PIN_AGE = 30 * 24 * 60 * 60;
const configuredPin = () => process.env.SPACE_3D_PIN?.trim() ?? "";
const strongSecret = () => (process.env.NEXTAUTH_SECRET?.length ?? 0) >= 24;
const equal = (a: string, b: string) => {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};
const signature = (expiry: string, pin: string) =>
  createHmac("sha256", process.env.NEXTAUTH_SECRET!).update(`${SPACE_ID}:${expiry}:${pin}`).digest("base64url");
export function mintSpacePin(input: string) {
  loadAllToolEnvs();
  const pin = configuredPin();
  if (!strongSecret() || pin.length < 16 || !equal(input.trim(), pin)) return null;
  const expiry = String(Math.floor(Date.now() / 1000) + SPACE_PIN_AGE);
  return expiry + "." + signature(expiry, pin);
}
function validCookie(value?: string) {
  const pin = configuredPin();
  if (!value || !strongSecret() || pin.length < 16) return false;
  const [expires, sig, ...rest] = value.split(".");
  return !rest.length && !!sig && /^\d{10}$/.test(expires) && Number(expires) > Date.now() / 1000 && equal(sig, signature(expires, pin));
}
export async function spaceAccess() {
  loadAllToolEnvs();
  if (process.env.VERCEL && !strongSecret()) return { signedIn: false, allowed: false };
  const session = await getServerSession(authOptions);
  const adminConfigured = !!process.env.ADMIN_CODE && process.env.ADMIN_CODE !== "1234";
  const allowed = !!session && (session.user.role === "admin"
    ? (adminConfigured || !process.env.VERCEL)
    : isUserAllowedForTool(SPACE_ID, session.user.email, session.user.role));
  return { signedIn: !!session, allowed: allowed || validCookie((await cookies()).get(SPACE_COOKIE)?.value) };
}
