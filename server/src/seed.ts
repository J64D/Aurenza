import { Pool } from "pg";

if (!process.env.DATABASE_URL) {
  throw new Error("DATABASE_URL must be configured");
}

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

type SupplierSeed = {
  name: string;
  contactName: string;
  email: string;
  category: string;
};

type ProductSeed = {
  sku: string;
  name: string;
  category: string;
  supplierName: string;
  cost: number;
  price: number;
  stock: number;
  minimumStock: number;
};

type OrderSeed = {
  orderNumber: string;
  supplierName: string;
  sku: string;
  quantity: number;
  status: "PENDING" | "IN_TRANSIT" | "RECEIVED";
};

const suppliers: SupplierSeed[] = [
  { name: "Nexa Distribuidora", contactName: "Marcos Vieira", email: "vendas@nexa.com.br", category: "Eletrônicos" },
  { name: "Forma Office", contactName: "Camila Prado", email: "contato@formaoffice.com.br", category: "Mobiliário" },
  { name: "PackLab Brasil", contactName: "Renato Alves", email: "comercial@packlab.com.br", category: "Embalagens" },
];

const products: ProductSeed[] = [
  { sku: "TEC-001", name: 'Monitor UltraWide 29"', category: "Eletrônicos", supplierName: "Nexa Distribuidora", cost: 849, price: 1199, stock: 42, minimumStock: 15 },
  { sku: "TEC-002", name: "Teclado mecânico K87", category: "Eletrônicos", supplierName: "Nexa Distribuidora", cost: 219, price: 349, stock: 8, minimumStock: 12 },
  { sku: "MOB-014", name: "Cadeira ergonômica Axis", category: "Mobiliário", supplierName: "Forma Office", cost: 689, price: 979, stock: 23, minimumStock: 8 },
  { sku: "EMB-032", name: "Caixa kraft reforçada M", category: "Embalagens", supplierName: "PackLab Brasil", cost: 3.4, price: 7.9, stock: 286, minimumStock: 80 },
  { sku: "TEC-008", name: "Webcam Full HD Pro", category: "Eletrônicos", supplierName: "Nexa Distribuidora", cost: 158, price: 269, stock: 5, minimumStock: 10 },
  { sku: "SUP-021", name: "Suporte articulado de mesa", category: "Acessórios", supplierName: "Forma Office", cost: 95, price: 179, stock: 31, minimumStock: 10 },
  { sku: "EMB-041", name: "Fita adesiva personalizada", category: "Embalagens", supplierName: "PackLab Brasil", cost: 8.5, price: 16.9, stock: 64, minimumStock: 30 },
  { sku: "SUP-029", name: "Mouse sem fio Ergo", category: "Acessórios", supplierName: "Nexa Distribuidora", cost: 76, price: 139, stock: 19, minimumStock: 10 },
];

const orders: OrderSeed[] = [
  { orderNumber: "PC-209", supplierName: "Nexa Distribuidora", sku: "TEC-001", quantity: 12, status: "IN_TRANSIT" },
  { orderNumber: "PC-208", supplierName: "Forma Office", sku: "MOB-014", quantity: 8, status: "PENDING" },
  { orderNumber: "PC-207", supplierName: "PackLab Brasil", sku: "EMB-032", quantity: 100, status: "RECEIVED" },
];

try {
  const existing = await pool.query<{ count: string }>("SELECT COUNT(*)::text AS count FROM products");
  const existingCount = Number(existing.rows[0]?.count ?? 0);
  if (existingCount > 0) {
    console.log(`Seed já aplicado: ${existingCount} produto(s) já existem. Nenhum dado foi inserido.`);
  } else {
    const supplierIds = new Map<string, string>();
    for (const supplier of suppliers) {
      const inserted = await pool.query<{ id: string }>(
        "INSERT INTO suppliers (name, contact_name, email, category) VALUES ($1, $2, $3, $4) RETURNING id",
        [supplier.name, supplier.contactName, supplier.email, supplier.category],
      );
      const id = inserted.rows[0]?.id;
      if (!id) throw new Error(`Falha ao inserir fornecedor ${supplier.name}`);
      supplierIds.set(supplier.name, id);
    }

    const productIds = new Map<string, { id: string; cost: number }>();
    let movements = 0;
    for (const product of products) {
      const supplierId = supplierIds.get(product.supplierName);
      if (!supplierId) throw new Error(`Fornecedor não encontrado: ${product.supplierName}`);
      const inserted = await pool.query<{ id: string }>(
        "INSERT INTO products (sku, name, category, supplier_id, unit, cost, price, stock, minimum_stock) VALUES ($1, $2, $3, $4, 'un', $5, $6, $7, $8) RETURNING id",
        [product.sku, product.name, product.category, supplierId, product.cost, product.price, product.stock, product.minimumStock],
      );
      const id = inserted.rows[0]?.id;
      if (!id) throw new Error(`Falha ao inserir produto ${product.sku}`);
      productIds.set(product.sku, { id, cost: product.cost });

      if (product.stock > 0) {
        await pool.query(
          "INSERT INTO stock_movements (product_id, type, quantity, reason, created_by) VALUES ($1, 'IN', $2, 'Estoque inicial', 'seed')",
          [id, product.stock],
        );
        movements += 1;
      }
    }

    for (const order of orders) {
      const supplierId = supplierIds.get(order.supplierName);
      const product = productIds.get(order.sku);
      if (!supplierId) throw new Error(`Fornecedor não encontrado: ${order.supplierName}`);
      if (!product) throw new Error(`Produto não encontrado: ${order.sku}`);
      await pool.query(
        "INSERT INTO purchase_orders (order_number, supplier_id, product_id, quantity, unit_cost, status, received_at) VALUES ($1, $2, $3, $4, $5, $6, CASE WHEN $6 = 'RECEIVED' THEN NOW() ELSE NULL END)",
        [order.orderNumber, supplierId, product.id, order.quantity, product.cost, order.status],
      );
    }

    console.log(
      `Seed aplicado: ${suppliers.length} fornecedores, ${products.length} produtos, ${movements} movimentações de entrada e ${orders.length} pedidos de compra inseridos.`,
    );
  }
} finally {
  await pool.end();
}
