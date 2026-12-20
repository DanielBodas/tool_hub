import { randomUUID } from "node:crypto";
import type { Collection } from "mongodb";
import { familyAccess } from "@/modules/family-calendar/access";
import { empty, validCalendar, type FamilyCalendar } from "@/modules/family-calendar/model";

type Stored = FamilyCalendar & { _id: string };
const key = "family-v1";
const reply = (data: object, status = 200) =>
  Response.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
const unauthorized = () => reply({ error: "No tienes acceso al calendario." }, 401);
const conflict = () => reply({ error: "El calendario cambió en otro dispositivo. Vuelve a consultar la versión guardada." }, 409);

async function store(): Promise<Collection<Stored>> {
  const db = process.env.FAMILY_CALENDAR_DB_NAME || (!process.env.VERCEL ? "family_calendar_local" : "");
  if (!/^[\w-]{1,60}$/.test(db) || (process.env.VERCEL && !process.env.MONGODB_URI)) throw new Error("Missing calendar storage configuration");
  const { default: clientPromise } = await import("@/lib/mongodb");
  return (await clientPromise).db(db).collection("calendar");
}

export async function GET() {
  if (!(await familyAccess())) return unauthorized();
  try {
    const saved = await (await store()).findOne({ _id: key });
    return reply(saved ? { schedules: saved.schedules, overrides: saved.overrides, revision: saved.revision, dayTypes: saved.dayTypes ?? [], coordination: saved.coordination ?? {} } : empty);
  } catch {
    return reply({ error: "No se pudo abrir el calendario." }, 503);
  }
}

export async function PUT(request: Request) {
  if (!(await familyAccess())) return unauthorized();
  if (request.headers.get("sec-fetch-site") === "cross-site" ||
      !request.headers.get("content-type")?.startsWith("application/json")) return reply({ error: "Petición no válida." }, 400);
  try {
    const body = await request.text();
    if (body.length > 3_000_000) return reply({ error: "El calendario supera el límite de guardado." }, 413);
    const data: unknown = JSON.parse(body);
    if (!validCalendar(data)) return reply({ error: "Revisa las fechas y el horario." }, 400);
    const collection = await store();
    if (data.revision === null && await collection.findOne({ _id: key })) return conflict();
    const snapshot = { schedules: data.schedules, overrides: data.overrides, dayTypes: data.dayTypes ?? [], revision: randomUUID(),
      ...(data.coordination === undefined ? {} : { coordination: data.coordination }) };
    const result = await collection.updateOne({ _id: key, revision: data.revision }, { $set: snapshot }, { upsert: data.revision === null });
    if (result.modifiedCount !== 1 && !(data.revision === null && result.upsertedCount === 1)) return conflict();
    const coordination = snapshot.coordination ?? (await collection.findOne({ _id: key }))?.coordination ?? {};
    return reply({ ...snapshot, coordination });
  } catch (error) {
    if (error instanceof SyntaxError) return reply({ error: "Petición no válida." }, 400);
    if (error && typeof error === "object" && "code" in error && error.code === 11000) return conflict();
    return reply({ error: "No se pudo guardar. Inténtalo otra vez." }, 503);
  }
}
