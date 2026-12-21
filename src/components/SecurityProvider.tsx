"use client";
import React, { createContext, useContext, useCallback, useMemo } from "react";
import { signOut, useSession } from "next-auth/react";
interface SecurityContextType {
  unlockedTools: string[];
  unlock: (pin:string, toolId?:string, type?:"dashboard"|"tool") => Promise<boolean>;
  lock: (toolId?:string) => Promise<void>;
  isToolUnlocked: (toolId?:string) => boolean;
  hasSession: boolean;
}
const Context = createContext<SecurityContextType | undefined>(undefined);
export function SecurityProvider({ children }: { children: React.ReactNode }) {
  const { data: session } = useSession();
  const authenticated = !!session?.user?.identity;
  const lock = useCallback(async () => {
    try { await fetch("/api/auth/logout", {method:"POST"}); } catch {}
    try {
      localStorage.removeItem("unlocked_tools");
      for (const key of Object.keys(sessionStorage)) if (key.startsWith("toolhub_scope_")) sessionStorage.removeItem(key);
    } catch {}
    await signOut({ redirect:false });
    window.location.href = "/login";
  }, []);
  const value = useMemo(() => ({ unlockedTools:[], unlock:async()=>false, lock, isToolUnlocked:()=>authenticated, hasSession:authenticated }),[authenticated,lock]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
export function useSecurity() {
  const value = useContext(Context);
  if (!value) throw Error("Security provider missing");
  return value;
}
