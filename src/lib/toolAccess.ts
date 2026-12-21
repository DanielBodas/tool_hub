import { getServerSession } from "next-auth";
import { authOptions } from "./auth";
import { getTools } from "@/config/tools";
import { loadAllToolEnvs } from "./env";
import { canAccess, isEmail, isPreview, normalizeEmail, principalFor, workspaceFor, workspaceToken, sameText, hash, logicalNamespace, type AccessPolicy, type Workspace, type Principal } from "./access-policy";
import type { Collection } from "mongodb";

type Stored = AccessPolicy & { _id: string };
export async function currentPrincipal() {
  const user = (await getServerSession(authOptions))?.user;
  return principalFor(user?.identity, user?.email);
}
async function policyCollection(): Promise<Collection<Stored>> {
  const { default: promise } = await import("./mongodb");
  const client = await promise;
  const preview = isPreview();
  const branch = process.env.VERCEL_GIT_COMMIT_REF;
  if (preview && !branch) throw new Error("Missing validation branch");
  return client.db(preview ? "toolhub_validation" : "toolhub_access").collection(preview ? "policy_" + hash(branch!) : "policy");
}
export async function readPolicy(): Promise<AccessPolicy> {
  const tools = await getTools();
  const saved = await (await policyCollection()).findOne({ _id: "access-v1" });
  if (saved) return { revision: saved.revision, users: saved.users, tools: saved.tools };
  // One-time migration: existing allowlists are preserved until the first admin save.
  loadAllToolEnvs();
  const grants = new Map<string, string[]>();
  if (!isPreview()) for (const tool of tools) {
    for (const email of (process.env[tool.id.replace(/-/g, "_").toUpperCase() + "_ALLOWED_USERS"] || "").split(",").map(normalizeEmail)) {
      if (!isEmail(email)) continue;
      grants.set(email, [...new Set([...(grants.get(email) || []), tool.id])]);
    }
  }
  return { revision: null, users: [...grants].map(([email, tools]) => ({ email, tools })), tools: tools.map(t => ({id:t.id, mode:"shared", version:0})) };
}
export async function savePolicy(next: AccessPolicy, expected: string | null) {
  const collection = await policyCollection();
  try {
    const result = await collection.updateOne({ _id: "access-v1", revision: expected }, { $set: next }, { upsert: expected === null });
    return result.modifiedCount === 1 || result.upsertedCount === 1;
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === 11000) return false;
    throw error;
  }
}
export async function readToolContext(toolId: string, viewAs?: string, principal?: Principal | null) {
  const actor = principal === undefined ? await currentPrincipal() : principal;
  if (!actor) return null;
  try { return workspaceFor(await readPolicy(), actor, toolId, viewAs); } catch { return null; }
}
export async function authorizeTool(toolId: string, request: Request) {
  const viewAs = request.headers.get("x-toolhub-view-user") || undefined;
  const access = await readToolContext(toolId, viewAs);
  if (!access) return null;
  const token = request.headers.get("x-toolhub-workspace");
  const mutation = request.method !== "GET" && request.method !== "HEAD";
  if (mutation && (access.readOnly || !token || request.headers.get("sec-fetch-site") === "cross-site")) return null;
  if ((viewAs && !token) || (token && !sameText(token, workspaceToken(access)))) return null;
  return access;
}
export async function toolDatabase(workspace: Workspace, name: string) {
  const { default: promise } = await import("./mongodb");
  const client = await promise;
  const { database, prefix } = logicalNamespace(workspace, name);
  const db = client.db(database);
  // A logical workspace has no reference to another user's collections.
  return { collection: (collection: string) => db.collection(prefix + collection) };
}
export function visibleTools(policy: AccessPolicy, principal: Principal, ids: string[]) {
  return ids.filter(id => canAccess(policy, principal, id));
}
export function publicWorkspace(workspace: Workspace) {
  return { token: workspaceToken(workspace), mode: workspace.mode, readOnly: workspace.readOnly, owner: workspace.owner, viewAs: workspace.readOnly ? workspace.owner : undefined };
}
