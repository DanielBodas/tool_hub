import { randomUUID } from "node:crypto";
import type { Collection } from "mongodb";
import { authorizeTool, toolDatabase } from "@/lib/toolAccess";
import type { Workspace } from "@/lib/access-policy";
import { applyMutation, empty, validateMutation, type Snapshot } from "@/modules/couple-balance/model";

type Stored = Snapshot & { _id: string };
const key = "ledger-v1";
const json = (body: object, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
const error = (message: string, status: number) => json({ error: message }, status);
const conflict = () => error("Los movimientos han cambiado. Actualiza el saldo antes de guardar de nuevo.", 409);

async function store(scope: Workspace): Promise<Collection<Stored>> {
  return (await toolDatabase(scope, process.env.COUPLE_BALANCE_DB_NAME || "couple_balance")).collection("ledger");
}
async function read(collection: Collection<Stored>): Promise<Snapshot> {
  const stored = await collection.findOne({ _id: key });
  return stored ? { revision: stored.revision, names: stored.names, movements: stored.movements } : empty();
}
export async function GET(request: Request) {
  try {
    const scope = await authorizeTool("couple-balance", request);
    if (!scope || scope.mode !== "shared") return error("Activa el espacio compartido en administración.", 403);
    return json(await read(await store(scope)));
  } catch {
    return error("No se pudo consultar el saldo. Inténtalo de nuevo.", 503);
  }
}
export async function POST(request: Request) {
  try {
    const scope = await authorizeTool("couple-balance", request);
    if (!scope || scope.mode !== "shared" || scope.readOnly) return error("Sin acceso al espacio compartido.", 403);
    const raw = await request.text();
    if (raw.length > 4096) return error("Petición demasiado grande.", 413);
    const mutation = validateMutation(JSON.parse(raw));
    if (!mutation) return error("Comprueba los datos del movimiento.", 400);
    const collection = await store(scope);
    const current = await read(collection);
    if (current.revision !== mutation.revision) return conflict();
    const next = applyMutation(current, mutation, randomUUID());
    if (!next) return error("No se pudo aplicar. Revisa el importe pendiente y los pagos vinculados antes de editar o eliminar.", 400);
    const result = await collection.updateOne(
      { _id: key, revision: current.revision },
      { $set: next }, { upsert: current.revision === null },
    );
    return result.modifiedCount || result.upsertedCount ? json(next) : conflict();
  } catch (e) {
    if (e instanceof SyntaxError) return error("Petición no válida.", 400);
    if (e && typeof e === "object" && "code" in e && e.code === 11000) return conflict();
    return error("No se pudo guardar el movimiento. Actualiza el saldo antes de reintentar.", 503);
  }
}
