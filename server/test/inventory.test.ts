import assert from "node:assert/strict";
import test from "node:test";
import { calculateStockChange } from "../src/inventory.js";

test("stock entry increases available quantity", () => {
  assert.deepEqual(calculateStockChange(8, "IN", 5), { ok: true, stock: 13 });
});

test("stock exit subtracts available quantity", () => {
  assert.deepEqual(calculateStockChange(8, "OUT", 5), { ok: true, stock: 3 });
});

test("stock exit cannot make inventory negative", () => {
  assert.deepEqual(calculateStockChange(8, "OUT", 9), { ok: false });
});

test("movement quantity must be a positive integer", () => {
  assert.throws(() => calculateStockChange(8, "IN", 0), RangeError);
  assert.throws(() => calculateStockChange(8, "OUT", 1.5), RangeError);
});
