import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDownLeft, ArrowDownRight, ArrowLeftRight, ArrowRight, ArrowUpRight,
  Bell, Boxes, Building2, CalendarDays, Check, ChevronDown, ChevronLeft,
  ChevronRight, CircleAlert, ClipboardList, CreditCard, Download, FileBarChart,
  LayoutDashboard, Menu, Moon, MoreHorizontal, Package, Plus, Search, Settings2,
  ShoppingBag, ShoppingCart, Sun, Truck, Users, Wallet, X, type LucideIcon,
} from "lucide-react";

type Page = "Visão geral" | "Produtos" | "Movimentações" | "Compras" | "Fornecedores" | "Financeiro" | "Relatórios";
type Product = { id: string; sku: string; name: string; category: string; supplier: string; cost: number; price: number; stock: number; minimum: number; unit: string };
type Supplier = { id: string; name: string; contact: string; email: string; category: string; products: number; initials: string };
type Movement = { id: string; productId: string; product: string; sku: string; type: "Entrada" | "Saída" | "Ajuste"; quantity: number; date: string; timestamp?: string; reason: string; user: string };
type Order = { id: string; apiId?: string; supplier: string; product: string; productId: string; quantity: number; total: number; date: string; status: "Recebido" | "Aguardando" | "Em trânsito" };
type ModalType = "product" | "supplier" | "movement" | "order" | null;

const apiBaseUrl = (import.meta.env.VITE_API_BASE_URL || "http://localhost:4000").replace(/\/+$/, "");
async function apiRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${apiBaseUrl}${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", ...init?.headers },
  });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.error || `Falha na API (${response.status})`);
  }
  return response.status === 204 ? undefined as T : response.json() as Promise<T>;
}

const fromApiProduct = (row: any, suppliers: Supplier[]): Product => ({
  id: row.id, sku: row.sku, name: row.name, category: row.category,
  supplier: row.supplier || suppliers.find((item) => item.id === row.supplierId)?.name || "Sem fornecedor",
  cost: Number(row.cost), price: Number(row.price), stock: Number(row.stock),
  minimum: Number(row.minimumStock), unit: row.unit || "un",
});
const fromApiSupplier = (row: any): Supplier => ({
  id: row.id, name: row.name, contact: row.contactName, email: row.email,
  category: row.category, products: Number(row.productCount || 0),
  initials: row.name.split(/\s+/).slice(0, 2).map((part: string) => part[0]).join("").toUpperCase(),
});
const fromApiMovement = (row: any): Movement => ({
  id: row.id, productId: row.productId, product: row.product, sku: row.sku,
  type: row.type === "IN" ? "Entrada" : "Saída", quantity: Number(row.quantity),
  timestamp: row.createdAt,
  date: new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" }).format(new Date(row.createdAt)),
  reason: row.reason, user: row.createdBy || "Sistema",
});
const fromApiOrder = (row: any): Order => ({
  id: row.orderNumber, apiId: row.id, supplier: row.supplier, product: row.product, productId: row.productId,
  quantity: Number(row.quantity), total: Number(row.total ?? Number(row.unitCost) * Number(row.quantity)),
  date: new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "short", year: "numeric" }).format(new Date(row.createdAt)),
  status: row.status === "RECEIVED" ? "Recebido" : row.status === "IN_TRANSIT" ? "Em trânsito" : "Aguardando",
});

const initialProducts: Product[] = [
  { id: "p1", sku: "TEC-001", name: "Monitor UltraWide 29”", category: "Eletrônicos", supplier: "Nexa Distribuidora", cost: 849, price: 1199, stock: 42, minimum: 15, unit: "un" },
  { id: "p2", sku: "TEC-002", name: "Teclado mecânico K87", category: "Eletrônicos", supplier: "Nexa Distribuidora", cost: 219, price: 349, stock: 8, minimum: 12, unit: "un" },
  { id: "p3", sku: "MOB-014", name: "Cadeira ergonômica Axis", category: "Mobiliário", supplier: "Forma Office", cost: 689, price: 979, stock: 23, minimum: 8, unit: "un" },
  { id: "p4", sku: "EMB-032", name: "Caixa kraft reforçada M", category: "Embalagens", supplier: "PackLab Brasil", cost: 3.4, price: 7.9, stock: 286, minimum: 80, unit: "un" },
  { id: "p5", sku: "TEC-008", name: "Webcam Full HD Pro", category: "Eletrônicos", supplier: "Nexa Distribuidora", cost: 158, price: 269, stock: 5, minimum: 10, unit: "un" },
  { id: "p6", sku: "SUP-021", name: "Suporte articulado de mesa", category: "Acessórios", supplier: "Forma Office", cost: 95, price: 179, stock: 31, minimum: 10, unit: "un" },
  { id: "p7", sku: "EMB-041", name: "Fita adesiva personalizada", category: "Embalagens", supplier: "PackLab Brasil", cost: 8.5, price: 16.9, stock: 64, minimum: 30, unit: "un" },
  { id: "p8", sku: "SUP-029", name: "Mouse sem fio Ergo", category: "Acessórios", supplier: "Nexa Distribuidora", cost: 76, price: 139, stock: 19, minimum: 10, unit: "un" },
];

const initialSuppliers: Supplier[] = [
  { id: "f1", name: "Nexa Distribuidora", contact: "Marcos Vieira", email: "vendas@nexa.com.br", category: "Eletrônicos", products: 4, initials: "ND" },
  { id: "f2", name: "Forma Office", contact: "Camila Prado", email: "contato@formaoffice.com.br", category: "Mobiliário", products: 2, initials: "FO" },
  { id: "f3", name: "PackLab Brasil", contact: "Renato Alves", email: "comercial@packlab.com.br", category: "Embalagens", products: 2, initials: "PB" },
];

const initialMovements: Movement[] = [
  { id: "MOV-1048", productId: "p1", product: "Monitor UltraWide 29”", sku: "TEC-001", type: "Entrada", quantity: 12, date: "Hoje, 10:42", reason: "Pedido de compra #PC-209", user: "Rafael Martins" },
  { id: "MOV-1047", productId: "p2", product: "Teclado mecânico K87", sku: "TEC-002", type: "Saída", quantity: 3, date: "Hoje, 10:18", reason: "Venda #VD-8921", user: "Marina Costa" },
  { id: "MOV-1046", productId: "p4", product: "Caixa kraft reforçada M", sku: "EMB-032", type: "Saída", quantity: 24, date: "Hoje, 09:55", reason: "Venda #VD-8920", user: "Marina Costa" },
  { id: "MOV-1045", productId: "p3", product: "Cadeira ergonômica Axis", sku: "MOB-014", type: "Entrada", quantity: 8, date: "Hoje, 09:12", reason: "Reposição de estoque", user: "Rafael Martins" },
  { id: "MOV-1044", productId: "p5", product: "Webcam Full HD Pro", sku: "TEC-008", type: "Saída", quantity: 2, date: "Ontem, 16:40", reason: "Venda #VD-8915", user: "Marina Costa" },
];

const initialOrders: Order[] = [
  { id: "PC-209", supplier: "Nexa Distribuidora", product: "Monitor UltraWide 29”", productId: "p1", quantity: 12, total: 10188, date: "16 nov, 2026", status: "Em trânsito" },
  { id: "PC-208", supplier: "Forma Office", product: "Cadeira ergonômica Axis", productId: "p3", quantity: 8, total: 5512, date: "15 nov, 2026", status: "Aguardando" },
  { id: "PC-207", supplier: "PackLab Brasil", product: "Caixa kraft reforçada M", productId: "p4", quantity: 100, total: 340, date: "14 nov, 2026", status: "Recebido" },
];

const navigation: { name: Page; icon: LucideIcon; group: string }[] = [
  { name: "Visão geral", icon: LayoutDashboard, group: "WORKSPACE" },
  { name: "Produtos", icon: Package, group: "WORKSPACE" },
  { name: "Movimentações", icon: ArrowLeftRight, group: "WORKSPACE" },
  { name: "Compras", icon: ShoppingCart, group: "WORKSPACE" },
  { name: "Fornecedores", icon: Truck, group: "GESTÃO" },
  { name: "Financeiro", icon: Wallet, group: "GESTÃO" },
  { name: "Relatórios", icon: FileBarChart, group: "GESTÃO" },
];

const currency = (amount: number) => amount.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

function stockState(product: Product) {
  if (product.stock <= product.minimum) return { text: "Estoque baixo", tone: "low" };
  if (product.stock <= product.minimum * 1.5) return { text: "Atenção", tone: "watch" };
  return { text: "Em estoque", tone: "good" };
}

function App() {
  const [page, setPage] = useState<Page>("Visão geral");
  const [products, setProducts] = useState(initialProducts);
  const [suppliers, setSuppliers] = useState(initialSuppliers);
  const [movements, setMovements] = useState(initialMovements);
  const [orders, setOrders] = useState(initialOrders);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("Todas as categorias");
  const [modal, setModal] = useState<ModalType>(null);
  const [dark, setDark] = useState(false);
  const [mobileNav, setMobileNav] = useState(false);
  const [notifications, setNotifications] = useState(false);
  const [toast, setToast] = useState("");
  const [pageIndex, setPageIndex] = useState(1);
  const [sortByName, setSortByName] = useState(true);
  const [apiConnected, setApiConnected] = useState<boolean | null>(null);
  const [apiError, setApiError] = useState("");
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [editingSupplier, setEditingSupplier] = useState<Supplier | null>(null);
  const [movementProductId, setMovementProductId] = useState("");
  const searchInputRef = useRef<HTMLInputElement>(null);

  async function loadFromApi(): Promise<boolean> {
    try {
      const [productRows, supplierRows, movementRows, orderRows] = await Promise.all([
        apiRequest<any[]>("/api/v1/products"), apiRequest<any[]>("/api/v1/suppliers"),
        apiRequest<any[]>("/api/v1/stock-movements"), apiRequest<any[]>("/api/v1/purchase-orders"),
      ]);
      const nextSuppliers = supplierRows.map(fromApiSupplier);
      setSuppliers(nextSuppliers);
      setProducts(productRows.map((row) => fromApiProduct(row, nextSuppliers)));
      setMovements(movementRows.map(fromApiMovement));
      setOrders(orderRows.map(fromApiOrder));
      setApiConnected(true);
      setApiError("");
      return true;
    } catch (error) {
      setApiConnected(false);
      setApiError(error instanceof Error ? error.message : "Não foi possível acessar a API");
      return false;
    }
  }

  useEffect(() => { void loadFromApi(); }, []);
  useEffect(() => {
    const onShortcut = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLocaleLowerCase() === "k") {
        event.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onShortcut);
    return () => window.removeEventListener("keydown", onShortcut);
  }, []);

  const lowStock = products.filter((product) => product.stock <= product.minimum);
  const stockValue = products.reduce((sum, product) => sum + product.cost * product.stock, 0);
  const filteredProducts = useMemo(() => {
    const term = search.trim().toLocaleLowerCase("pt-BR");
    const result = products.filter((product) => {
      const matchesSearch = !term || [product.name, product.sku, product.supplier, product.category].some((value) => value.toLocaleLowerCase("pt-BR").includes(term));
      return matchesSearch && (category === "Todas as categorias" || product.category === category);
    });
    return sortByName ? [...result].sort((a, b) => a.name.localeCompare(b.name, "pt-BR")) : result;
  }, [products, search, category, sortByName]);
  const filteredOrders = useMemo(() => {
    const term = search.trim().toLocaleLowerCase("pt-BR");
    return orders.filter((order) => !term || [order.id, order.product, order.supplier, order.status].some((value) => value.toLocaleLowerCase("pt-BR").includes(term)));
  }, [orders, search]);
  const pageSize = 6;
  const pages = Math.max(1, Math.ceil(filteredProducts.length / pageSize));
  const visibleProducts = filteredProducts.slice((pageIndex - 1) * pageSize, pageIndex * pageSize);

  function notify(message: string) {
    setToast(message);
    window.setTimeout(() => setToast(""), 2700);
  }

  async function saveProduct(data: { name: string; sku: string; category: string; supplier: string; cost: number; price: number; stock: number; minimum: number }) {
    const duplicate = products.some((product) => product.sku.toLocaleLowerCase() === data.sku.toLocaleLowerCase() && product.id !== editingProduct?.id);
    if (duplicate) { notify("Já existe um produto com esse SKU"); return; }
    try {
      const supplierId = suppliers.find((item) => item.name === data.supplier)?.id;
      const payload = { sku: data.sku, name: data.name, category: data.category, supplierId, cost: data.cost, price: data.price, minimumStock: data.minimum };
      if (editingProduct) {
        await apiRequest(`/api/v1/products/${editingProduct.id}`, { method: "PATCH", body: JSON.stringify(payload) });
      } else {
        await apiRequest("/api/v1/products", { method: "POST", body: JSON.stringify({ ...payload, stock: data.stock }) });
      }
      if (!await loadFromApi()) throw new Error("Salvo, mas não foi possível atualizar os dados exibidos");
    } catch (error) { notify(error instanceof Error ? error.message : "Não foi possível salvar o produto"); return; }
    setModal(null); setEditingProduct(null); setPage("Produtos"); setPageIndex(1);
    notify(editingProduct ? `Produto ${data.sku} atualizado` : `Produto ${data.sku} cadastrado`);
  }

  async function saveSupplier(data: { name: string; contact: string; email: string; category: string }) {
    try {
      const payload = { name: data.name, contactName: data.contact, email: data.email, category: data.category };
      if (editingSupplier) await apiRequest(`/api/v1/suppliers/${editingSupplier.id}`, { method: "PATCH", body: JSON.stringify(payload) });
      else await apiRequest("/api/v1/suppliers", { method: "POST", body: JSON.stringify(payload) });
      if (!await loadFromApi()) throw new Error("Salvo, mas não foi possível atualizar os dados exibidos");
    } catch (error) { notify(error instanceof Error ? error.message : "Não foi possível salvar o fornecedor"); return; }
    setModal(null); setEditingSupplier(null); setPage("Fornecedores");
    notify(editingSupplier ? `${data.name} atualizado` : `${data.name} adicionado aos fornecedores`);
  }

  async function saveMovement(data: { productId: string; type: "Entrada" | "Saída"; quantity: number; reason: string }) {
    const product = products.find((item) => item.id === data.productId);
    if (!product) return;
    if (data.type === "Saída" && data.quantity > product.stock) {
      notify(`Saldo insuficiente: há ${product.stock} ${product.unit} disponíveis`);
      return;
    }
    const type = data.type === "Entrada" ? "IN" : "OUT";
    try {
      const movement = await apiRequest<{ stock: number }>("/api/v1/stock-movements", { method: "POST", body: JSON.stringify({ productId: data.productId, type, quantity: data.quantity, reason: data.reason, createdBy: "Júlia Santos" }) });
      await loadFromApi();
      setModal(null); setPage("Movimentações");
      notify(`${data.type} registrada · saldo atualizado para ${movement.stock} ${product.unit}`);
      return;
    } catch (error) { notify(error instanceof Error ? error.message : "Não foi possível registrar a movimentação"); return; }
  }

  async function saveOrder(data: { productId: string; supplier: string; quantity: number }) {
    const product = products.find((item) => item.id === data.productId);
    if (!product) return;
    const supplierId = suppliers.find((item) => item.name === data.supplier)?.id;
    if (!supplierId) { notify("Selecione um fornecedor cadastrado"); return; }
    let orderNumber = "";
    try {
      const createdOrder = await apiRequest<{ orderNumber: string }>("/api/v1/purchase-orders", { method: "POST", body: JSON.stringify({ productId: data.productId, supplierId, quantity: data.quantity }) });
      orderNumber = createdOrder.orderNumber;
      await loadFromApi();
    } catch (error) { notify(error instanceof Error ? error.message : "Não foi possível criar o pedido"); return; }
    setModal(null);
    setPage("Compras");
    notify(orderNumber ? `Pedido ${orderNumber} criado` : "Pedido criado");
  }

  async function receiveOrder(order: Order) {
    if (order.status === "Recebido") return;
    if (!order.apiId) { notify("Pedido sem identificador da API; atualize os dados e tente novamente"); return; }
    try {
      await apiRequest(`/api/v1/purchase-orders/${order.apiId}/receive`, { method: "POST" });
      if (!await loadFromApi()) throw new Error("Recebido, mas não foi possível atualizar os dados exibidos");
    } catch (error) { notify(error instanceof Error ? error.message : "Não foi possível receber o pedido"); return; }
    notify(`${order.id} recebido · estoque atualizado`);
  }

  async function shipOrder(order: Order) {
    if (order.status !== "Aguardando" || !order.apiId) return;
    try {
      await apiRequest(`/api/v1/purchase-orders/${order.apiId}/ship`, { method: "POST" });
      if (!await loadFromApi()) throw new Error("Pedido despachado, mas não foi possível atualizar os dados exibidos");
    } catch (error) { notify(error instanceof Error ? error.message : "Não foi possível despachar o pedido"); return; }
    notify(`${order.id} marcado como em trânsito`);
  }

  function exportProducts() {
    const columns = ["SKU", "Produto", "Categoria", "Fornecedor", "Custo", "Preço", "Estoque", "Mínimo"];
    const rows = filteredProducts.map((item) => [item.sku, item.name, item.category, item.supplier, item.cost.toFixed(2), item.price.toFixed(2), String(item.stock), String(item.minimum)]);
    const csv = [columns, ...rows].map((row) => row.map((field) => `"${field.replace(/"/g, '""')}"`).join(";")).join("\n");
    const url = URL.createObjectURL(new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "aurenza-relatorio-estoque.csv";
    link.click();
    URL.revokeObjectURL(url);
    notify("Relatório de estoque exportado");
  }

  const openModal = (type: ModalType) => { setEditingProduct(null); setEditingSupplier(null); setMovementProductId(""); setModal(type); };
  const openEditProduct = (product: Product) => { setEditingProduct(product); setEditingSupplier(null); setModal("product"); };
  const openEditSupplier = (supplier: Supplier) => { setEditingSupplier(supplier); setEditingProduct(null); setModal("supplier"); };
  const openMovement = (productId = "") => { setMovementProductId(productId); setModal("movement"); };

  return (
    <div className={`erp-shell${dark ? " dark" : ""}`}>
      <aside className={`sidebar${mobileNav ? " sidebar-open" : ""}`}>
        <div className="brand">
          <img className="brand-logo" src="/brand/aurenza-logo.png" alt="Aurenza ERP" />
          <button className="icon-btn mobile-close" onClick={() => setMobileNav(false)} aria-label="Fechar menu"><X size={18} /></button>
        </div>
        <button className="company-switch" onClick={() => notify("Workspace: Ateliê Norte")}><span className="company-icon"><Building2 size={16} /></span><span className="company-copy"><strong>Ateliê Norte</strong><small>Plano profissional</small></span><ChevronDown size={15} /></button>
        <nav className="side-nav" aria-label="Navegação principal">
          {["WORKSPACE", "GESTÃO"].map((group) => <div key={group}><div className="nav-caption">{group}</div>{navigation.filter((item) => item.group === group).map(({ name, icon: Icon }) => <button key={name} className={`nav-item${page === name ? " active" : ""}`} onClick={() => { setPage(name); setMobileNav(false); }}><Icon size={17} strokeWidth={1.8} /><span>{name}</span>{name === "Produtos" && <span className="nav-number">{products.length}</span>}{name === "Compras" && orders.some((order) => order.status !== "Recebido") && <i className="nav-indicator" />}</button>)}</div>)}
        </nav>
        <div className="sidebar-spacer" />
        <div className="sidebar-stock-card"><div className="stock-card-icon"><CircleAlert size={16} /></div><div><strong>{lowStock.length} produtos precisam de atenção</strong><span>Reponha antes que acabem.</span></div><button onClick={() => { setPage("Produtos"); setCategory("Todas as categorias"); }} aria-label="Ver produtos com estoque baixo"><ArrowRight size={14} /></button><div className="stock-card-progress"><span style={{ width: `${Math.min(100, (lowStock.length / Math.max(products.length, 1)) * 100)}%` }} /></div></div>
        <button className="account-card" onClick={() => notify("Conta de Júlia Santos")}><div className="user-avatar">JS</div><span><strong>Júlia Santos</strong><small>Administradora</small></span><MoreHorizontal size={18} /></button>
      </aside>
      {mobileNav && <button className="mobile-backdrop" onClick={() => setMobileNav(false)} aria-label="Fechar menu" />}

      <main className="main-area">
        <header className="topbar">
          <div className="breadcrumb"><button className="icon-btn mobile-menu" onClick={() => setMobileNav(true)} aria-label="Abrir menu"><Menu size={19} /></button><span>Ateliê Norte</span><ChevronRight size={14} /><strong>{page}</strong></div>
          <div className="top-actions">
            <label className="top-search"><Search size={16} /><input ref={searchInputRef} value={search} onChange={(event) => { setSearch(event.target.value); setPageIndex(1); }} placeholder="Buscar produtos, pedidos..." /><kbd>⌘ K</kbd></label>
            <span className="top-divider" />
            <button className="icon-btn" onClick={() => setDark(!dark)} aria-label={dark ? "Usar tema claro" : "Usar tema escuro"}>{dark ? <Sun size={18} /> : <Moon size={18} />}</button>
            <div className="notification-wrap"><button className="icon-btn notification-trigger" onClick={() => setNotifications(!notifications)} aria-label={`Notificações: ${lowStock.length} produtos com estoque baixo e ${orders.filter((order) => order.status !== "Recebido").length} pedidos abertos`}><Bell size={18} />{(lowStock.length > 0 || orders.some((order) => order.status !== "Recebido")) && <i />}</button>{notifications && <div className="notification-panel"><div className="notification-heading"><strong>Notificações</strong><button onClick={() => setNotifications(false)} aria-label="Fechar"><X size={15} /></button></div>{lowStock.slice(0, 3).map((product) => <div className="notification-line" key={`low-${product.id}`}><span className="notification-bullet red" /><p><strong>Estoque baixo</strong><br />{product.name}: {product.stock} un. (mínimo {product.minimum}).</p></div>)}{orders.filter((order) => order.status !== "Recebido").slice(0, 3).map((order) => <div className="notification-line" key={`order-${order.id}`}><span className="notification-bullet green" /><p><strong>{order.status === "Aguardando" ? "Pedido aguardando despacho" : "Pedido em trânsito"}</strong><br />{order.id} · {order.supplier}</p></div>)}{!lowStock.length && !orders.some((order) => order.status !== "Recebido") && <div className="notification-line"><span className="notification-bullet green" /><p><strong>Tudo em dia</strong><br />Sem alertas de estoque ou compras.</p></div>}<button className="notification-link" onClick={() => { setPage(lowStock.length ? "Produtos" : "Compras"); setNotifications(false); }}>{lowStock.length ? "Ver produtos com atenção" : "Ver pedidos"} <ArrowRight size={13} /></button></div>}</div>
            <div className="user-avatar top-user">JS</div>
          </div>
        </header>

        <div className="page-content">
          <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: 10, fontSize: 12, color: apiConnected ? "#24936e" : apiConnected === false ? "#a17a27" : "#7d8492" }} role="status">
            {apiConnected ? "● API conectada · dados persistidos" : apiConnected === false ? <><span title={apiError}>● API indisponível</span> · <button className="text-link" onClick={() => void loadFromApi()}>Tentar novamente</button></> : "Conectando à API…"}
          </div>
          <PageHeading page={page} lowCount={lowStock.length} onAction={openModal} onExport={exportProducts} />
          {page === "Visão geral" && <Dashboard products={products} lowStock={lowStock} stockValue={stockValue} movements={movements} orders={orders} suppliers={suppliers} onNavigate={setPage} />}
          {page === "Produtos" && <ProductsPage products={visibleProducts} allCount={filteredProducts.length} lowStockCount={lowStock.length} search={search} setSearch={setSearch} category={category} setCategory={setCategory} pageIndex={pageIndex} pages={pages} setPageIndex={setPageIndex} sortByName={sortByName} setSortByName={setSortByName} onCreate={() => openModal("product")} onMovement={() => openMovement()} onEdit={openEditProduct} />}
          {page === "Movimentações" && <MovementsPage movements={movements} onCreate={() => openModal("movement")} />}
          {page === "Compras" && <PurchasesPage orders={filteredOrders} onCreate={() => openModal("order")} onReceive={receiveOrder} onShip={shipOrder} />}
          {page === "Fornecedores" && <SuppliersPage suppliers={suppliers.filter((supplier) => !search || [supplier.name, supplier.contact, supplier.email, supplier.category].some((value) => value.toLocaleLowerCase("pt-BR").includes(search.trim().toLocaleLowerCase("pt-BR"))))} onCreate={() => openModal("supplier")} onEdit={openEditSupplier} onContact={(supplier) => { window.location.href = `mailto:${supplier.email}`; }} />}
          {page === "Financeiro" && <FinancePage orders={orders} products={products} />}
          {page === "Relatórios" && <ReportsPage products={products} lowStock={lowStock} movements={movements} stockValue={stockValue} onExport={exportProducts} />}
        </div>
      </main>
      {modal && <EntityModal key={`${modal}-${editingProduct?.id || editingSupplier?.id || "new"}`} type={modal} products={products} suppliers={suppliers} productToEdit={editingProduct} supplierToEdit={editingSupplier} initialProductId={movementProductId} onClose={() => { setModal(null); setEditingProduct(null); setEditingSupplier(null); }} onProduct={saveProduct} onSupplier={saveSupplier} onMovement={saveMovement} onOrder={saveOrder} />}
      {toast && <div className="toast"><span><Check size={14} /></span>{toast}</div>}
    </div>
  );
}

function PageHeading({ page, lowCount, onAction, onExport }: { page: Page; lowCount: number; onAction: (type: ModalType) => void; onExport: () => void }) {
  const content: Record<Page, { eyebrow: string; title: string; subtitle: string; action?: string; modal?: ModalType }> = {
    "Visão geral": { eyebrow: "SEGUNDA-FEIRA, 16 DE NOVEMBRO DE 2026 · DEPÓSITO PRINCIPAL", title: "Visão geral", subtitle: "Indicadores de estoque, compras e movimentações da operação.", action: "Nova movimentação", modal: "movement" },
    Produtos: { eyebrow: "CATÁLOGO E ESTOQUE", title: "Produtos", subtitle: "Gerencie seu catálogo e mantenha o estoque sob controle.", action: "Adicionar produto", modal: "product" },
    Movimentações: { eyebrow: "RASTREABILIDADE DE ESTOQUE", title: "Movimentações", subtitle: "Entradas, saídas e ajustes registrados no seu estoque.", action: "Registrar movimentação", modal: "movement" },
    Compras: { eyebrow: "SUPRIMENTOS E REPOSIÇÃO", title: "Ordens de compra", subtitle: "Acompanhe pedidos de reposição do envio ao recebimento.", action: "Nova ordem", modal: "order" },
    Fornecedores: { eyebrow: "REDE DE PARCEIROS", title: "Fornecedores", subtitle: "Centralize contatos, categorias e relacionamento comercial.", action: "Novo fornecedor", modal: "supplier" },
    Financeiro: { eyebrow: "CONTAS E RESULTADOS", title: "Financeiro", subtitle: "Uma visão simples e clara das entradas e compromissos.", action: "Registrar saída", modal: "movement" },
    Relatórios: { eyebrow: "ANÁLISE E INTELIGÊNCIA", title: "Relatórios", subtitle: "Dados acionáveis para decisões melhores e mais rápidas.", action: "Exportar dados" },
  };
  const item = content[page];
  if (page === "Visão geral") item.eyebrow = `${new Intl.DateTimeFormat("pt-BR", { weekday: "long", day: "2-digit", month: "long", year: "numeric" }).format(new Date()).toLocaleUpperCase("pt-BR")} · DEPÓSITO PRINCIPAL`;
  return <div className="page-heading"><div><div className="eyebrow"><span className="eyebrow-dot" />{item.eyebrow}</div><h1>{item.title}{page === "Visão geral" && <span className="greeting-dot">.</span>}</h1><p>{item.subtitle}</p></div><div className="heading-actions"><button className="button button-quiet" onClick={onExport}><Download size={15} /><span>Exportar</span></button><button className="button button-primary" onClick={() => item.modal ? onAction(item.modal) : onExport()}><Plus size={16} />{item.action}</button>{page === "Produtos" && lowCount > 0 && <span className="heading-alert"><CircleAlert size={13} /> {lowCount} alertas</span>}</div></div>;
}

function Metric({ title, value, note, change, icon: Icon, tone, direction = "up" }: { title: string; value: string; note: string; change: string; icon: LucideIcon; tone: string; direction?: "up" | "down" }) {
  const Trend = direction === "up" ? ArrowUpRight : ArrowDownRight;
  return <article className="metric-card"><div className="metric-head"><span>{title}</span><div className={`metric-icon ${tone}`}><Icon size={17} /></div></div><div className="metric-value">{value}</div><div className="metric-footer"><span>{note}</span><b className={direction === "up" ? "trend-good" : "trend-neutral"}><Trend size={12} />{change}</b></div></article>;
}

function Dashboard({ products, lowStock, stockValue, movements, orders, suppliers, onNavigate }: { products: Product[]; lowStock: Product[]; stockValue: number; movements: Movement[]; orders: Order[]; suppliers: Supplier[]; onNavigate: (page: Page) => void }) {
  const units = products.reduce((sum, product) => sum + product.stock, 0);
  const pendingOrders = orders.filter((order) => order.status !== "Recebido").length;
  const categoryTotals = products.reduce<Record<string, number>>((accumulator, product) => {
    accumulator[product.category] = (accumulator[product.category] || 0) + product.cost * product.stock;
    return accumulator;
  }, {});
  const categories = Object.entries(categoryTotals).sort((a, b) => b[1] - a[1]);
  const today = new Date();
  const weekDates = Array.from({ length: 7 }, (_, index) => { const date = new Date(today); date.setDate(today.getDate() - 6 + index); return date; });
  const dailyTotals = weekDates.map((date) => movements.reduce((totals, movement) => {
    if (!movement.timestamp) return totals;
    const createdAt = new Date(movement.timestamp);
    if (createdAt.toDateString() === date.toDateString()) totals[movement.type === "Entrada" ? 0 : 1] += movement.quantity;
    return totals;
  }, [0, 0]));
  const chartMax = Math.max(1, ...dailyTotals.flat());
  const chartPath = (series: number[]) => series.map((value, index) => `${index ? "L" : "M"}${index * 120} ${176 - (value / chartMax) * 150}`).join(" ");
  const entryPath = chartPath(dailyTotals.map((totals) => totals[0]));
  const exitPath = chartPath(dailyTotals.map((totals) => totals[1]));
  const entryTotal = dailyTotals.reduce((sum, totals) => sum + totals[0], 0);
  const exitTotal = dailyTotals.reduce((sum, totals) => sum + totals[1], 0);
  const dateLabel = (date: Date) => new Intl.DateTimeFormat("pt-BR", { weekday: "short", day: "2-digit" }).format(date).replace(".", "");
  return <>
    <section className="metrics-grid operations-metrics">
      <Metric title="Valor em estoque" value={currency(stockValue)} note="custo total do inventário" change="Valor atual" icon={Wallet} tone="green" />
      <Metric title="Unidades disponíveis" value={units.toLocaleString("pt-BR")} note={`${products.length} produtos cadastrados`} change="Saldo atual" icon={Boxes} tone="blue" />
      <Metric title="Abaixo do mínimo" value={String(lowStock.length).padStart(2, "0")} note="produtos para repor" change={lowStock.length ? "Atenção" : "Tudo certo"} icon={CircleAlert} tone="amber" direction="down" />
      <Metric title="Compras em aberto" value={String(pendingOrders).padStart(2, "0")} note="pedidos aguardando chegada" change={`${suppliers.length} fornecedores`} icon={ShoppingCart} tone="violet" />
    </section>
    <section className="dashboard-grid">
      <div className="panel inventory-chart">
        <div className="panel-heading"><div><h2>Movimentação de estoque</h2><p>Entradas e saídas nos últimos 7 dias</p></div><button className="range-button" onClick={() => onNavigate("Relatórios")}><CalendarDays size={14} /> Esta semana <ChevronDown size={13} /></button></div>
        <div className="chart-legend"><span><i className="legend-entry" /> Entradas <strong>{entryTotal}</strong></span><span><i className="legend-exit" /> Saídas <strong>{exitTotal}</strong></span></div>
        <div className="chart-body"><div className="chart-y"><span>{chartMax}</span><span>{Math.round(chartMax * .75)}</span><span>{Math.round(chartMax * .5)}</span><span>{Math.round(chartMax * .25)}</span><span>0</span></div><svg viewBox="0 0 720 190" preserveAspectRatio="none" role="img" aria-label="Movimentações reais registradas nos últimos sete dias"><defs><linearGradient id="entryFill" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#27866f" stopOpacity=".17" /><stop offset="100%" stopColor="#27866f" stopOpacity="0" /></linearGradient></defs>{[18, 55, 92, 129, 166].map((y) => <line key={y} x1="0" x2="720" y1={y} y2={y} className="grid-line" />)}<path d={`${entryPath} L720 180 L0 180Z`} fill="url(#entryFill)" /><path d={entryPath} className="chart-stroke entry-line" /><path d={exitPath} className="chart-stroke exit-line" /><circle cx="720" cy={176 - (dailyTotals[6][0] / chartMax) * 150} r="4" className="chart-dot entry-dot" /><circle cx="720" cy={176 - (dailyTotals[6][1] / chartMax) * 150} r="4" className="chart-dot exit-dot" /></svg></div>
        <div className="chart-x">{weekDates.map((date) => <span key={date.toISOString()}>{dateLabel(date)}</span>)}</div>
      </div>
      <div className="panel category-panel">
        <div className="panel-heading"><div><h2>Valor por categoria</h2><p>Capital aplicado no inventário</p></div><button className="text-link" onClick={() => onNavigate("Relatórios")}>Detalhes <ArrowRight size={13} /></button></div>
        <div className="category-breakdown">{categories.map(([name, value], index) => <div className="category-row" key={name}><div><span><i className={`cat-a cat-index-${index}`} />{name}</span><strong>{currency(value)}</strong></div><div className="category-row-track"><i className={`cat-fill-${index}`} style={{ width: `${stockValue ? (value / stockValue) * 100 : 0}%` }} /></div></div>)}</div>
      </div>
    </section>
    <section className="lower-grid">
      <div className="panel low-stock-panel">
        <div className="panel-heading"><div><h2>Requer atenção <span className="small-count">{lowStock.length}</span></h2><p>Produtos no nível mínimo ou abaixo</p></div><button className="text-link" onClick={() => onNavigate("Produtos")}>Ver catálogo <ArrowRight size={13} /></button></div>
        {lowStock.length ? <div className="attention-list">{lowStock.slice(0, 4).map((product, index) => <div className="attention-row" key={product.id}><div className={`product-glyph glyph-${index % 4}`}><Package size={16} /></div><div className="attention-product"><strong>{product.name}</strong><span>{product.sku} · {product.category}</span></div><div className="attention-level"><strong>{product.stock} <span>/ {product.minimum} mín.</span></strong><div><i style={{ width: `${Math.min(100, (product.stock / product.minimum) * 100)}%` }} /></div></div><span className="stock-tag low">Repor</span></div>)}</div> : <div className="empty-inline"><Check size={16} /> Todos os níveis de estoque estão saudáveis.</div>}
      </div>
      <div className="panel recent-panel"><div className="panel-heading"><div><h2>Atividade recente</h2><p>Últimas atualizações do estoque</p></div><button className="text-link" onClick={() => onNavigate("Movimentações")}>Ver todas <ArrowRight size={13} /></button></div><div className="activity-feed">{movements.slice(0, 4).map((movement) => <div className="activity-row" key={movement.id}><div className={`activity-icon ${movement.type === "Entrada" ? "activity-in" : "activity-out"}`}>{movement.type === "Entrada" ? <ArrowDownLeft size={15} /> : <ArrowUpRight size={15} />}</div><div className="activity-copy"><strong>{movement.product}</strong><span>{movement.reason}</span></div><div className="activity-amount"><strong className={movement.type === "Entrada" ? "amount-in" : "amount-out"}>{movement.type === "Entrada" ? "+" : "−"}{movement.quantity}</strong><span>{movement.date}</span></div></div>)}</div></div>
    </section>
    <div className="dashboard-footer-note"><div><Check size={15} /></div><span><strong>Operação em dia.</strong> Seu estoque está sincronizado com {suppliers.length} fornecedores.</span><button onClick={() => onNavigate("Compras")}>{pendingOrders} pedidos pendentes <ArrowRight size={13} /></button></div>
  </>;
}

function ProductsPage({ products, allCount, lowStockCount, search, setSearch, category, setCategory, pageIndex, pages, setPageIndex, sortByName, setSortByName, onCreate, onMovement, onEdit }: { products: Product[]; allCount: number; lowStockCount: number; search: string; setSearch: (value: string) => void; category: string; setCategory: (value: string) => void; pageIndex: number; pages: number; setPageIndex: (value: number) => void; sortByName: boolean; setSortByName: (value: boolean) => void; onCreate: () => void; onMovement: () => void; onEdit: (product: Product) => void }) {
  return <section className="panel data-panel"><div className="data-panel-top"><div><div className="table-title"><h2>Catálogo de produtos</h2><span className="small-count">{allCount}</span></div><p>Estoque valorizado, níveis mínimos e fornecedores.</p></div><div className="data-actions"><label className="table-search"><Search size={14} /><input value={search} onChange={(event) => { setSearch(event.target.value); setPageIndex(1); }} placeholder="Buscar produto ou SKU" /></label><select className="table-select" value={category} onChange={(event) => { setCategory(event.target.value); setPageIndex(1); }} aria-label="Categoria"><option>Todas as categorias</option>{["Eletrônicos", "Mobiliário", "Embalagens", "Acessórios", "Outros"].map((item) => <option key={item}>{item}</option>)}</select><button className="icon-filter" onClick={() => { setSearch(""); setCategory("Todas as categorias"); setPageIndex(1); }} aria-label="Limpar filtros"><Settings2 size={15} /></button><button className="button button-primary button-compact" onClick={onCreate}><Plus size={15} /> Adicionar</button></div></div>
    <div className="summary-strip"><span><i className="summary-dot green" /> {allCount} produtos no catálogo</span><span><i className="summary-dot orange" /> {lowStockCount} abaixo do estoque mínimo</span><button onClick={onMovement}><ArrowLeftRight size={13} /> Nova movimentação</button></div>
    <div className="table-scroll"><table className="data-table"><thead><tr><th><button onClick={() => setSortByName(!sortByName)}>PRODUTO <ChevronDown size={11} /></button></th><th>CATEGORIA</th><th>FORNECEDOR</th><th>CUSTO / PREÇO</th><th>DISPONÍVEL</th><th>STATUS</th><th /></tr></thead><tbody>{products.map((product, index) => { const state = stockState(product); return <tr key={product.id}><td><div className="product-cell"><div className={`product-glyph glyph-${index % 4}`}><Package size={16} /></div><div><strong>{product.name}</strong><span>{product.sku}</span></div></div></td><td><span className="table-category">{product.category}</span></td><td className="table-muted">{product.supplier}</td><td><div className="dual-price"><strong>{currency(product.price)}</strong><span>Custo {currency(product.cost)}</span></div></td><td><div className="stock-cell"><strong className={state.tone === "low" ? "stock-red" : ""}>{product.stock} <small>{product.unit}</small></strong><span>Mín. {product.minimum}</span></div></td><td><span className={`stock-tag ${state.tone}`}><i />{state.text}</span></td><td><button className="row-more" aria-label={`Editar ${product.name}`} onClick={() => onEdit(product)}><MoreHorizontal size={17} /></button></td></tr>; })}</tbody></table>
      {!products.length && <div className="empty-state"><div><Search size={19} /></div><strong>Nenhum produto encontrado</strong><span>Altere os filtros ou cadastre um novo produto.</span></div>}</div>
    <div className="table-footer"><span>Mostrando <strong>{allCount ? (pageIndex - 1) * 6 + 1 : 0}–{Math.min(pageIndex * 6, allCount)}</strong> de <strong>{allCount}</strong> produtos</span><div className="pagination"><button disabled={pageIndex <= 1} onClick={() => setPageIndex(pageIndex - 1)} aria-label="Página anterior"><ChevronLeft size={14} /></button>{Array.from({ length: pages }, (_, index) => <button className={pageIndex === index + 1 ? "page-active" : ""} key={index} onClick={() => setPageIndex(index + 1)}>{index + 1}</button>)}<button disabled={pageIndex >= pages} onClick={() => setPageIndex(pageIndex + 1)} aria-label="Próxima página"><ChevronRight size={14} /></button></div></div>
  </section>;
}

function MovementsPage({ movements, onCreate }: { movements: Movement[]; onCreate: () => void }) {
  return <section className="panel data-panel"><div className="data-panel-top"><div><div className="table-title"><h2>Histórico de movimentações</h2><span className="small-count">{movements.length}</span></div><p>Registro auditável de cada alteração no inventário.</p></div><button className="button button-primary" onClick={onCreate}><Plus size={15} /> Registrar movimentação</button></div><div className="summary-strip"><span><i className="summary-dot green" /> Entradas e saídas</span><span><i className="summary-dot blue" /> Atualizado em tempo real</span><span className="strip-spacer" /><button><ClipboardList size={13} /> Trilha de auditoria ativa</button></div><div className="table-scroll"><table className="data-table"><thead><tr><th>REFERÊNCIA</th><th>PRODUTO</th><th>TIPO</th><th>QUANTIDADE</th><th>MOTIVO</th><th>RESPONSÁVEL</th><th>DATA</th></tr></thead><tbody>{movements.map((item, index) => <tr key={item.id}><td><span className="movement-id">{item.id}</span></td><td><div className="product-cell"><div className={`product-glyph glyph-${index % 4}`}><Package size={15} /></div><div><strong>{item.product}</strong><span>{item.sku}</span></div></div></td><td><span className={`movement-type ${item.type === "Entrada" ? "type-in" : item.type === "Saída" ? "type-out" : "type-adjust"}`}>{item.type === "Entrada" ? <ArrowDownLeft size={13} /> : item.type === "Saída" ? <ArrowUpRight size={13} /> : <ArrowLeftRight size={13} />}{item.type}</span></td><td className="quantity-cell">{item.type === "Entrada" ? "+" : "−"}{item.quantity} un</td><td className="table-muted">{item.reason}</td><td className="table-muted">{item.user}</td><td className="table-muted">{item.date}</td></tr>)}</tbody></table></div><div className="audit-note"><span><Check size={14} /></span> Todas as movimentações ficam registradas no histórico para auditoria.</div></section>;
}

function PurchasesPage({ orders, onCreate, onReceive, onShip }: { orders: Order[]; onCreate: () => void; onReceive: (order: Order) => void; onShip: (order: Order) => void }) {
  const open = orders.filter((order) => order.status !== "Recebido").length;
  const spend = orders.reduce((sum, order) => sum + order.total, 0);
  return <><div className="mini-metrics"><Metric title="Ordens em aberto" value={String(open).padStart(2, "0")} note="aguardando recebimento" change="Acompanhar" icon={ShoppingCart} tone="blue" /><Metric title="Investimento em compras" value={currency(spend)} note="total das ordens listadas" change="neste mês" icon={Wallet} tone="green" /><Metric title="Fornecedores ativos" value="03" note="parceiros cadastrados" change="Todos ativos" icon={Truck} tone="violet" /></div><section className="panel data-panel"><div className="data-panel-top"><div><div className="table-title"><h2>Ordens de compra</h2><span className="small-count">{orders.length}</span></div><p>Controle de reposição desde o pedido até a chegada.</p></div><button className="button button-primary" onClick={onCreate}><Plus size={15} /> Nova ordem</button></div><div className="table-scroll"><table className="data-table"><thead><tr><th>PEDIDO</th><th>FORNECEDOR</th><th>PRODUTO</th><th>QUANTIDADE</th><th>VALOR TOTAL</th><th>DATA</th><th>STATUS</th><th /></tr></thead><tbody>{orders.map((order) => <tr key={order.id}><td><span className="movement-id">{order.id}</span></td><td><strong className="cell-strong">{order.supplier}</strong></td><td className="table-muted">{order.product}</td><td className="quantity-cell">{order.quantity} un</td><td className="cell-strong">{currency(order.total)}</td><td className="table-muted">{order.date}</td><td><span className={`order-status ${order.status === "Recebido" ? "order-done" : order.status === "Em trânsito" ? "order-transit" : "order-wait"}`}><i />{order.status}</span></td><td>{order.status === "Aguardando" && <button className="receive-button" onClick={() => onShip(order)}><Truck size={13} /> Despachar</button>}{order.status === "Em trânsito" && <button className="receive-button" onClick={() => onReceive(order)}><Check size={13} /> Receber</button>}</td></tr>)}</tbody></table></div><div className="purchase-tip"><div><Truck size={15} /></div><span><strong>Dica:</strong> ao receber um pedido, o estoque é atualizado automaticamente e uma entrada é registrada no histórico.</span></div></section></>;
}

function SuppliersPage({ suppliers, onCreate, onEdit, onContact }: { suppliers: Supplier[]; onCreate: () => void; onEdit: (supplier: Supplier) => void; onContact: (supplier: Supplier) => void }) {
  return <section className="panel data-panel"><div className="data-panel-top"><div><div className="table-title"><h2>Parceiros comerciais</h2><span className="small-count">{suppliers.length}</span></div><p>Seus fornecedores e as categorias atendidas.</p></div><button className="button button-primary" onClick={onCreate}><Plus size={15} /> Novo fornecedor</button></div><div className="supplier-grid">{suppliers.map((supplier, index) => <article className="supplier-card" key={supplier.id}><div className={`supplier-logo supplier-${index % 4}`}>{supplier.initials}</div><div className="supplier-card-top"><div><h3>{supplier.name}</h3><span>{supplier.category}</span></div><button className="row-more" aria-label={`Editar ${supplier.name}`} onClick={() => onEdit(supplier)}><MoreHorizontal size={17} /></button></div><div className="supplier-details"><div><Users size={14} /><span>{supplier.contact}</span></div><div><Building2 size={14} /><span>{supplier.email}</span></div></div><div className="supplier-card-footer"><span>{supplier.products} produtos vinculados</span><button onClick={() => onContact(supplier)}>Ver contato <ArrowRight size={13} /></button></div></article>)}</div><button className="add-supplier-card" onClick={onCreate}><span><Plus size={18} /></span><strong>Cadastrar novo fornecedor</strong><small>Adicione um parceiro à sua rede de compras</small></button></section>;
}

function FinancePage({ orders, products }: { orders: Order[]; products: Product[] }) {
  const totalPurchases = orders.reduce((sum, order) => sum + order.total, 0);
  const inventory = products.reduce((sum, product) => sum + product.cost * product.stock, 0);
  const receivedOrders = orders.filter((order) => order.status === "Recebido").length;
  const openOrders = orders.filter((order) => order.status !== "Recebido");
  const openValue = openOrders.reduce((sum, order) => sum + order.total, 0);
  const receivedShare = orders.length ? Math.round((receivedOrders / orders.length) * 100) : 0;
  const currentMonth = new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric" }).format(new Date());
  return <><div className="mini-metrics"><Metric title="Valor do inventário" value={currency(inventory)} note="a custo de aquisição" change="Ativo" icon={Boxes} tone="green" /><Metric title="Compras registradas" value={currency(totalPurchases)} note="ordens cadastradas" change={`${orders.length} pedidos`} icon={ShoppingBag} tone="blue" /><Metric title="Contas a pagar" value={currency(orders.filter((order) => order.status !== "Recebido").reduce((sum, order) => sum + order.total, 0))} note="ordens não recebidas" change="Próximos 30 dias" icon={CreditCard} tone="amber" direction="down" /></div><div className="finance-grid"><section className="panel finance-main"><div className="panel-heading"><div><h2>Resumo financeiro</h2><p>Visão simplificada do ciclo de compras e inventário</p></div><span className="range-button"><CalendarDays size={14} /> {currentMonth}</span></div><div className="finance-summary"><div><span>Inventário atual</span><strong>{currency(inventory)}</strong><small>valor de aquisição dos itens disponíveis</small></div><div><span>Ordens de compra</span><strong>{currency(totalPurchases)}</strong><small>valor total de pedidos cadastrados</small></div></div><div className="finance-bars"><div className="finance-bar-label"><span>Contas em aberto</span><b>{currency(openValue)}</b></div><div><i style={{ width: `${totalPurchases ? Math.round((openValue / totalPurchases) * 100) : 0}%` }} /></div><div className="finance-bar-label"><span>Pedidos recebidos</span><b>{receivedOrders} / {orders.length} · {receivedShare}%</b></div><div><i style={{ width: `${receivedShare}%` }} /></div></div></section><section className="panel finance-note"><div className="finance-note-icon"><Wallet size={18} /></div><h3>Controle financeiro essencial</h3><p>Veja o valor do seu estoque, acompanhe compromissos com fornecedores e tenha uma base confiável para planejar o fluxo de caixa.</p><div className="finance-note-foot"><Check size={14} /> Sincronizado com compras e inventário</div></section></div><div className="dashboard-footer-note"><div><CircleAlert size={15} /></div><span><strong>Visão gerencial.</strong> Conciliação bancária e emissão fiscal podem ser integradas em uma próxima etapa.</span><button>Saiba mais <ArrowRight size={13} /></button></div></>;
}

function ReportsPage({ products, lowStock, movements, stockValue, onExport }: { products: Product[]; lowStock: Product[]; movements: Movement[]; stockValue: number; onExport: () => void }) {
  const categoryTotals = products.reduce<Record<string, number>>((acc, product) => { acc[product.category] = (acc[product.category] || 0) + product.cost * product.stock; return acc; }, {});
  const categories = Object.entries(categoryTotals).sort((a, b) => b[1] - a[1]);
  const maxValue = categories[0]?.[1] || 1;
  return <><div className="mini-metrics"><Metric title="Valor do inventário" value={currency(stockValue)} note="preço de aquisição" change="Atualizado agora" icon={Wallet} tone="green" /><Metric title="Produtos em alerta" value={String(lowStock.length).padStart(2, "0")} note="abaixo do estoque mínimo" change="Priorizar reposição" icon={CircleAlert} tone="amber" direction="down" /><Metric title="Movimentações" value={String(movements.length).padStart(2, "0")} note="eventos registrados" change="Este mês" icon={ArrowLeftRight} tone="blue" /></div><div className="reports-grid"><section className="panel report-panel"><div className="panel-heading"><div><h2>Valor por categoria</h2><p>Distribuição do custo do inventário</p></div><button className="icon-btn" onClick={onExport} aria-label="Exportar"><Download size={16} /></button></div><div className="category-bars">{categories.map(([name, value], index) => <div className="category-bar-item" key={name}><div><span><i className={`cat-${String.fromCharCode(97 + index)}`} />{name}</span><strong>{currency(value)}</strong></div><div className="category-bar-track"><i className={`cat-fill-${index}`} style={{ width: `${(value / maxValue) * 100}%` }} /></div></div>)}</div></section><section className="panel report-panel"><div className="panel-heading"><div><h2>Saúde do estoque</h2><p>Produtos conforme nível mínimo configurado</p></div></div><div className="stock-health"><div className="health-ring"><div><strong>{products.length ? Math.round(((products.length - lowStock.length) / products.length) * 100) : 0}%</strong><span>saudável</span></div></div><div className="health-legend"><div><i className="health-ok" /><span>Estoque adequado</span><strong>{products.length - lowStock.length}</strong></div><div><i className="health-low" /><span>Abaixo do mínimo</span><strong>{lowStock.length}</strong></div></div></div><button className="report-action" onClick={onExport}><Download size={14} /> Baixar relatório de estoque</button></section></div><div className="report-footnote"><Check size={14} /> Relatórios calculados a partir dos dados de produtos e movimentações cadastrados.</div></>;
}

function EntityModal({ type, products, suppliers, productToEdit, supplierToEdit, initialProductId, onClose, onProduct, onSupplier, onMovement, onOrder }: { type: Exclude<ModalType, null>; products: Product[]; suppliers: Supplier[]; productToEdit: Product | null; supplierToEdit: Supplier | null; initialProductId: string; onClose: () => void; onProduct: (data: { name: string; sku: string; category: string; supplier: string; cost: number; price: number; stock: number; minimum: number }) => void; onSupplier: (data: { name: string; contact: string; email: string; category: string }) => void; onMovement: (data: { productId: string; type: "Entrada" | "Saída"; quantity: number; reason: string }) => void; onOrder: (data: { productId: string; supplier: string; quantity: number }) => void }) {
  const [name, setName] = useState(productToEdit?.name || supplierToEdit?.name || "");
  const [sku, setSku] = useState(productToEdit?.sku || "");
  const [category, setCategory] = useState(productToEdit?.category || supplierToEdit?.category || "Eletrônicos");
  const [supplier, setSupplier] = useState(productToEdit?.supplier || suppliers[0]?.name || "");
  const [cost, setCost] = useState(productToEdit ? String(productToEdit.cost) : "");
  const [price, setPrice] = useState(productToEdit ? String(productToEdit.price) : "");
  const [stock, setStock] = useState("");
  const [minimum, setMinimum] = useState(productToEdit ? String(productToEdit.minimum) : "");
  const [contact, setContact] = useState(supplierToEdit?.contact || "");
  const [email, setEmail] = useState(supplierToEdit?.email || "");
  const [productId, setProductId] = useState(initialProductId || products[0]?.id || "");
  const [movementType, setMovementType] = useState<"Entrada" | "Saída">("Entrada");
  const [quantity, setQuantity] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const titles: Record<Exclude<ModalType, null>, { title: string; description: string }> = {
    product: { title: productToEdit ? "Editar produto" : "Novo produto", description: productToEdit ? "Atualize os dados comerciais; alterações no saldo devem ser registradas como movimentações." : "Cadastre um item para acompanhar custo, preço e estoque." },
    supplier: { title: supplierToEdit ? "Editar fornecedor" : "Novo fornecedor", description: supplierToEdit ? "Atualize os dados comerciais do parceiro." : "Adicione os dados comerciais do seu parceiro." },
    movement: { title: "Registrar movimentação", description: "Registre uma entrada ou saída e atualize o saldo em estoque." },
    order: { title: "Nova ordem de compra", description: "Registre um pedido de reposição para um fornecedor." },
  };
  const selectedProduct = products.find((item) => item.id === productId);
  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (type === "product") {
      if (!name.trim() || !sku.trim() || !cost || !price || (!productToEdit && stock === "") || minimum === "") { setError("Preencha todos os campos obrigatórios."); return; }
      if (Number(cost) < 0 || Number(price) < 0 || (!productToEdit && Number(stock) < 0) || Number(minimum) < 0) { setError("Os valores não podem ser negativos."); return; }
      onProduct({ name: name.trim(), sku: sku.trim().toUpperCase(), category, supplier, cost: Number(cost), price: Number(price), stock: productToEdit?.stock ?? Number(stock), minimum: Number(minimum) });
      return;
    }
    if (type === "supplier") {
      if (!name.trim() || !contact.trim() || !email.trim()) { setError("Preencha nome, contato e e-mail."); return; }
      onSupplier({ name: name.trim(), contact: contact.trim(), email: email.trim(), category });
      return;
    }
    if (!productId || !quantity || Number(quantity) <= 0) { setError("Selecione um produto e informe uma quantidade válida."); return; }
    if (type === "movement") {
      if (!reason.trim()) { setError("Informe o motivo da movimentação."); return; }
      onMovement({ productId, type: movementType, quantity: Number(quantity), reason: reason.trim() });
      return;
    }
    onOrder({ productId, supplier, quantity: Number(quantity) });
  }
  return <div className="overlay" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}><form className="modal-card" onSubmit={submit}><div className="modal-head"><div><span className="modal-eyebrow">AURENZA ERP</span><h2>{titles[type].title}</h2><p>{titles[type].description}</p></div><button type="button" className="icon-btn" onClick={onClose} aria-label="Fechar formulário"><X size={18} /></button></div>
    {type === "product" && <><Field label="Nome do produto" required><input autoFocus value={name} onChange={(event) => setName(event.target.value)} placeholder="Ex.: Fone bluetooth profissional" maxLength={90} /></Field><div className="form-grid"><Field label="SKU" required><input value={sku} onChange={(event) => setSku(event.target.value)} placeholder="Ex.: TEC-024" maxLength={20} /></Field><Field label="Categoria"><select value={category} onChange={(event) => setCategory(event.target.value)}>{["Eletrônicos", "Mobiliário", "Embalagens", "Acessórios", "Outros"].map((item) => <option key={item}>{item}</option>)}</select></Field></div><Field label="Fornecedor"><select value={supplier} onChange={(event) => setSupplier(event.target.value)}>{suppliers.map((item) => <option key={item.id}>{item.name}</option>)}{!suppliers.length && <option>Sem fornecedor</option>}</select></Field><div className="form-grid form-grid-four"><Field label="Custo (R$)" required><input type="number" min="0" step="0.01" value={cost} onChange={(event) => setCost(event.target.value)} placeholder="0,00" /></Field><Field label="Preço (R$)" required><input type="number" min="0" step="0.01" value={price} onChange={(event) => setPrice(event.target.value)} placeholder="0,00" /></Field>{!productToEdit && <Field label="Estoque inicial" required><input type="number" min="0" step="1" value={stock} onChange={(event) => setStock(event.target.value)} placeholder="0" /></Field>}{productToEdit && <div className="balance-hint"><Boxes size={14} /> Saldo atual: <strong>{productToEdit.stock} {productToEdit.unit}</strong> · registre entradas/saídas pela movimentação.</div>}<Field label="Estoque mínimo" required><input type="number" min="0" step="1" value={minimum} onChange={(event) => setMinimum(event.target.value)} placeholder="0" /></Field></div></>}
    {type === "supplier" && <><Field label="Nome da empresa" required><input autoFocus value={name} onChange={(event) => setName(event.target.value)} placeholder="Razão social ou nome fantasia" /></Field><Field label="Categoria atendida"><select value={category} onChange={(event) => setCategory(event.target.value)}>{["Eletrônicos", "Mobiliário", "Embalagens", "Acessórios", "Outros"].map((item) => <option key={item}>{item}</option>)}</select></Field><div className="form-grid"><Field label="Pessoa de contato" required><input value={contact} onChange={(event) => setContact(event.target.value)} placeholder="Nome do contato" /></Field><Field label="E-mail comercial" required><input type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="contato@empresa.com.br" /></Field></div></>}
    {(type === "movement" || type === "order") && <><Field label="Produto" required><select value={productId} onChange={(event) => setProductId(event.target.value)}>{products.map((item) => <option key={item.id} value={item.id}>{item.name} · saldo {item.stock} un</option>)}</select></Field>{type === "movement" && <div className="type-toggle"><button type="button" className={movementType === "Entrada" ? "selected" : ""} onClick={() => setMovementType("Entrada")}><ArrowDownLeft size={15} /> Entrada</button><button type="button" className={movementType === "Saída" ? "selected" : ""} onClick={() => setMovementType("Saída")}><ArrowUpRight size={15} /> Saída</button></div>}{type === "order" && <Field label="Fornecedor" required><select value={supplier} onChange={(event) => setSupplier(event.target.value)}>{suppliers.map((item) => <option key={item.id}>{item.name}</option>)}</select></Field>}<div className="form-grid"><Field label="Quantidade" required><input autoFocus type="number" min="1" step="1" value={quantity} onChange={(event) => setQuantity(event.target.value)} placeholder="Informe a quantidade" /></Field>{type === "order" ? <div className="order-value-preview"><span>Valor estimado</span><strong>{currency((selectedProduct?.cost || 0) * Number(quantity || 0))}</strong></div> : <Field label="Motivo" required><input value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Ex.: Venda ou reposição" /></Field>}</div>{type === "movement" && movementType === "Saída" && selectedProduct && <div className="balance-hint"><Boxes size={14} /> Saldo atual: <strong>{selectedProduct.stock} un</strong>{selectedProduct.stock <= selectedProduct.minimum && <span> · abaixo do mínimo</span>}</div>}{type === "order" && <div className="balance-hint"><Truck size={14} /> O estoque será atualizado no recebimento do pedido.</div>}</>}
    {error && <div className="form-error"><CircleAlert size={14} />{error}</div>}<div className="modal-footer"><span>Campos com <i>*</i> são obrigatórios</span><div><button type="button" className="button button-quiet" onClick={onClose}>Cancelar</button><button className="button button-primary" type="submit"><Check size={15} />{type === "product" ? productToEdit ? "Salvar alterações" : "Cadastrar produto" : type === "supplier" ? supplierToEdit ? "Salvar alterações" : "Salvar fornecedor" : type === "order" ? "Criar ordem" : "Confirmar movimentação"}</button></div></div></form></div>;
}

function Field({ label, required, children }: { label: string; required?: boolean; children: React.ReactNode }) {
  return <label className="field"><span>{label}{required && <i> *</i>}</span>{children}</label>;
}

export default App;
