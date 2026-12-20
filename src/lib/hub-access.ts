import { cookies } from "next/headers";
import { getServerSession } from "next-auth";
import { authOptions } from "./auth";

/** The existing dashboard gate, shared by the entry routes. */
export async function readHubAccess() {
  const [session, cookieStore] = await Promise.all([getServerSession(authOptions), cookies()]);
  return {
    session,
    cookieStore,
    allowed: !!session || cookieStore.get("auth_dashboard")?.value === "true",
  };
}
