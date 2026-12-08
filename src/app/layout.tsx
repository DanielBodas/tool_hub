import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { AuthProvider } from "@/components/AuthProvider";
import { SecurityProvider } from "@/components/SecurityProvider";
import { AppHeader } from "@/components/AppHeader";
import { AppFooter } from "@/components/AppFooter";
import { cookies } from "next/headers";
import { getTools } from "@/config/tools";
import { StartupSplash, SplashArtwork } from "@/components/StartupSplash";
import { Suspense } from "react";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#090d16",
  viewportFit: "cover",
};

export const metadata: Metadata = {
  title: "ToolHub Platform",
  description: "Plataforma modular para herramientas de desarrollo rápido",
  manifest: "/manifest.json",
  icons: {
    apple: [{ url: "/toolhub-icon", sizes: "512x512", type: "image/png" }],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "ToolHub",
    startupImage: [
      { url: "/splash/ios-1170x2532.png", media: "(device-width: 390px) and (device-height: 844px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)" },
      { url: "/splash/ios-1179x2556.png", media: "(device-width: 393px) and (device-height: 852px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)" },
      { url: "/splash/ios-1284x2778.png", media: "(device-width: 428px) and (device-height: 926px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)" },
      { url: "/splash/ios-1290x2796.png", media: "(device-width: 430px) and (device-height: 932px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)" },
      { url: "/splash/ios-1125x2436.png", media: "(device-width: 375px) and (device-height: 812px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)" },
      { url: "/splash/ios-828x1792.png", media: "(device-width: 414px) and (device-height: 896px) and (-webkit-device-pixel-ratio: 2) and (orientation: portrait)" },
    ],
  },
  other: { "apple-mobile-web-app-capable": "yes" },
};

async function AuthenticatedShell({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const [cookieStore, tools] = await Promise.all([cookies(), getTools()]);
  const toolTitles = tools.map(({ id, name, shortName }) => ({ id, name, shortName }));
  const initialUnlockedTools: string[] = [];

  for (const cookie of cookieStore.getAll()) {
    if (cookie.name === "auth_dashboard" && cookie.value === "true") {
      initialUnlockedTools.push("dashboard");
    } else if (cookie.name.startsWith("auth_tool_") && cookie.value === "true") {
      initialUnlockedTools.push(cookie.name.replace("auth_tool_", ""));
    }
  }

  return (
    <AuthProvider>
          <SecurityProvider initialUnlockedTools={initialUnlockedTools}>
            <StartupSplash />
            <AppHeader tools={toolTitles} />
            <main id="app-workspace" className="flex flex-1 min-w-0 flex-col">{children}</main>
            <AppFooter />
          </SecurityProvider>
    </AuthProvider>
  );
}

/** Stream a branded shell without waiting for cookies or dynamic module discovery. */
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="es">
      <body className={`${geistSans.variable} ${geistMono.variable} antialiased min-h-dvh flex flex-col bg-background text-foreground transition-colors duration-300`}>
        <Suspense fallback={<SplashArtwork />}>
          <AuthenticatedShell>{children}</AuthenticatedShell>
        </Suspense>
      </body>
    </html>
  );
}
