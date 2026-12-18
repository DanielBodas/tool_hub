import { randomUUID } from "node:crypto";
import type { Collection } from "mongodb";
import { babyAccess } from "@/modules/baby-inventory/access";
import { emptyInventory, validInventory, type Inventory } from "@/modules/baby-inventory/model";

type Stored = Inventory & { _id: string };
const key = "household-v1";
const reply = (data: object, status = 200) =>
  Response.json(data, { status, headers: { "Cache-Control": "private, no-store" } });

async function store(): Promise<Collection<Stored>> {
  const db = process.env.BABY_INVENTORY_DB_NAME || (!process.env.VERCEL ? "baby_inventory_local" : "");
  if (!/^[a-zA-Z0-9_-]{1,60}$/.test(db) || (process.env.VERCEL && !process.env.MONGODB_URI)) throw new Error("Missing inventory storage configuration");
  const { default: clientPromise } = await import("@/lib/mongodb");
  return (await clientPromise).db(db).collection("inventory");
}
export async function GET() {
  if (!(await babyAccess()).allowed) return reply({ error: "No tienes acceso." }, 401);
  try {
    const saved = await (await store()).findOne({ _id: key });
    return reply(saved ? { products: saved.products, offers: saved.offers, shops: saved.shops ?? [], revision: saved.revision } : emptyInventory);
  } catch {
    return reply({ error: "No se pudo cargar el inventario." }, 503);
  }
}
export async function PUT(request: Request) {
  if (!(await babyAccess()).allowed) return reply({ error: "No tienes acceso." }, 401);
  if (!request.headers.get("content-type")?.startsWith("application/json") ||
      request.headers.get("sec-fetch-site") === "cross-site") return reply({ error: "Petición no válida." }, 400);
  try {
    const body = await request.text();
    if (body.length > 2_500_000) return reply({ error: "El inventario supera el límite de guardado." }, 413);
    const data: unknown = JSON.parse(body);
    if (!validInventory(data)) return reply({ error: "Revisa las cantidades y fechas antes de guardar." }, 400);
    const collection = await store();
    if (data.revision === null && await collection.findOne({ _id: key })) return conflict();
    const revision = randomUUID();
    const filter = { _id: key, revision: data.revision };
    const snapshot = { products: data.products, offers: data.offers, ...(data.shops === undefined ? {} : { shops: data.shops }), revision };
    const result = await collection.updateOne(filter, { $set: snapshot }, { upsert: data.revision === null });
    const wrote = result.modifiedCount === 1 || (data.revision === null && result.upsertedCount === 1);
    if (!wrote) return conflict();
    return reply(snapshot);
  } catch (error) {
    if (error instanceof SyntaxError) return reply({ error: "Datos no válidos." }, 400);
    if (error && typeof error === "object" && "code" in error && error.code === 11000) return conflict();
    return reply({ error: "No se pudo guardar. No se aplicaron cambios en esta pantalla." }, 503);
  }
}
function conflict() {
  return reply({ error: "El inventario cambió en otro dispositivo. Actualiza la página antes de volver a guardar." }, 409);
}
