import { createHash, createHmac, timingSafeEqual } from "node:crypto";

export type DataMode = "shared" | "individual";
export type Principal = { email: string; admin: boolean };
export type ToolPolicy = { id: string; mode: DataMode; version: number };
export type AccessPolicy = { revision: string | null; users: { email: string; tools: string[] }[]; tools: ToolPolicy[] };
export type Workspace = { toolId: string; mode: DataMode; principal: Principal; owner: string; readOnly: boolean; version: number };
export const PREVIEW_IDENTITY = "preview-admin@toolhub.invalid";
export const normalizeEmail = (value: unknown) => typeof value === "string" ? value.trim().toLowerCase() : "";
export const isEmail = (email: string) => email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && !email.endsWith(".invalid");
export const isPreview = (env = process.env) => env.VERCEL_ENV === "preview";
export const isLocal = (env = process.env) => !env.VERCEL && env.NODE_ENV !== "production";
export function previewCodeEnabled(env = process.env) {
  const code = env.TOOLHUB_PREVIEW_CODE ?? "";
  // A short PIN is only for hosted Preview deployments behind Vercel Deployment
  // Protection. Never enable credentials in Production or accept short local codes.
  if (isPreview(env)) return code.length >= 24 || (!!env.VERCEL && /^\d{4}$/.test(code));
  return isLocal(env) && code.length >= 24;
}
export function isAdminEmail(email: string, env = process.env) {
  return !!email && (env.TOOLHUB_ADMIN_EMAILS || "").split(",").map(normalizeEmail).includes(normalizeEmail(email));
}
export function principalFor(identity: unknown, email: unknown, env = process.env): Principal | null {
  const clean = normalizeEmail(email);
  if (identity === "preview" && clean === PREVIEW_IDENTITY && previewCodeEnabled(env)) return { email: clean, admin: true };
  if (identity === "google" && isEmail(clean)) return { email: clean, admin: isAdminEmail(clean, env) };
  return null;
}
export function canAccess(policy: AccessPolicy, principal: Principal | null, toolId: string) {
  return !!principal && (principal.admin || policy.users.some(u => u.email === principal.email && u.tools.includes(toolId)));
}
export function workspaceFor(policy: AccessPolicy, principal: Principal | null, toolId: string, viewAs?: string): Workspace | null {
  if (!principal || !canAccess(policy, principal, toolId)) return null;
  const tool = policy.tools.find(t => t.id === toolId);
  const mode = tool?.mode ?? "individual";
  const owner = viewAs ? normalizeEmail(viewAs) : principal.email;
  const readOnly = owner !== principal.email;
  if (readOnly && (!principal.admin || mode !== "individual" || !policy.users.some(u => u.email === owner && u.tools.includes(toolId)))) return null;
  return { toolId, mode, principal, owner, readOnly, version: tool?.version ?? 0 };
}
export function sameText(a: string, b: string) {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}
export const hash = (value: string) => createHash("sha256").update(value).digest("hex").slice(0, 32);
export function authSecret(env = process.env) {
  return (isPreview(env) ? env.TOOLHUB_PREVIEW_AUTH_SECRET :
    env.VERCEL ? env.TOOLHUB_PRODUCTION_AUTH_SECRET : env.NEXTAUTH_SECRET) || "";
}
export function workspaceToken(workspace: Workspace, secret = authSecret()) {
  if (secret.length < 24) throw new Error("Missing session secret");
  return createHmac("sha256", secret).update(JSON.stringify([workspace.toolId, workspace.mode, workspace.principal.email, workspace.owner, workspace.version])).digest("base64url");
}
export function logicalNamespace(workspace: Workspace, db: string, env = process.env) {
  const user = workspace.mode === "individual" ? "\u0000" + workspace.owner : "";
  if (isPreview(env)) {
    const branch = env.VERCEL_GIT_COMMIT_REF;
    if (!branch) throw new Error("Missing validation branch");
    return { database: "toolhub_validation", prefix: "p_" + hash(branch + "\u0000" + workspace.toolId + "\u0000" + db + user) + "_" };
  }
  return { database: db, prefix: workspace.mode === "individual" ? "u_" + hash(workspace.toolId + user) + "_" : "" };
}
export function workspaceRequestAllowed(workspace: Workspace, request: Request, secret = authSecret()) {
  const viewAs = request.headers.get("x-toolhub-view-user");
  const token = request.headers.get("x-toolhub-workspace");
  const mutation = request.method !== "GET" && request.method !== "HEAD";
  if (mutation && (workspace.readOnly || !token || request.headers.get("sec-fetch-site") === "cross-site")) return false;
  if ((viewAs && !token) || (token && !sameText(token, workspaceToken(workspace, secret)))) return false;
  return true;
}
