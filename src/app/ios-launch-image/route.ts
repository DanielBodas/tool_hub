import { launchScreens } from "@/lib/hub-launch-screens";
import { renderLaunchImage } from "./render";

export const dynamic = "force-static";

export function GET() {
  return renderLaunchImage(launchScreens[2]);
}
