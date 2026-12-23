export const CHUNK_BYTES = 1024 * 1024;
export const MAX_MODEL_BYTES = 64 * CHUNK_BYTES;
export const MIN_MODEL_BYTES = 20;
export type ModelVersion = {
  id: string; projectId: string; name: string; note: string; label: string;
  versionNumber: number; filename: string; size: number; createdAt: string; updatedAt: string;
};
export function validId(value: unknown): value is string {
  return typeof value === "string" && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value);
}
export function textField(value: unknown, limit: number, required = false): string | null {
  if (typeof value !== "string") return null;
  const s = value.trim();
  return s.length <= limit && (!required || !!s) ? s : null;
}
export function validSize(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= MIN_MODEL_BYTES && value <= MAX_MODEL_BYTES;
}
export function chunkLength(size: number, index: number) {
  if (!Number.isInteger(index) || index < 0 || index >= Math.ceil(size / CHUNK_BYTES)) return 0;
  return Math.min(CHUNK_BYTES, size - index * CHUNK_BYTES);
}
export function validateGlbHeader(data: Uint8Array, byteLength: number) {
  if (data.byteLength < 20) return false;
  const v = new DataView(data.buffer, data.byteOffset, data.byteLength);
  return v.getUint32(0, true) === 0x46546c67 && v.getUint32(4, true) === 2 &&
    v.getUint32(8, true) === byteLength && v.getUint32(16, true) === 0x4e4f534a &&
    v.getUint32(12, true) > 0 && v.getUint32(12, true) + 20 <= byteLength;
}

