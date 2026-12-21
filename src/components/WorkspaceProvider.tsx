"use client";
import { createContext, useCallback, useContext, type ReactNode } from "react";
import Link from "next/link";
export type WorkspaceInfo = { token: string; mode: "shared" | "individual"; readOnly: boolean; owner: string; viewAs?: string };
const Context = createContext<WorkspaceInfo | null>(null);
export function WorkspaceProvider({ info, children }: { info: WorkspaceInfo; children: ReactNode }) {
  return <Context.Provider value={info}>
    {info.readOnly && <div role="status" className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-500/30 bg-amber-500/10 px-4 py-2 text-xs">
      <span><strong>Solo consulta</strong> · {info.owner}</span><Link className="font-bold underline" href="/admin">Volver a administración</Link>
    </div>}
    {children}
  </Context.Provider>;
}
export function useWorkspace() {
  const info = useContext(Context);
  if (!info) throw Error("Workspace provider missing");
  const scopedFetch = useCallback((input: RequestInfo | URL, init: RequestInit = {}) => {
    const method = (init.method || "GET").toUpperCase();
    if (info.readOnly && !["GET","HEAD"].includes(method)) return Promise.resolve(new Response(JSON.stringify({error:"Espacio de solo consulta."}), {status:403,headers:{"Content-Type":"application/json"}}));
    const headers = new Headers(init.headers);
    headers.set("x-toolhub-workspace", info.token);
    if (info.viewAs) headers.set("x-toolhub-view-user", info.viewAs);
    return fetch(input, { ...init, headers, cache:"no-store" });
  }, [info.token, info.viewAs, info.readOnly]);
  return { ...info, scopedFetch, storageKey: (key:string) => "toolhub_scope_" + info.token + "_" + key };
}
