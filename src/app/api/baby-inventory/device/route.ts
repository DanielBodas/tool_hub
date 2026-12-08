import { cookies } from "next/headers";
import { babyAccess } from "@/modules/baby-inventory/access";
import { DEVICE_COOKIE, newDeviceToken } from "@/modules/baby-inventory/device";

export async function POST(request: Request) {
  const { canPair, fingerprint } = await babyAccess();
  if (!canPair || request.headers.get("sec-fetch-site") === "cross-site" ||
      !request.headers.get("content-type")?.startsWith("application/json")) {
    return Response.json({ error: "Entra en ToolHub para vincular este navegador." }, { status: 401 });
  }
  if (!fingerprint) {
    (await cookies()).set(DEVICE_COOKIE, newDeviceToken(), {
      httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict", path: "/", maxAge: 60 * 60 * 24 * 30,
    });
  }
  return Response.json({ ok: true }, { headers: { "Cache-Control": "private, no-store" } });
}
