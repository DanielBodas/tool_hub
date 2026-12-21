import { getTools } from "@/config/tools";
import { readToolContext, publicWorkspace } from "@/lib/toolAccess";
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const tool = params.get("tool");
  if (!(await getTools()).some(t=>t.id===tool)) return Response.json({error:"Herramienta desconocida."},{status:404});
  const scope = await readToolContext(tool!, params.get("viewAs") || undefined);
  return scope ? Response.json(publicWorkspace(scope),{headers:{"Cache-Control":"private, no-store"}}) : Response.json({error:"No tienes acceso."},{status:403});
}
