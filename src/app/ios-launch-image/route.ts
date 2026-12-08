import { redirect } from "next/navigation";
// Compatibility for older saved startup-image URLs. New installs use static PNGs.
export function GET() { redirect("/splash/ios-1170x2532.png"); }
