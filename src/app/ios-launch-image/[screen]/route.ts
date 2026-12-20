import { launchScreens } from "@/lib/hub-launch-screens";
import { renderLaunchImage } from "../render";

export const dynamic = "force-static";
export const dynamicParams = false;

export function generateStaticParams() {
  return launchScreens.map(({ id }) => ({ screen: id }));
}

export async function GET(_request: Request, { params }: { params: Promise<{ screen: string }> }) {
  const { screen } = await params;
  const dimensions = launchScreens.find(({ id }) => id === screen);
  return dimensions ? renderLaunchImage(dimensions) : new Response(null, { status: 404 });
}
