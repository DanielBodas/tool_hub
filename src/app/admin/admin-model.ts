import type { AccessPolicy, DataMode } from "../../lib/access-policy";

export type AdminTool = { id: string; name: string; category: string };
export function normalizePolicy(policy: AccessPolicy, registry: AdminTool[]): AccessPolicy {
  return { ...policy, tools: registry.map(tool => policy.tools.find(t => t.id === tool.id) ?? { id: tool.id, mode: "individual", version: 0 }) };
}
export function modeFor(policy: AccessPolicy, id: string): DataMode {
  return policy.tools.find(t => t.id === id)?.mode ?? "individual";
}
export function hasGrant(policy: AccessPolicy, email: string, id: string) {
  return policy.users.some(u => u.email === email && u.tools.includes(id));
}
export function changeGrant(policy: AccessPolicy, email: string, id: string, granted: boolean): AccessPolicy {
  return { ...policy, users: policy.users.map(u => u.email === email ? { ...u, tools: granted ? [...new Set([...u.tools, id])] : u.tools.filter(t => t !== id) } : u) };
}
export function changeMode(policy: AccessPolicy, id: string, mode: DataMode): AccessPolicy {
  return { ...policy, tools: policy.tools.map(t => t.id === id ? { ...t, mode } : t) };
}
export function pendingCount(saved: AccessPolicy, draft: AccessPolicy) {
  const emails = new Set([...saved.users, ...draft.users].map(u => u.email));
  let count = 0;
  for (const email of emails) {
    const before = saved.users.find(u => u.email === email);
    const after = draft.users.find(u => u.email === email);
    if (!before || !after || JSON.stringify([...before.tools].sort()) !== JSON.stringify([...after.tools].sort())) count++;
  }
  return count + draft.tools.filter(t => t.mode !== modeFor(saved, t.id)).length;
}
export function canInspect(saved: AccessPolicy, draft: AccessPolicy, email: string, toolId: string) {
  return modeFor(saved, toolId) === "individual" && modeFor(draft, toolId) === "individual" &&
    hasGrant(saved, email, toolId) && hasGrant(draft, email, toolId);
}
