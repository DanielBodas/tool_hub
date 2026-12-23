"use client";

import { useEffect, useState } from "react";
import { SingleLineName } from "./SingleLineName";
import Link from "next/link";
import { useSecurity } from "./SecurityProvider";
import { LogOut, LogIn, Download, Share, X, Settings } from "lucide-react";
import { useSession } from "next-auth/react";
import { usePathname } from "next/navigation";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export function HeaderNav() {
  const { isToolUnlocked, lock } = useSecurity();
  const { data: session, status } = useSession();
  const pathname = usePathname();
  const inSettings = pathname === "/admin";
  const settingsLabel = inSettings ? "Cerrar configuración" : "Configuración";
  const isUnlocked = isToolUnlocked("dashboard");

  // PWA Install State
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [showIosInstructions, setShowIosInstructions] = useState(false);
  const [isStandalone, setIsStandalone] = useState<boolean | null>(null);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const media = window.matchMedia("(display-mode: standalone)");
      const syncStandalone = () => setIsStandalone(media.matches || !!(window.navigator as Navigator & { standalone?: boolean }).standalone);
      const frame = window.requestAnimationFrame(syncStandalone);
      media.addEventListener("change", syncStandalone);
      const handleBeforeInstall = (e: Event) => {
        e.preventDefault();
        setDeferredPrompt(e as BeforeInstallPromptEvent);
      };

      window.addEventListener("beforeinstallprompt", handleBeforeInstall);
      return () => {
        window.cancelAnimationFrame(frame);
        media.removeEventListener("change", syncStandalone);
        window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
      };
    }
  }, []);

  const handleInstallPWA = () => {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      deferredPrompt.userChoice.then((choiceResult) => {
        if (choiceResult.outcome === "accepted") {
          setDeferredPrompt(null);
        }
      });
    } else {
      setShowIosInstructions(true);
    }
  };

  // Completely hide header navigation items on the login screen
  if (pathname === "/login") {
    return null;
  }

  const handleLogout = async () => {
    await lock();
  };

  return (
    <>
      <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
        {/* Discreet PWA Install Icon Button in Top Header Nav */}
        {isStandalone === false && (
          <button
            onClick={handleInstallPWA}
            className="flex items-center gap-1 text-[11px] font-bold px-2 py-1 bg-primary/10 text-primary border border-primary/20 rounded-lg hover:bg-primary/20 transition active:scale-95 cursor-pointer"
            title="Instalar App en inicio"
          >
            <Download size={12} />
            <span className="hidden sm:inline">Instalar App</span>
          </button>
        )}

        {isUnlocked ? (
          <div className="flex items-center gap-1.5 sm:gap-2">
            {session?.user?.role === "admin" && (
              <Link href={inSettings ? "/dashboard" : "/admin"} title={settingsLabel}
                aria-label={inSettings ? settingsLabel : "Configuración de administración"}
                className="group inline-flex size-9 shrink-0 items-center justify-center rounded-lg text-foreground focus-visible:outline-2 focus-visible:outline-primary">
                <span className={`inline-flex size-7 items-center justify-center rounded-lg border transition-colors ${inSettings
                  ? "border-primary/20 bg-primary/10 text-primary group-hover:bg-primary/20"
                  : "border-border bg-muted/50 group-hover:text-primary"}`}>
                  {inSettings ? <X size={17} aria-hidden="true"/> : <Settings size={17} aria-hidden="true"/>}
                </span>
              </Link>
            )}
            {session?.user?.name && (
              <span className="text-[11px] font-semibold text-muted-foreground hidden md:inline-block max-w-[40vw]">
                <SingleLineName name={session.user.name}/>
              </span>
            )}

            <button
              onClick={handleLogout}
              data-admin-exit="true"
              className="flex items-center gap-1 text-[11px] font-semibold px-2 py-1 bg-destructive/10 text-destructive rounded-lg hover:bg-destructive/20 transition active:scale-95 cursor-pointer"
              title="Cerrar sesión"
            >
              <LogOut size={12} />
              <span>Salir</span>
            </button>
          </div>
        ) : status === "unauthenticated" ? (
          <Link
            href="/login"
            className="flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition active:scale-95"
          >
            <LogIn size={12} />
            <span>Entrar</span>
          </Link>
        ) : null}
      </div>

      {/* iOS Instructions Modal - Fixed for 100% viewport containment */}
      {showIosInstructions && (
        <div className="fixed inset-0 z-[100] bg-black/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-card border border-border rounded-2xl p-4 max-w-xs sm:max-w-sm w-full space-y-4 shadow-2xl text-left max-h-[85dvh] flex flex-col justify-between overflow-y-auto animate-in fade-in zoom-in-95 duration-150">
            <div>
              <div className="flex justify-between items-center border-b border-border/50 pb-2 mb-3">
                <h3 className="font-black text-xs sm:text-sm text-foreground flex items-center gap-1.5">
                  <Share size={15} className="text-primary shrink-0" /> Instalar en iPhone / iPad
                </h3>
                <button
                  onClick={() => setShowIosInstructions(false)}
                  className="p-1 rounded-lg hover:bg-muted text-muted-foreground transition cursor-pointer"
                  aria-label="Cerrar modal"
                >
                  <X size={16} />
                </button>
              </div>
              <ol className="text-[11px] sm:text-xs text-muted-foreground space-y-2.5 list-decimal list-inside leading-relaxed">
                <li>Toca el botón <span className="font-bold text-foreground">Compartir <Share size={12} className="inline text-primary" /></span> en Safari.</li>
                <li>Desplázate y selecciona <span className="font-bold text-foreground">&quot;Añadir a inicio&quot;</span>.</li>
                <li>Abre ToolHub desde la pantalla principal.</li>
              </ol>
            </div>
            <button
              onClick={() => setShowIosInstructions(false)}
              className="w-full py-2.5 bg-primary text-primary-foreground font-extrabold rounded-xl text-xs shadow-xs active:scale-95 transition cursor-pointer"
            >
              Entendido
            </button>
          </div>
        </div>
      )}
    </>
  );
}
