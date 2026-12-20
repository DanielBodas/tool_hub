import { asDeviceSubscription, familyPushConfig, hasPushDevice, isBrowserJson, removePushDevice, savePushDevice, signedPushOwner, validBrowserEndpoint } from "@/modules/family-calendar/pushServer";

const reply = (data: object, status = 200) =>
  Response.json(data, { status, headers: { "Cache-Control": "private, no-store" } });

export async function GET() {
  const config = familyPushConfig();
  if (!config) return reply({ publicKey: null });
  if (!(await signedPushOwner())) return reply({ error: "No tienes acceso al calendario." }, 401);
  return reply({ publicKey: config.publicKey });
}

export async function POST(request: Request) {
  const config = familyPushConfig();
  if (!config) return reply({ error: "Los avisos no están activos en esta versión." }, 404);
  if (!isBrowserJson(request)) return reply({ error: "Petición no válida." }, 400);
  const owner = await signedPushOwner();
  if (!owner) return reply({ error: "No tienes acceso al calendario." }, 401);
  try {
    const raw = await request.text();
    if (raw.length > 8_192) return reply({ error: "Petición demasiado grande." }, 413);
    const data: unknown = JSON.parse(raw);
    if (!data || typeof data !== "object" || !("action" in data)) return reply({ error: "Petición no válida." }, 400);
    if (data.action === "register" && "subscription" in data) {
      const subscription = asDeviceSubscription(data.subscription);
      if (!subscription) return reply({ error: "El navegador no ha proporcionado una suscripción válida." }, 400);
      if (!(await savePushDevice(config, owner, subscription))) return reply({ error: "No se pudo vincular este dispositivo." }, 409);
      return reply({ subscribed: true });
    }
    if (!("endpoint" in data) || !validBrowserEndpoint(data.endpoint)) return reply({ error: "Suscripción no válida." }, 400);
    if (data.action === "status") return reply({ subscribed: await hasPushDevice(config, owner, data.endpoint) });
    if (data.action === "unregister") {
      await removePushDevice(config, owner, data.endpoint);
      return reply({ subscribed: false });
    }
    return reply({ error: "Petición no válida." }, 400);
  } catch (error) {
    if (error instanceof SyntaxError) return reply({ error: "Petición no válida." }, 400);
    return reply({ error: "No se pudo actualizar este aviso." }, 503);
  }
}
