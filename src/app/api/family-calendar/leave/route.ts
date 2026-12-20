import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { isUserAllowedForTool } from "@/lib/toolAccess";
import { familyAccess } from "@/modules/family-calendar/access";
import { previewLeaveDays, previewLeaveRange, type PreviewLeaveSourceRow } from "@/modules/family-calendar/leaveRead";

const previewDatabase = "toolhub_calendar_leave_demo";
const previewBranch = "dot/family-calendar";
const json = (body: object, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const range = previewLeaveRange(params.get("from"), params.get("to"));
  try {
    if (!await familyAccess()) return json({ error: "No tienes acceso al calendario." }, 401);
    const user = (await getServerSession(authOptions))?.user;
    const email = user?.email?.trim().toLowerCase();
    const ownerEmail = process.env.FAMILY_CALENDAR_LEAVE_OWNER_EMAIL?.trim().toLowerCase();
    const mappedAdmin = user?.role === "admin" && email === "admin@example.com";
    const mappedOwner = user?.role !== "admin" && !!email && email === ownerEmail;
    if (!email || (!mappedAdmin && !mappedOwner) || !isUserAllowedForTool("baby-leave-planner", email, user?.role)) {
      return json({ error: "No tienes acceso al permiso desde el calendario." }, 403);
    }
    const vercel = process.env.VERCEL === "1";
    if (process.env.FAMILY_CALENDAR_PROTECTED_PREVIEW !== "1" ||
        process.env.VERCEL_ENV !== "preview" ||
        process.env.BABY_LEAVE_PLANNER_DB_NAME !== previewDatabase ||
        (vercel && (process.env.VERCEL_GIT_COMMIT_REF !== previewBranch || !process.env.MONGODB_URI))) {
      return json({ error: "La consulta del permiso solo está habilitada en su vista previa." }, 403);
    }
    if (!range) return json({ error: "Selecciona un intervalo de hasta 42 días." }, 400);

    const client = await (await import("@/lib/mongodb")).default;
    const filter = { userId: email, person: "Padre", type: "Permiso Nacimiento" };
    // MongoDB limits the date range before reading; the local fixture mock only supports equality matches.
    const rows = await client.db(previewDatabase).collection("events").find(
      vercel ? { ...filter, date: { $gte: range.from, $lte: range.to } } : filter,
      { projection: { _id: 0, date: 1, person: 1, type: 1, userId: 1 } },
    ).toArray() as PreviewLeaveSourceRow[];
    return json({ days: previewLeaveDays(rows, email, range) });
  } catch {
    return json({ error: "No se pudo consultar el permiso." }, 503);
  }
}
