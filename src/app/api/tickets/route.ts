import { ObjectId, Binary } from "mongodb";
import { authorizeTool, toolDatabase } from "@/lib/toolAccess";
import {
  checkSettings,
  checkTicket,
  defaults,
  type Ticket,
} from "@/modules/tickets/model";

const json = (data: unknown, status = 200) =>
  Response.json(data, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
const error = (error: string, status = 400) => json({ error }, status);
const conflict = () =>
  error(
    "La ficha ha cambiado en otro dispositivo. Recarga antes de continuar.",
    409,
  );
async function store(req: Request) {
  const scope = await authorizeTool("tickets", req);
  if (!scope) return null;
  const db = await toolDatabase(
    scope,
    process.env.TICKETS_DB_NAME || "tickets",
  );
  return {
    tickets: db.collection("receipts"),
    prefs: db.collection("preferences"),
  };
}
const key = new ObjectId("000000000000000000000001");
export async function GET(req: Request) {
  const db = await store(req);
  if (!db) return error("Sin acceso", 403);
  const id = new URL(req.url).searchParams.get("file");
  if (id !== null) {
    if (!ObjectId.isValid(id)) return error("Referencia incorrecta");
    const doc = await db.tickets.findOne({ _id: new ObjectId(id) });
    if (!doc?.data) return error("Justificante no disponible", 404);
    return new Response(new Uint8Array(doc.data.buffer), {
      headers: {
        "Content-Type": doc.type,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
        "Content-Disposition":
          "attachment; filename=ticket-" + id + "." + doc.type.split("/")[1],
      },
    });
  }
  const [rows, prefs] = await Promise.all([
    db.tickets
      .find({}, { projection: { data: 0, type: 0 } })
      .sort({ date: -1, _id: -1 })
      .toArray(),
    db.prefs.findOne({ _id: key }),
  ]);
  return json({
    rows: rows.map(({ _id, ...t }: { _id: unknown; [key:string]: unknown }) => ({ ...t, id: String(_id) })),
    prefs: prefs || defaults,
  });
}
export async function POST(req: Request) {
  const db = await store(req);
  if (!db) return error("Sin acceso", 403);
  if (Number(req.headers.get("content-length")) > 4300000)
    return error("Archivo demasiado grande", 413);
  const form = await req.formData().catch(() => null);
  if (!form) return error("Formato incorrecto");
  const op = form.get("op");
  let body;
  try {
    body = JSON.parse(String(form.get("record")));
  } catch {
    return error("Registro incorrecto");
  }
  if (!body || !Number.isSafeInteger(body.version) || body.version < 0)
    return error("Versión incorrecta");
  const { version } = body;
  if (op === "settings") {
    if (!checkSettings(body)) return error("Revisa los plazos");
    const { days, months, notice } = body;
    try {
      const result = await db.prefs.updateOne(
        { _id: key, version },
        { $set: { days, months, notice, version: version + 1 } },
        { upsert: version === 0 },
      );
      return result.matchedCount || result.upsertedCount
        ? json({ ok: true })
        : conflict();
    } catch (e) {
      if ((e as { code?: number }).code === 11000) return conflict();
      throw e;
    }
  }
  const t: Ticket = body;
  if (
    typeof t.id !== "string" ||
    (t.id ? !ObjectId.isValid(t.id) || !version : version !== 0)
  )
    return error("Referencia incorrecta");
  const filter = { _id: t.id ? new ObjectId(t.id) : new ObjectId(), version };
  if (op === "delete" && t.id)
    return (await db.tickets.deleteOne(filter)).deletedCount
      ? json({ ok: true })
      : conflict();
  if (op !== "save" || !checkTicket(t))
    return error("Comprueba los datos y las fechas.");
  const { shop, reference, date, delivery } = t;
  const items = t.items.map(
    ({ name, serial, status, notes, price, until, warranty }) => ({
      name,
      serial,
      status,
      notes,
      price,
      until,
      warranty,
    }),
  );
  const update: Record<string, unknown> = {
    shop,
    reference,
    date,
    delivery,
    items,
    version: version + 1,
  };
  const file = form.get("file");
  if (file instanceof File) {
    if (file.size > 4000000) return error("Máximo 4 MB por documento");
    const bytes = Buffer.from(await file.arrayBuffer());
    const type =
      bytes.subarray(0, 5).toString() === "%PDF-"
        ? "application/pdf"
        : bytes.subarray(0, 3).toString("hex") === "ffd8ff"
          ? "image/jpeg"
          : bytes.subarray(0, 8).toString("hex") === "89504e470d0a1a0a"
            ? "image/png"
            : "";
    if (!type) return error("Selecciona un PDF, JPG o PNG válido.");
    Object.assign(update, {
      file: file.name.slice(-150) || "Ticket",
      type,
      data: new Binary(bytes),
    });
  } else if (!t.file || !t.id)
    Object.assign(update, { file: "", type: null, data: null });
  if (!t.id) await db.tickets.insertOne(update);
  else if (!(await db.tickets.updateOne(filter, { $set: update })).matchedCount)
    return conflict();
  return json({ ok: true });
}
