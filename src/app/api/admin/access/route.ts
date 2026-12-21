import { randomUUID } from "node:crypto";
import { currentPrincipal, readPolicy, savePolicy } from "@/lib/toolAccess";
import { isEmail, normalizeEmail, type AccessPolicy, type ToolPolicy } from "@/lib/access-policy";
import { getTools } from "@/config/tools";
const reply = (data: object, status = 200) => Response.json(data, { status, headers: { "Cache-Control":"private, no-store" } });
export async function GET() {
  if (!(await currentPrincipal())?.admin) return reply({error:"Acceso reservado al administrador."},403);
  try { return reply(await readPolicy()); } catch { return reply({error:"No se pudo leer la configuración."},503); }
}
export async function PUT(request: Request) {
  if (!(await currentPrincipal())?.admin) return reply({error:"Acceso reservado al administrador."},403);
  if (request.headers.get("sec-fetch-site") === "cross-site" || !request.headers.get("content-type")?.startsWith("application/json") ||
      (request.headers.get("origin") && request.headers.get("origin") !== new URL(request.url).origin)) return reply({error:"Petición no válida."},400);
  try {
    const raw = await request.text();
    if (raw.length > 200000) return reply({error:"Configuración demasiado grande."},400);
    const input = JSON.parse(raw);
    const previous = await readPolicy();
    if (input.revision !== previous.revision) return reply({error:"Otro administrador modificó los accesos. Recarga antes de guardar."},409);
    const tools = await getTools();
    const ids = new Set(tools.map(t=>t.id));
    if (!Array.isArray(input.users) || input.users.length > 250 || !Array.isArray(input.tools) || input.tools.length !== ids.size) return reply({error:"Configuración no válida."},400);
    const users: AccessPolicy["users"] = [];
    for (const user of input.users) {
      const email = normalizeEmail(user?.email);
      if (!isEmail(email) || users.some(u=>u.email===email) || !Array.isArray(user.tools) || user.tools.some((id: unknown)=>typeof id !== "string" || !ids.has(id))) return reply({error:"Revisa los correos y permisos."},400);
      users.push({ email, tools:[...new Set<string>(user.tools)] });
    }
    const updated: ToolPolicy[] = [];
    for (const item of input.tools) {
      if (!item || !ids.has(item.id) || updated.some(t=>t.id===item.id) || !["shared","individual"].includes(item.mode)) return reply({error:"Revisa el modo de almacenamiento."},400);
      const old = previous.tools.find(t=>t.id===item.id);
      updated.push({id:item.id, mode:item.mode, version: (old?.version || 0) + (item.mode !== (old?.mode || "individual") ? 1 : 0)});
    }
    const next: AccessPolicy = { revision:randomUUID(), users, tools:updated };
    if (!await savePolicy(next, previous.revision)) return reply({error:"La configuración cambió. Recarga antes de guardar."},409);
    return reply(next);
  } catch (error) { return reply({error:error instanceof SyntaxError ? "Configuración no válida." : "No se pudo guardar la configuración."},error instanceof SyntaxError ? 400 : 503); }
}
