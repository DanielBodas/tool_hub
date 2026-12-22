import { randomUUID } from "node:crypto";
import { authorizeTool, toolDatabase } from "@/lib/toolAccess";
import type { Workspace } from "@/lib/access-policy";
import type { Collection } from "mongodb";
import { billData, validBillData, validId, type Bill } from "@/modules/bar-split/model";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Stored = Omit<Bill, "id"> & { _id: string };
const reply = (data: object, status = 200) => Response.json(data, { status, headers: { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
const forbidden = () => reply({ error: "No tienes acceso a BarSplit." }, 403);
const invalid = () => reply({ error: "Datos no válidos." }, 400);
const conflict = () => reply({ error: "La cuenta ha cambiado en otro dispositivo. Actualiza antes de volver a guardar." }, 409);
const unavailable = () => reply({ error: "No se ha podido guardar o recuperar la cuenta." }, 503);
async function collection(workspace: Workspace): Promise<Collection<Stored>> {
  return (await toolDatabase(workspace, process.env.BAR_SPLIT_DB_NAME || "toolhub_barsplit")).collection("bills");
}
function publicBill(doc: Stored): Bill {
  return { ...billData(doc), id: doc._id, createdAt: doc.createdAt, updatedAt: doc.updatedAt, revision: doc.revision };
}
async function body(request: Request) {
  if (!request.headers.get("content-type")?.startsWith("application/json") || request.headers.get("sec-fetch-site") === "cross-site") throw new SyntaxError();
  const raw = await request.text();
  if (raw.length > 1_000_000) throw new RangeError();
  const value: unknown = JSON.parse(raw);
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new SyntaxError();
  return value as Record<string, unknown>;
}
function bad(error: unknown) {
  return error instanceof SyntaxError ? invalid() : error instanceof RangeError ? reply({ error: "La cuenta supera el tamaño permitido." }, 413) : unavailable();
}
export async function GET(request: Request) {
  const scope = await authorizeTool("bar-split", request);
  if (!scope) return forbidden();
  try {
    const query = (await collection(scope)).find({});
    // The local framework fallback exposes only toArray; hosted MongoDB uses a bounded cursor.
    const docs = typeof query.sort === "function" ? await query.sort({ updatedAt: -1 }).limit(200).toArray() : (await query.toArray()).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 200);
    return reply({ bills: docs.map(publicBill) });
  } catch { return unavailable(); }
}
export async function POST(request: Request) {
  const scope = await authorizeTool("bar-split", request);
  if (!scope || scope.readOnly) return forbidden();
  try {
    const data = await body(request);
    if (!validBillData(data)) return invalid();
    const now = new Date().toISOString();
    const doc: Stored = { ...billData(data), _id: randomUUID(), revision: 1, createdAt: now, updatedAt: now };
    const { _id, ...fields } = doc;
    await (await collection(scope)).updateOne({ _id }, { $set: fields }, { upsert: true });
    return reply({ bill: publicBill(doc) }, 201);
  } catch (error) { return bad(error); }
}
export async function PUT(request: Request) {
  const scope = await authorizeTool("bar-split", request);
  if (!scope || scope.readOnly) return forbidden();
  try {
    const data = await body(request), { id, revision } = data;
    if (!validId(id) || typeof revision !== "number" || !Number.isSafeInteger(revision) || revision < 1 || !validBillData(data)) return invalid();
    const bills = await collection(scope);
    const previous = await bills.findOne({ _id: id, revision });
    if (!previous) return conflict();
    const fields = { ...billData(data), updatedAt: new Date().toISOString(), revision: revision + 1 };
    const result = await bills.updateOne({ _id: id, revision }, { $set: fields });
    return result.modifiedCount === 1 ? reply({ bill: publicBill({ ...previous, ...fields }) }) : conflict();
  } catch (error) { return bad(error); }
}
export async function DELETE(request: Request) {
  const scope = await authorizeTool("bar-split", request);
  if (!scope || scope.readOnly) return forbidden();
  try {
    const data = await body(request);
    if (!validId(data.id) || typeof data.revision !== "number" || !Number.isSafeInteger(data.revision) || data.revision < 1) return invalid();
    const result = await (await collection(scope)).deleteOne({ _id: data.id, revision: data.revision });
    return result.deletedCount ? reply({ ok: true }) : conflict();
  } catch (error) { return bad(error); }
}
