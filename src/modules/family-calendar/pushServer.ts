import { createHash, timingSafeEqual } from "node:crypto";
import type { Collection } from "mongodb";
import { nextSundayReview, today, type FamilyCalendar } from "./model.ts";

export type DeviceSubscription = { endpoint: string; keys: { p256dh: string; auth: string } };
type Device = DeviceSubscription & { _id: string; owner: string; sentSunday: string | null };
type CalendarSnapshot = FamilyCalendar & { _id: string };
const ownerDigest = (principal: string) => createHash("sha256").update(principal).digest("hex");
const deviceId = (endpoint: string) => createHash("sha256").update(endpoint).digest("hex");
const previewBranch = "dot/family-calendar";

export function validBrowserEndpoint(endpoint: unknown): endpoint is string {
  if (typeof endpoint !== "string" || endpoint.length > 2048) return false;
  try {
    const url = new URL(endpoint);
    if (url.protocol !== "https:" || url.port || url.username || url.password || url.search || url.hash ||
        url.pathname === "/" || url.href !== endpoint) return false;
    return url.hostname === "fcm.googleapis.com" || url.hostname === "updates.push.services.mozilla.com" ||
      url.hostname === "web.push.apple.com" || url.hostname.endsWith(".web.push.apple.com");
  } catch {
    return false;
  }
}

function validKey(value: unknown, length: number, publicKey = false): value is string {
  if (typeof value !== "string" || value.length > Math.ceil(length * 4 / 3) || !/^[\w-]+$/.test(value)) return false;
  const bytes = Buffer.from(value, "base64url");
  return bytes.length === length && bytes.toString("base64url") === value && (!publicKey || bytes[0] === 4);
}

export function asDeviceSubscription(value: unknown): DeviceSubscription | null {
  if (!value || typeof value !== "object" || !("endpoint" in value) || !validBrowserEndpoint(value.endpoint) ||
      !("keys" in value) || !value.keys || typeof value.keys !== "object" ||
      !("p256dh" in value.keys) || !validKey(value.keys.p256dh, 65, true) ||
      !("auth" in value.keys) || !validKey(value.keys.auth, 16)) return null;
  return { endpoint: value.endpoint, keys: { p256dh: value.keys.p256dh, auth: value.keys.auth } };
}

export function familyPushConfig() {
  if (process.env.TOOLHUB_PREVIEW_MONGODB_URI) return null;
  const branch = process.env.VERCEL_GIT_COMMIT_REF;
  const publicKey = process.env.FAMILY_CALENDAR_VAPID_PUBLIC_KEY || "";
  const privateKey = process.env.FAMILY_CALENDAR_VAPID_PRIVATE_KEY || "";
  const cronSecret = process.env.CRON_SECRET || "";
  const database = process.env.FAMILY_CALENDAR_DB_NAME || "";
  if (process.env.VERCEL_ENV !== "preview" || branch !== previewBranch ||
      process.env.FAMILY_CALENDAR_PREVIEW_PUSH !== "1" || process.env.FAMILY_CALENDAR_PROTECTED_PREVIEW !== "1" ||
      !/^[\w-]{1,52}_preview$/.test(database) || cronSecret.length < 32 ||
      !validKey(publicKey, 65, true) || !validKey(privateKey, 32)) return null;
  return { publicKey, privateKey, cronSecret, database };
}
type PushConfig = NonNullable<ReturnType<typeof familyPushConfig>>;

export function authorizeReminder(request: Request, config: PushConfig) {
  const actual = Buffer.from(request.headers.get("authorization") || "");
  const expected = Buffer.from("Bearer " + config.cronSecret);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export function isBrowserJson(request: Request) {
  const origin = request.headers.get("origin");
  const site = request.headers.get("sec-fetch-site");
  return (!origin || origin === new URL(request.url).origin) && (!site || site === "same-origin") &&
    Boolean(request.headers.get("content-type")?.toLowerCase().split(";")[0].trim() === "application/json");
}

export async function signedPushOwner() {
  const [{ familyAccess }, { getServerSession }, { authOptions }] = await Promise.all([
    import("./access"), import("next-auth"), import("@/lib/auth"),
  ]);
  if (!(await familyAccess())) return null;
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) return null;
  const email = session.user.email.trim().toLowerCase();
  return ownerDigest(session.user.role === "admin" && email === "admin@example.com" ? "preview-pin" : email);
}

async function databaseFor(config: PushConfig) {
  if (process.env.VERCEL && !process.env.MONGODB_URI) throw new Error("Missing calendar push database");
  const { default: clientPromise } = await import("@/lib/mongodb");
  return (await clientPromise).db(config.database);
}

async function subscriptions(config: PushConfig): Promise<Collection<Device>> {
  return (await databaseFor(config)).collection("family_push_devices");
}

export async function savePushDevice(config: PushConfig, owner: string, device: DeviceSubscription) {
  const collection = await subscriptions(config);
  const _id = deviceId(device.endpoint);
  // An endpoint is unique and may not be reassigned to a different account.
  const current = await collection.findOne({ _id });
  if (current && current.owner !== owner) return false;
  if (!current) {
    const owned = collection.find({ owner });
    if ((await (typeof owned.limit === "function" ? owned.limit(10) : owned).toArray()).length >= 10) return false;
  }
  await collection.updateOne({ _id, owner }, {
    $set: device,
    ...(current ? {} : { $setOnInsert: { sentSunday: null } }),
  }, { upsert: !current });
  return true;
}

export async function hasPushDevice(config: PushConfig, owner: string, endpoint: string) {
  return Boolean(await (await subscriptions(config)).findOne({ _id: deviceId(endpoint), owner }));
}

export async function removePushDevice(config: PushConfig, owner: string, endpoint: string) {
  await (await subscriptions(config)).deleteOne({ _id: deviceId(endpoint), owner });
}

function isStillAllowed(owner: string) {
  if (owner === ownerDigest("preview-pin")) return process.env.FAMILY_CALENDAR_PROTECTED_PREVIEW === "1";
  return (process.env.FAMILY_CALENDAR_ALLOWED_USERS || "").split(",")
    .map((email) => email.trim().toLowerCase()).filter(Boolean).some((email) => ownerDigest(email) === owner);
}

export async function runFamilySundayReminder(config: PushConfig, current = today()) {
  const result = { sent: 0, skipped: 0, failed: 0 };
  // Do not deliver a late retry on a subsequent day, or let a manual run turn
  // a weekday into a push run. Today is a Madrid civil date.
  if (new Date(current + "T12:00:00Z").getUTCDay() !== 0) return result;
  const database = await databaseFor(config);
  const calendar = await (database.collection("calendar") as Collection<CalendarSnapshot>).findOne({ _id: "family-v1" });
  if (!calendar || nextSundayReview({ ...calendar, coordination: calendar.coordination ?? {} }, current) !== current) return result;

  const collection: Collection<Device> = database.collection("family_push_devices");
  const devices = await collection.find({}).toArray();
  if (!devices.length) return result;
  const { default: webPush } = await import("web-push");
  const payload = JSON.stringify({ title: "Calendario familiar", body: "Hay algo pendiente de coordinar esta semana." });
  for (const device of devices) {
    const valid = asDeviceSubscription(device);
    if (!valid || !isStillAllowed(device.owner) || device.sentSunday === current) {
      result.skipped++;
      continue;
    }
    const claim = await collection.updateOne({ _id: device._id, owner: device.owner, sentSunday: device.sentSunday }, { $set: { sentSunday: current } });
    if (claim.modifiedCount !== 1) {
      result.skipped++;
      continue;
    }
    try {
      // web-push uses https.request directly and rejects 3xx, without following
      // a redirect to any other host. Validate the stored endpoint before use.
      await webPush.sendNotification(valid, payload, {
        TTL: 3_600, timeout: 5_000, urgency: "normal", topic: "family-sunday",
        vapidDetails: {
          subject: "https://tool-hub-git-dot-family-calendar-danielbodas-projects.vercel.app",
          publicKey: config.publicKey, privateKey: config.privateKey,
        },
      });
      result.sent++;
    } catch (error) {
      const status = error && typeof error === "object" && "statusCode" in error ? error.statusCode : null;
      if (status === 404 || status === 410) {
        await collection.deleteOne({ _id: device._id, owner: device.owner, sentSunday: current });
      }
      result.failed++;
    }
  }
  return result;
}
