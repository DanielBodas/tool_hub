import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";

export async function familyAccess() {
  const session = await getServerSession(authOptions);
  if (!session?.user || (process.env.NEXTAUTH_SECRET?.length ?? 0) < 24) return false;
  const email = session.user.email?.toLowerCase();
  const allowed = (process.env.FAMILY_CALENDAR_ALLOWED_USERS || "").toLowerCase().split(",").map((v) => v.trim()).filter(Boolean);
  if (email && email !== "admin@example.com" && allowed.includes(email)) return true;
  return session.user.role === "admin" &&
    process.env.FAMILY_CALENDAR_PROTECTED_PREVIEW === "1" &&
    (process.env.VERCEL_ENV === "preview" || !process.env.VERCEL);
}
