import { z } from "zod";

export const supplierInput = z.object({
  name: z.string().trim().min(2).max(160),
  contactName: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(254),
  category: z.string().trim().min(2).max(80),
});

export const supplierUpdateInput = supplierInput
  .partial()
  .refine((value) => Object.keys(value).length > 0, "Informe ao menos um campo para atualizar");

export const productInput = z.object({
  sku: z.string().trim().min(2).max(40).transform((value) => value.toUpperCase()),
  name: z.string().trim().min(2).max(180),
  category: z.string().trim().min(2).max(80),
  supplierId: z.string().uuid().optional(),
  cost: z.number().nonnegative(),
  price: z.number().nonnegative(),
  stock: z.number().int().nonnegative().default(0),
  minimumStock: z.number().int().nonnegative().default(0),
});

export const productUpdateInput = productInput
  .omit({ stock: true })
  .partial()
  .refine((value) => Object.keys(value).length > 0, "Informe ao menos um campo para atualizar");

export const movementInput = z.object({
  productId: z.string().uuid(),
  type: z.enum(["IN", "OUT"]),
  quantity: z.number().int().positive(),
  reason: z.string().trim().min(2).max(240),
  createdBy: z.string().trim().min(2).max(120).default("Júlia Santos"),
});

export const orderInput = z.object({
  supplierId: z.string().uuid(),
  productId: z.string().uuid(),
  quantity: z.number().int().positive(),
});
