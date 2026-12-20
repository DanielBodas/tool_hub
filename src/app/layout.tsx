import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import "./hub.css";
import { AuthProvider } from "@/components/AuthProvider";
import { SecurityProvider } from "@/components/SecurityProvider";
import { AppHeader } from "@/components/AppHeader";
import { LoadingScreen } from "@/components/LoadingScreen";
import { launchScreens } from "@/lib/hub-launch-screens";
import { cookies } from "next/headers";
import { getTools } from "@/config/tools";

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
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#111827" },
  ],
  viewportFit: "cover",
};

export const metadata: Metadata = {
  title: "ToolHub Platform",
  description: "Plataforma modular para herramientas de desarrollo rápido",
  manifest: "/manifest.json",
  icons: {
    apple: [{ url: "/toolhub-icon", sizes: "512x512", type: "image/png" }],
  },
  // The object form emits a status-bar override. Let iOS choose the native style.
  appleWebApp: true,
  other: {
    "apple-mobile-web-app-capable": "yes",
    "apple-mobile-web-app-title": "ToolHub",
  },
};

export default async function RootLayout({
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
    <html lang="es">
      <head>
        {launchScreens.map(({ id, width, height, density }) => (
          <link key={id} rel="apple-touch-startup-image" href={`/ios-launch-image/${id}?v=3`}
            media={`(device-width: ${width}px) and (device-height: ${height}px) and (-webkit-device-pixel-ratio: ${density}) and (orientation: portrait)`} />
        ))}
      </head>
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased min-h-dvh flex flex-col bg-background text-foreground transition-colors duration-300`}
      >
        <AuthProvider>
          <SecurityProvider initialUnlockedTools={initialUnlockedTools}>
            <AppHeader tools={toolTitles} />
            <main id="app-workspace" className="tool-opening-shell flex flex-1 min-w-0 flex-col">
              <div className="tool-opening-feedback flex-1 flex-col" data-testid="tool-opening-feedback">
                <LoadingScreen />
              </div>
              <div className="tool-opening-content flex-1 min-w-0 flex-col">{children}</div>
            </main>
          </SecurityProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
