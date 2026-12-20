// Service worker is scoped to this tool, with no offline caching.
const scope = "/tools/family-calendar";
const api = "/api/family-calendar/push";
export type FamilyPushState = { publicKey: string | null; subscribed: boolean };

export function supportsFamilyPush() {
  return typeof window !== "undefined" && window.isSecureContext && "serviceWorker" in navigator &&
    "PushManager" in window && "Notification" in window;
}

async function ownRegistration() {
  const registration = await navigator.serviceWorker.getRegistration(scope);
  if (!registration || registration.scope !== new URL(scope, location.origin).href) return undefined;
  return registration;
}

async function post(data: object) {
  const response = await fetch(api, {
    method: "POST", cache: "no-store", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "No se pudo actualizar el aviso.");
  return result as { subscribed: boolean };
}

export async function getFamilyPushState(): Promise<FamilyPushState> {
  const response = await fetch(api, { cache: "no-store" });
  if (!response.ok) return { publicKey: null, subscribed: false };
  const { publicKey } = await response.json() as { publicKey: string | null };
  if (!publicKey || !supportsFamilyPush()) return { publicKey, subscribed: false };
  const device = await (await ownRegistration())?.pushManager.getSubscription();
  const status = device ? await post({ action: "status", endpoint: device.endpoint }) : null;
  return { publicKey, subscribed: status?.subscribed ?? false };
}

function applicationKey(value: string) {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  return Uint8Array.from(atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, "=")), (char) => char.charCodeAt(0));
}

async function waitForActivation(registration: ServiceWorkerRegistration) {
  if (registration.active?.state === "activated") return;
  const worker = registration.installing || registration.waiting || registration.active;
  if (!worker) throw new Error("No se pudo preparar el aviso en este dispositivo.");
  await new Promise<void>((resolve, reject) => {
    const finish = (error?: Error) => {
      clearTimeout(timer);
      worker.removeEventListener("statechange", change);
      if (error) reject(error); else resolve();
    };
    const change = () => {
      if (worker.state === "activated") finish();
      else if (worker.state === "redundant") finish(new Error("No se pudo preparar el aviso en este dispositivo."));
    };
    const timer = setTimeout(() => finish(new Error("El navegador tardó demasiado al activar el aviso.")), 12_000);
    worker.addEventListener("statechange", change);
    change();
  });
}

export async function enableFamilyPush(publicKey: string) {
  if (!supportsFamilyPush()) throw new Error("En iPhone, abre el calendario desde su icono en la pantalla de inicio.");
  // Run permission request directly within the caller's tap, before any async web request.
  const permission = await Notification.requestPermission();
  if (permission !== "granted") throw new Error("Activa las notificaciones de esta app para recibir el aviso.");
  const registration = await navigator.serviceWorker.register("/family-calendar-sw.js", { scope });
  await waitForActivation(registration);
  const previous = await registration.pushManager.getSubscription();
  const device = previous ?? await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: applicationKey(publicKey) });
  try {
    await post({ action: "register", subscription: device.toJSON() });
  } catch (error) {
    if (!previous) await device.unsubscribe().catch(() => undefined);
    throw error;
  }
}

export async function disableFamilyPush() {
  if (!supportsFamilyPush()) return;
  const registration = await ownRegistration();
  const device = await registration?.pushManager.getSubscription();
  if (!device) return;
  await post({ action: "unregister", endpoint: device.endpoint });
  await device.unsubscribe();
}
