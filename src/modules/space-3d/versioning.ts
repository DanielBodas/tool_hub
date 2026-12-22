/** Legacy records retain their original labels. Their numeric ordinal is
 * assigned deterministically, then persisted before any project mutation. */
export type VersionIdentity = { _id: string; createdAt: string; versionNumber?: number; label?: string };

export function versionNumbers(rows: readonly VersionIdentity[]): Map<string, number> {
  const assigned = new Map<string, number>();
  const used = new Set<number>();
  const ordered = [...rows].sort((a,b) => a.createdAt.localeCompare(b.createdAt) || a._id.localeCompare(b._id));
  for (const row of ordered) {
    if (Number.isSafeInteger(row.versionNumber) && row.versionNumber! > 0) {
      assigned.set(row._id, row.versionNumber!);
      used.add(row.versionNumber!);
    }
  }
  // Preserve recognized legacy numbers (including gaps from old deletions).
  for (const row of ordered) {
    if (assigned.has(row._id)) continue;
    const match = row.label?.trim().match(/^(?:versi[oó]n|v)\s*(\d+)$/i);
    const number = match ? Number(match[1]) : 0;
    if (Number.isSafeInteger(number) && number > 0 && !used.has(number)) {
      assigned.set(row._id, number);
      used.add(number);
    }
  }
  let candidate = 1;
  for (const row of ordered) {
    if (assigned.has(row._id)) continue;
    while (used.has(candidate)) candidate++;
    assigned.set(row._id, candidate);
    used.add(candidate++);
  }
  return assigned;
}

export function versionFloor(numbers: Iterable<number>, highWater = 0): number {
  let maximum = highWater;
  for (const number of numbers) if (number > maximum) maximum = number;
  return maximum;
}
