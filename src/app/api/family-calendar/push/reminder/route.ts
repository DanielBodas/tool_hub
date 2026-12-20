import { authorizeReminder, familyPushConfig, runFamilySundayReminder } from "@/modules/family-calendar/pushServer";

export const maxDuration = 60;

export async function POST(request: Request) {
  const config = familyPushConfig();
  if (!config) return new Response(null, { status: 404 });
  if (!authorizeReminder(request, config)) return new Response(null, { status: 401 });
  try {
    return Response.json(await runFamilySundayReminder(config), { headers: { "Cache-Control": "no-store" } });
  } catch {
    return new Response(null, { status: 503 });
  }
}
