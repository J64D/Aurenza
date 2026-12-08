import assert from "node:assert/strict";
import test from "node:test";
import { movementInput, productInput, supplierInput } from "../src/validation.js";

test("product input normalizes text and defaults stock fields", () => {
  const product = productInput.parse({ sku: "  ab-12 ", name: "  Mesa  ", category: " Escritório ", cost: 10, price: 18 });
  assert.equal(product.sku, "AB-12");
  assert.equal(product.name, "Mesa");
  assert.equal(product.stock, 0);
  assert.equal(product.minimumStock, 0);
});

test("product input rejects negative amounts and stock", () => {
  const result = productInput.safeParse({ sku: "AB-12", name: "Mesa", category: "Escritório", cost: -1, price: 18, stock: -1 });
  assert.equal(result.success, false);
});

test("supplier input requires a valid email", () => {
  assert.equal(supplierInput.safeParse({ name: "Fornecedor", contactName: "Ana Silva", email: "inválido", category: "Madeira" }).success, false);
});

test("movement input rejects zero or fractional quantities", () => {
  const base = { productId: "f52ad721-4c52-4dd0-b6b8-6817df686ad0", type: "OUT", reason: "Venda" };
  assert.equal(movementInput.safeParse({ ...base, quantity: 0 }).success, false);
  assert.equal(movementInput.safeParse({ ...base, quantity: 1.5 }).success, false);
});
