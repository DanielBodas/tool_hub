import type { Inventory } from "./model";

export function setStock(inventory: Inventory, productId: string, value: number): Inventory | null {
  const product = inventory.products.find(p => p.id === productId && !p.archived);
  if (!product || !Number.isInteger(value) || value < 0 || value > 1_000_000) return null;
  if (value === product.stock) return inventory;
  return { ...inventory, products: inventory.products.map(p => p.id === productId ? { ...p, stock: value } : p) };
}

// Preserve taps made during a request, using the new revision for the next write.
export function rebaseStock(saved: Inventory, pending: Inventory | null): Inventory {
  return pending ? { ...saved, products: pending.products } : saved;
}
