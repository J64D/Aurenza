export type MovementType = "IN" | "OUT";

export type StockChange =
  | { ok: true; stock: number }
  | { ok: false };

export function calculateStockChange(currentStock: number, type: MovementType, quantity: number): StockChange {
  if (!Number.isInteger(currentStock) || currentStock < 0 || !Number.isInteger(quantity) || quantity <= 0) {
    throw new RangeError("Stock and quantity must be non-negative integers, with a positive quantity.");
  }

  if (type === "OUT" && quantity > currentStock) return { ok: false };
  return { ok: true, stock: type === "IN" ? currentStock + quantity : currentStock - quantity };
}
