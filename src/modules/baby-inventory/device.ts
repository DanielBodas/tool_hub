import { createHash, randomBytes } from "node:crypto";

export const DEVICE_COOKIE = "baby_inventory_device";
export const newDeviceToken = () => randomBytes(32).toString("base64url");
export function deviceFingerprint(token?: string) {
  return token && /^[a-zA-Z0-9_-]{43}$/.test(token)
    ? createHash("sha256").update("toolhub:baby-inventory:v1:" + token).digest("hex").slice(0, 32).toUpperCase()
    : null;
}
export function deviceIsApproved(fingerprint: string | null) {
  // A fingerprint cannot be used as the browser cookie or to recreate it.
  return !!fingerprint && (process.env.BABY_INVENTORY_APPROVED_DEVICES ?? "")
    .split(",").some(code => code.trim().toUpperCase() === fingerprint);
}
