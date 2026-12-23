import { authorizeTool, toolDatabase } from "@/lib/toolAccess";
import type { Workspace } from "@/lib/access-policy";
import { randomUUID } from "node:crypto";
import type { Collection } from "mongodb";
import { CHUNK_BYTES, chunkLength, textField, validId, validSize, validateGlbHeader, type ModelVersion } from "@/modules/space-3d/model";
import { versionFloor, versionNumbers } from "@/modules/space-3d/versioning";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Stored = Omit<ModelVersion, "id" | "versionNumber"> & { _id: string; versionNumber?: number; state: "uploading" | "ready" };
type Counter = { _id: string; last: number };
type Chunk = { _id: string; modelId: string; index: number; data: string; bytes: number };
const reply = (data: object, status = 200) => Response.json(data, { status, headers: { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
const forbidden = () => reply({ error: "No tienes acceso a Espacio 3D." }, 401);
const invalid = (error = "Petición no válida.") => reply({ error }, 400);
const missing = () => reply({ error: "Modelo no encontrado." }, 404);
const unavailable = () => reply({ error: "No se pudo acceder al almacenamiento de Espacio 3D." }, 503);
function mutation(request: Request) {
  return request.headers.get("sec-fetch-site") !== "cross-site" && request.headers.get("content-type")?.startsWith("application/json");
}
async function store(access: Workspace): Promise<{ models: Collection<Stored>; chunks: Collection<Chunk>; counters: Collection<Counter> }> {
  const name = process.env.SPACE_3D_DB_NAME || "toolhub_space3d";
  if (!/^[\w-]{1,45}$/.test(name) || (process.env.VERCEL && !(process.env.VERCEL_ENV === "preview" ? process.env.TOOLHUB_PREVIEW_MONGODB_URI : process.env.MONGODB_URI))) throw new Error("Missing storage configuration");
  const db = await toolDatabase(access, name);
  return { models: db.collection("models"), chunks: db.collection("model_chunks"), counters: db.collection("version_counters") };
}
function publicVersion(model: Stored, versionNumber: number): ModelVersion {
  return { id: model._id, projectId: model.projectId, name: model.name, note: model.note, label: model.label, versionNumber, filename: model.filename,
    size: model.size, createdAt: model.createdAt, updatedAt: model.updatedAt };
}
function byProject(rows: Stored[]) {
  const groups = new Map<string, Stored[]>();
  for (const row of rows) {
    const group = groups.get(row.projectId) ?? [];
    group.push(row);
    groups.set(row.projectId, group);
  }
  return groups;
}

/** Persist legacy ordinals before deleting or reserving a new ordinal.
 * The counter lives in the same authorized namespace and never decreases. */
async function prepareCounter(models: Collection<Stored>, counters: Collection<Counter>, projectId: string) {
  const rows = await models.find({ projectId }).toArray();
  const numbers = versionNumbers(rows);
  for (const row of rows) {
    if (row.versionNumber === undefined) {
      await models.updateOne({ _id: row._id, versionNumber: { $exists: false } }, { $set: { versionNumber: numbers.get(row._id)! } });
    }
  }
  const floor = versionFloor(numbers.values());
  try {
    await counters.updateOne({ _id: projectId }, { $max: { last: floor } }, { upsert: true });
  } catch (error) {
    // Concurrent first writes can race on the unique _id; update the winner.
    if (!(error && typeof error === "object" && "code" in error && error.code === 11000)) throw error;
    await counters.updateOne({ _id: projectId }, { $max: { last: floor } });
  }
  return numbers;
}
async function reserveVersion(models: Collection<Stored>, counters: Collection<Counter>, projectId: string) {
  await prepareCounter(models, counters, projectId);
  const next = await counters.findOneAndUpdate({ _id: projectId }, { $inc: { last: 1 } }, { returnDocument: "after" });
  if (!next) throw new Error("Missing version counter");
  return next.last;
}
async function body(request: Request, max: number) {
  const raw = await request.text();
  if (raw.length > max) throw new RangeError("Request too large");
  const value: unknown = JSON.parse(raw);
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new SyntaxError("Invalid body");
  return value as Record<string, unknown>;
}
function bad(error: unknown) {
  if (error instanceof SyntaxError) return invalid();
  if (error instanceof RangeError) return reply({ error: "El fragmento supera el tamaño admitido." }, 413);
  return unavailable();
}
export async function GET(request: Request) {
  const access = await authorizeTool("space-3d", request);
  if (!access) return forbidden();
  try {
    const { models, chunks, counters } = await store(access);
    const q = new URL(request.url).searchParams;
    if (q.has("id")) {
      const id = q.get("id"), index = Number(q.get("chunk"));
      if (!validId(id) || !q.has("chunk") || !Number.isInteger(index)) return invalid();
      const model = await models.findOne({ _id: id, state: "ready" });
      if (!model || !chunkLength(model.size, index)) return missing();
      const chunk = await chunks.findOne({ _id: `${id}:${index}` });
      return chunk ? reply({ data: chunk.data }) : missing();
    }
    // Only metadata is read here; model chunks are fetched on explicit selection.
    const items = await models.find({}).sort({ updatedAt: -1 }).toArray();
    const groups = byProject(items);
    const savedCounters = new Map((await counters.find({ _id: { $in: [...groups.keys()] } }).toArray()).map(c => [c._id, c.last]));
    const nextVersions: Record<string, number> = {};
    const versions: ModelVersion[] = [];
    for (const [projectId, rows] of groups) {
      const numbers = versionNumbers(rows);
      nextVersions[projectId] = versionFloor(numbers.values(), savedCounters.get(projectId) ?? 0) + 1;
      for (const row of rows) if (row.state === "ready") versions.push(publicVersion(row, numbers.get(row._id)!));
    }
    return reply({ versions, nextVersions });
  } catch { return unavailable(); }
}
export async function POST(request: Request) {
  const access = await authorizeTool("space-3d", request);
  if (!access) return forbidden();
  if (!mutation(request)) return invalid();
  try {
    const data = await body(request, 12000), { models, chunks, counters } = await store(access);
    if (data.action === "create") {
      let name = textField(data.name, 100, true);
      const note = textField(data.note, 1200), filename = textField(data.filename, 180, true);
      if (note === null || !filename || !/\.glb$/i.test(filename) || !validSize(data.size)) return invalid("Usa un archivo GLB válido.");
      let projectId: string = randomUUID();
      if (data.projectId !== null && data.projectId !== undefined) {
        if (!validId(data.projectId)) return invalid();
        const previous = await models.findOne({ projectId: data.projectId, state: "ready" });
        if (!previous) return missing();
        projectId = previous.projectId; name = previous.name;
      }
      if (!name) return invalid("Indica el nombre del espacio.");
      const versionNumber = await reserveVersion(models, counters, projectId);
      const label = `Versión ${versionNumber}`;
      const id = randomUUID(), now = new Date().toISOString();
      await models.insertOne({ _id: id, projectId, name, note, label, versionNumber, filename, size: data.size, createdAt: now, updatedAt: now, state: "uploading" });
      return reply({ id, projectId, versionNumber }, 201);
    }
    if (data.action === "finalize" && validId(data.id)) {
      const model = await models.findOne({ _id: data.id });
      if (!model) return missing();
      const versionNumber = model.versionNumber ?? (await prepareCounter(models, counters, model.projectId)).get(model._id)!;
      if (model.state === "ready") return reply({ version: publicVersion(model, versionNumber) });
      const expected = Math.ceil(model.size / CHUNK_BYTES);
      const found = await chunks.find({ modelId: model._id }, { projection: { _id: 0, index: 1, bytes: 1 } }).toArray();
      if (found.length !== expected || !found.every(c => c.bytes === chunkLength(model.size, c.index)) ||
          new Set(found.map(c => c.index)).size !== expected) return reply({ error: "La subida está incompleta. Inténtalo otra vez." }, 409);
      const first = await chunks.findOne({ _id: `${model._id}:0` });
      if (!first || !validateGlbHeader(Buffer.from(first.data, "base64"), model.size)) return invalid("Archivo GLB no válido.");
      const updatedAt = new Date().toISOString();
      await models.updateOne({ _id: model._id, state: "uploading" }, { $set: { state: "ready", updatedAt } });
      return reply({ version: publicVersion({ ...model, state: "ready", updatedAt }, versionNumber) });
    }
    return invalid();
  } catch (error) { return bad(error); }
}
export async function PUT(request: Request) {
  const access = await authorizeTool("space-3d", request);
  if (!access) return forbidden();
  if (!mutation(request)) return invalid();
  try {
    const data = await body(request, 1_500_000);
    if (!validId(data.id) || typeof data.index !== "number" || typeof data.data !== "string" || !/^[A-Za-z0-9+/]+={0,2}$/.test(data.data)) return invalid();
    const { models, chunks } = await store(access);
    const model = await models.findOne({ _id: data.id, state: "uploading" });
    if (!model) return missing();
    const bytes = chunkLength(model.size, data.index), decoded = Buffer.from(data.data, "base64");
    if (!bytes || decoded.length !== bytes || decoded.toString("base64") !== data.data ||
      (data.index === 0 && !validateGlbHeader(decoded, model.size))) return invalid("Fragmento de archivo incorrecto.");
    const id = `${model._id}:${data.index}`;
    await chunks.updateOne({ _id: id }, { $set: { modelId: model._id, index: data.index, data: data.data, bytes } }, { upsert: true });
    return reply({ ok: true });
  } catch (error) { return bad(error); }
}
export async function PATCH(request: Request) {
  const access = await authorizeTool("space-3d", request);
  if (!access) return forbidden();
  if (!mutation(request)) return invalid();
  try {
    const data = await body(request, 12000), name = textField(data.name, 100, true), note = textField(data.note, 1200);
    if (!validId(data.id) || !name || note === null) return invalid();
    const { models, counters } = await store(access), old = await models.findOne({ _id: data.id, state: "ready" });
    if (!old) return missing();
    const versionNumber = old.versionNumber ?? (await prepareCounter(models, counters, old.projectId)).get(old._id)!;
    const updatedAt = new Date().toISOString();
    await models.updateMany({ projectId: old.projectId }, { $set: { name } });
    await models.updateOne({ _id: old._id }, { $set: { note, updatedAt } });
    return reply({ version: publicVersion({ ...old, name, note, updatedAt }, versionNumber) });
  } catch (error) { return bad(error); }
}
export async function DELETE(request: Request) {
  const access = await authorizeTool("space-3d", request);
  if (!access) return forbidden();
  if (!mutation(request)) return invalid();
  try {
    const data = await body(request, 2000);
    if (!validId(data.id)) return invalid();
    const { models, chunks, counters } = await store(access);
    const model = await models.findOne({ _id: data.id });
    if (model) await prepareCounter(models, counters, model.projectId);
    // Delete metadata first so no new downloads can start for this version.
    await models.deleteOne({ _id: data.id });
    await chunks.deleteMany({ modelId: data.id });
    return reply({ ok: true });
  } catch (error) { return bad(error); }
}

