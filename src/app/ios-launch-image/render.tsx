/* eslint-disable @next/next/no-img-element -- ImageResponse renders this embedded image to PNG. */
import { ImageResponse } from "next/og";
import { iconBase64 } from "@/lib/hub-icon-data";
import type { launchScreens } from "@/lib/hub-launch-screens";

export function renderLaunchImage(screen: (typeof launchScreens)[number]) {
  const scale = screen.density;
  return new ImageResponse(
    <div style={{
      width: "100%", height: "100%", display: "flex", flexDirection: "column", alignItems: "center",
      justifyContent: "center", backgroundColor: "#0b1429", color: "#f7f9ff", fontSize: 24 * scale, fontWeight: 700,
    }}>
      <img alt="" src={`data:image/png;base64,${iconBase64}`} width={70 * scale} height={70 * scale}
        style={{ borderRadius: 18 * scale, marginBottom: 15 * scale }} />
      <span>ToolHub</span>
      <span style={{ display: "flex", marginTop: 9 * scale, fontSize: 12 * scale, color: "#b9cbef", fontWeight: 400 }}>Tu espacio de trabajo</span>
    </div>,
    {
      width: screen.width * scale, height: screen.height * scale,
      headers: { "Cache-Control": "public, max-age=86400" },
    },
  );
}
