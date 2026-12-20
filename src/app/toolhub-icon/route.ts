import { iconBase64 } from "@/lib/hub-icon-data";

export const runtime = "nodejs";
export const dynamic = "force-static";

export function GET() {
  const image = new Uint8Array(Buffer.from(iconBase64, "base64"));
  return new Response(image, {
    headers: {
      "Content-Type": "image/png",
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}
