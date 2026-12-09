import cors from "cors";
import express, { type ErrorRequestHandler, type NextFunction, type Request, type Response } from "express";
import { ipKeyGenerator, rateLimit } from "express-rate-limit";
import helmet from "helmet";
import { Redis } from "ioredis";
import { Pool, type PoolClient } from "pg";
import { z } from "zod";
import { calculateStockChange } from "./inventory.js";
import { loadLocalEnvironment } from "./load-local-env.js";
import { movementInput, orderInput, productInput, productUpdateInput, supplierInput, supplierUpdateInput } from "./validation.js";

loadLocalEnvironment();

const port = Number(process.env.PORT || 4000);
const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error("DATABASE_URL must be configured");

const pool = new Pool({ connectionString: databaseUrl, max: 10 });
const redis = new Redis(process.env.REDIS_URL || "redis://localhost:6379", {
  lazyConnect: true,
  maxRetriesPerRequest: 1,
});
redis.on("error", (error) => console.error("Redis connection error:", error.message));

class HttpError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

const asyncRoute = (handler: (request: Request, response: Response) => Promise<void>) =>
  (request: Request, response: Response, next: NextFunction) => {
    handler(request, response).catch(next);
  };

async function inTransaction<T>(work: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await work(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch (rollbackError) {
      console.error("Failed to roll back database transaction:", rollbackError);
    }
    throw error;
  } finally {
    client.release();
  }
}

async function invalidateProductsCache() {
  try {
    await redis.del("products:list");
  } catch (error) {
    console.error("Product cache invalidation failed:", error);
  }
}

function parse<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success) throw new HttpError(400, result.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`).join("; "));
  return result.data;
}

const app = express();
app.use(helmet());
app.use(cors({ origin: process.env.CLIENT_ORIGIN || "http://localhost:5173" }));
app.use(express.json({ limit: "64kb" }));

const writeRequestLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { error: "Limite de gravações excedido. Tente novamente em 15 minutos." },
  keyGenerator: (request) => {
    const clientIp = request.get("CF-Connecting-IP")?.trim()
      || request.ip
      || request.socket.remoteAddress
      || "127.0.0.1";
    return ipKeyGenerator(clientIp);
  },
  skip: (request) => ["GET", "HEAD", "OPTIONS"].includes(request.method),
});
app.use("/api/v1", writeRequestLimiter);

app.get("/api/v1/health", asyncRoute(async (_request, response) => {
  await pool.query("SELECT 1");
  let cache = "unavailable";
  try {
    cache = await redis.ping();
  } catch (error) {
    console.error("Redis health check failed:", error);
  }
  response.json({ status: "ok", database: "connected", cache });
}));

app.get("/api/v1/products", asyncRoute(async (request, response) => {
  const query = typeof request.query.q === "string" ? request.query.q.trim().toLocaleLowerCase("pt-BR") : "";
  let cached: string | null = null;
  try {
    cached = await redis.get("products:list");
  } catch (error) {
    console.error("Product cache read failed:", error);
  }
  let products: Array<Record<string, unknown>>;
  if (cached) {
    products = JSON.parse(cached) as Array<Record<string, unknown>>;
  } else {
    const result = await pool.query(
      `SELECT p.id, p.sku, p.name, p.category, p.unit, p.cost, p.price, p.stock,
              p.minimum_stock AS "minimumStock", p.updated_at AS "updatedAt",
              s.id AS "supplierId", s.name AS supplier
       FROM products p LEFT JOIN suppliers s ON s.id = p.supplier_id
       ORDER BY p.name`,
    );
    products = result.rows;
    try {
      await redis.set("products:list", JSON.stringify(products), "EX", 60);
    } catch (error) {
      console.error("Product cache write failed:", error);
    }
  }
  response.json(products.filter((product) => !query || [product.name, product.sku, product.supplier].some((value) => typeof value === "string" && value.toLocaleLowerCase("pt-BR").includes(query))));
}));

app.post("/api/v1/products", asyncRoute(async (request, response) => {
  const input = parse(productInput, request.body);
  const openingStock = input.stock ?? 0;
  if (input.supplierId) {
    const supplier = await pool.query("SELECT id FROM suppliers WHERE id = $1", [input.supplierId]);
    if (!supplier.rowCount) throw new HttpError(404, "Supplier not found");
  }
  const product = await inTransaction(async (client) => {
    const result = await client.query(
      `INSERT INTO products (sku, name, category, supplier_id, cost, price, stock, minimum_stock)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING id, sku, name, category, supplier_id AS "supplierId", cost, price, stock, minimum_stock AS "minimumStock"`,
      [input.sku, input.name, input.category, input.supplierId || null, input.cost, input.price, openingStock, input.minimumStock],
    );
    if (openingStock > 0) {
      await client.query(
        "INSERT INTO stock_movements (product_id, type, quantity, reason) VALUES ($1, 'IN', $2, 'Initial stock')",
        [result.rows[0].id, openingStock],
      );
    }
    return result.rows[0] as Record<string, unknown>;
  });
  await invalidateProductsCache();
  response.status(201).json(product);
}));

app.patch("/api/v1/products/:id", asyncRoute(async (request, response) => {
  const input = parse(productUpdateInput, request.body);
  if (input.supplierId) {
    const supplier = await pool.query("SELECT id FROM suppliers WHERE id = $1", [input.supplierId]);
    if (!supplier.rowCount) throw new HttpError(404, "Supplier not found");
  }
  const result = await pool.query(
    `UPDATE products SET sku = COALESCE($1, sku), name = COALESCE($2, name),
       category = COALESCE($3, category), supplier_id = COALESCE($4, supplier_id),
       cost = COALESCE($5, cost), price = COALESCE($6, price),
       minimum_stock = COALESCE($7, minimum_stock), updated_at = now()
     WHERE id = $8
     RETURNING id, sku, name, category, supplier_id AS "supplierId", cost, price, stock,
       minimum_stock AS "minimumStock", updated_at AS "updatedAt"`,
    [input.sku, input.name, input.category, input.supplierId, input.cost, input.price, input.minimumStock, request.params.id],
  );
  if (!result.rowCount) throw new HttpError(404, "Product not found");
  await invalidateProductsCache();
  response.json(result.rows[0]);
}));

app.get("/api/v1/suppliers", asyncRoute(async (_request, response) => {
  const result = await pool.query(
    `SELECT s.id, s.name, s.contact_name AS "contactName", s.email, s.category,
            COUNT(p.id)::int AS "productCount"
     FROM suppliers s LEFT JOIN products p ON p.supplier_id = s.id
     GROUP BY s.id ORDER BY s.name`,
  );
  response.json(result.rows);
}));

app.post("/api/v1/suppliers", asyncRoute(async (request, response) => {
  const input = parse(supplierInput, request.body);
  const result = await pool.query(
    `INSERT INTO suppliers (name, contact_name, email, category)
     VALUES ($1, $2, $3, $4)
     RETURNING id, name, contact_name AS "contactName", email, category`,
    [input.name, input.contactName, input.email, input.category],
  );
  response.status(201).json(result.rows[0]);
}));

app.patch("/api/v1/suppliers/:id", asyncRoute(async (request, response) => {
  const input = parse(supplierUpdateInput, request.body);
  const result = await pool.query(
    `UPDATE suppliers SET name = COALESCE($1, name), contact_name = COALESCE($2, contact_name),
       email = COALESCE($3, email), category = COALESCE($4, category)
     WHERE id = $5
     RETURNING id, name, contact_name AS "contactName", email, category`,
    [input.name, input.contactName, input.email, input.category, request.params.id],
  );
  if (!result.rowCount) throw new HttpError(404, "Supplier not found");
  const count = await pool.query("SELECT COUNT(*)::int AS count FROM products WHERE supplier_id = $1", [request.params.id]);
  await invalidateProductsCache();
  response.json({ ...result.rows[0], productCount: count.rows[0].count });
}));

app.get("/api/v1/stock-movements", asyncRoute(async (_request, response) => {
  const result = await pool.query(
    `SELECT m.id, m.type, m.quantity, m.reason, m.created_by AS "createdBy", m.created_at AS "createdAt",
            p.id AS "productId", p.sku, p.name AS product
     FROM stock_movements m JOIN products p ON p.id = m.product_id
     ORDER BY m.created_at DESC LIMIT 200`,
  );
  response.json(result.rows);
}));

app.post("/api/v1/stock-movements", asyncRoute(async (request, response) => {
  const input = parse(movementInput, request.body);
  const movement = await inTransaction(async (client) => {
    const productResult = await client.query("SELECT id, stock FROM products WHERE id = $1 FOR UPDATE", [input.productId]);
    if (!productResult.rowCount) throw new HttpError(404, "Product not found");
    const currentStock = Number(productResult.rows[0].stock);
    if (input.type === "OUT" && input.quantity > currentStock) throw new HttpError(409, `Insufficient stock: ${currentStock} units available`);
    const stockChange = calculateStockChange(currentStock, input.type, input.quantity);
    if (!stockChange.ok) throw new HttpError(409, `Insufficient stock: ${currentStock} units available`);
    const nextStock = stockChange.stock;
    await client.query("UPDATE products SET stock = $1, updated_at = now() WHERE id = $2", [nextStock, input.productId]);
    const result = await client.query(
      `INSERT INTO stock_movements (product_id, type, quantity, reason, created_by)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, product_id AS "productId", type, quantity, reason, created_by AS "createdBy", created_at AS "createdAt"`,
      [input.productId, input.type, input.quantity, input.reason, input.createdBy],
    );
    return { ...result.rows[0], stock: nextStock };
  });
  await invalidateProductsCache();
  response.status(201).json(movement);
}));

app.get("/api/v1/purchase-orders", asyncRoute(async (_request, response) => {
  const result = await pool.query(
    `SELECT o.id, o.order_number AS "orderNumber", o.quantity, o.unit_cost AS "unitCost",
            o.quantity * o.unit_cost AS total, o.status, o.created_at AS "createdAt", o.received_at AS "receivedAt",
            s.id AS "supplierId", s.name AS supplier, p.id AS "productId", p.sku, p.name AS product
     FROM purchase_orders o JOIN suppliers s ON s.id = o.supplier_id
     JOIN products p ON p.id = o.product_id ORDER BY o.created_at DESC`,
  );
  response.json(result.rows);
}));

app.post("/api/v1/purchase-orders", asyncRoute(async (request, response) => {
  const input = parse(orderInput, request.body);
  const order = await inTransaction(async (client) => {
    const productResult = await client.query("SELECT id, cost FROM products WHERE id = $1", [input.productId]);
    if (!productResult.rowCount) throw new HttpError(404, "Product not found");
    const supplierResult = await client.query("SELECT id FROM suppliers WHERE id = $1", [input.supplierId]);
    if (!supplierResult.rowCount) throw new HttpError(404, "Supplier not found");
    const numberResult = await client.query("SELECT nextval('purchase_order_number_seq') AS sequence");
    const orderNumber = `PC-${String(numberResult.rows[0].sequence).padStart(6, "0")}`;
    const result = await client.query(
      `INSERT INTO purchase_orders (order_number, supplier_id, product_id, quantity, unit_cost)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, order_number AS "orderNumber", supplier_id AS "supplierId", product_id AS "productId", quantity, unit_cost AS "unitCost", status, created_at AS "createdAt"`,
      [orderNumber, input.supplierId, input.productId, input.quantity, productResult.rows[0].cost],
    );
    return result.rows[0] as Record<string, unknown>;
  });
  response.status(201).json(order);
}));

app.post("/api/v1/purchase-orders/:id/ship", asyncRoute(async (request, response) => {
  const result = await pool.query(
    "UPDATE purchase_orders SET status = 'IN_TRANSIT' WHERE id = $1 AND status = 'PENDING' RETURNING id, order_number AS \"orderNumber\", status",
    [request.params.id],
  );
  if (!result.rowCount) {
    const existing = await pool.query("SELECT status FROM purchase_orders WHERE id = $1", [request.params.id]);
    if (!existing.rowCount) throw new HttpError(404, "Purchase order not found");
    throw new HttpError(409, `Purchase order cannot be shipped from ${existing.rows[0].status}`);
  }
  response.json(result.rows[0]);
}));

app.post("/api/v1/purchase-orders/:id/receive", asyncRoute(async (request, response) => {
  const order = await inTransaction(async (client) => {
    const orderResult = await client.query(
      "SELECT id, order_number, product_id, quantity, status FROM purchase_orders WHERE id = $1 FOR UPDATE",
      [request.params.id],
    );
    if (!orderResult.rowCount) throw new HttpError(404, "Purchase order not found");
    const purchase = orderResult.rows[0];
    if (purchase.status === "RECEIVED") throw new HttpError(409, "Purchase order has already been received");
    const productResult = await client.query("SELECT stock FROM products WHERE id = $1 FOR UPDATE", [purchase.product_id]);
    if (!productResult.rowCount) throw new HttpError(404, "Product for purchase order not found");
    const nextStock = Number(productResult.rows[0].stock) + Number(purchase.quantity);
    await client.query("UPDATE products SET stock = $1, updated_at = now() WHERE id = $2", [nextStock, purchase.product_id]);
    await client.query(
      `INSERT INTO stock_movements (product_id, purchase_order_id, type, quantity, reason)
       VALUES ($1, $2, 'IN', $3, $4)`,
      [purchase.product_id, purchase.id, purchase.quantity, `Receipt of ${purchase.order_number}`],
    );
    await client.query("UPDATE purchase_orders SET status = 'RECEIVED', received_at = now() WHERE id = $1", [purchase.id]);
    return { id: purchase.id, orderNumber: purchase.order_number, status: "RECEIVED", stock: nextStock };
  });
  await invalidateProductsCache();
  response.json(order);
}));

app.use((_request, response) => response.status(404).json({ error: "Route not found" }));

const errorHandler: ErrorRequestHandler = (error: unknown, _request, response, _next) => {
  if (error instanceof HttpError) {
    response.status(error.status).json({ error: error.message });
    return;
  }
  if (typeof error === "object" && error !== null && "code" in error && error.code === "23505") {
    response.status(409).json({ error: "A record with the same unique value already exists" });
    return;
  }
  console.error("Unhandled API error:", error);
  response.status(500).json({ error: "Internal server error" });
};
app.use(errorHandler);

const server = app.listen(port, () => console.log(`Aurenza API listening on port ${port}`));

async function shutdown() {
  server.close();
  await Promise.all([pool.end(), redis.quit().catch((error: unknown) => console.error("Redis shutdown failed:", error))]);
}
process.on("SIGINT", () => { void shutdown(); });
process.on("SIGTERM", () => { void shutdown(); });
