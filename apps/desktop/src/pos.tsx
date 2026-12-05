import {
  AlertCircle,
  Banknote,
  CheckCircle2,
  CreditCard,
  History,
  Minus,
  Package,
  Plus,
  Printer,
  RefreshCw,
  RotateCcw,
  Search,
  ShoppingBag,
  Sparkles,
  Trash2,
  User,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  Category,
  Customer,
  getCategories,
  getCustomers,
  getOrders,
  getProductUnits,
  getProducts,
  getUnits,
  Order,
  posCheckout,
  Product,
  ProductUnit,
  Unit,
} from "./api";
import { ReceiptModal } from "./components/pos/receipt-modal";
import { SalesReturnModal } from "./components/pos/sales-return-modal";
import { SmartCaptureModal } from "./components/pos/smart-capture-modal";
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Input, SearchInput } from "./components/ui";
import { useAppStore } from "./store";
import { EmptyState, ErrorState, LoadingState } from "./ui";
import {
  allowsFractionalUnit,
  convertLineQuantity,
  getActiveSalesUnits,
  getDefaultSaleUnitId,
  getUnitLabel,
  getUnitSellingPrice,
} from "./utils/uom";

type CartEntry = {
  product: Product;
  quantity: number;
  productUnitId?: number;
};

export function PosPage() {
  const { currentUser } = useAppStore();
  const [tab, setTab] = useState<"register" | "history">("register");
  const [products, setProducts] = useState<Product[] | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [units, setUnits] = useState<Unit[]>([]);
  const [productUnits, setProductUnits] = useState<Record<number, ProductUnit[]>>({});
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [selectedCategoryId, setSelectedCategoryId] = useState<number | "all">("all");
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [search, setSearch] = useState("");
  const [cart, setCart] = useState<CartEntry[]>([]);
  const [unitPickerProductId, setUnitPickerProductId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Checkout form state
  const [paymentMethod, setPaymentMethod] = useState<"CASH" | "CARD" | "TRANSFER" | "CREDIT">("CASH");
  const [priceTier, setPriceTier] = useState<"RETAIL" | "WHOLESALE">("RETAIL");
  const [amountPaid, setAmountPaid] = useState<string>("");
  const [selectedCustomerId, setSelectedCustomerId] = useState<number | null>(null);
  const [customerName, setCustomerName] = useState("");
  const [discount, setDiscount] = useState<number>(0);
  const [additionalCharges, setAdditionalCharges] = useState<{ label: string; amount: number }[]>([]);
  const [notes, setNotes] = useState("");
  const [completedOrder, setCompletedOrder] = useState<Order | null>(null);
  const [returningOrder, setReturningOrder] = useState<Order | null>(null);
  const [receiptCustomer, setReceiptCustomer] = useState<Customer | null>(null);
  const [checkoutRequestId, setCheckoutRequestId] = useState<string>(() =>
    typeof crypto !== "undefined" && crypto.randomUUID
      ? crypto.randomUUID()
      : `pos-${Date.now()}-${Math.random().toString(36).slice(2)}`,
  );
  const [processing, setProcessing] = useState(false);
  const [capturing, setCapturing] = useState(false);

  // Search input ref for barcode scanner / shortcut focus
  const searchInputRef = useRef<HTMLInputElement>(null);

  const loadData = () => {
    setLoading(true);
    Promise.all([getProducts(search), getCategories(), getOrders(), getCustomers(), getUnits()])
      .then(([prods, cats, ords, custs, availableUnits]) => {
        setProducts(prods.filter((p) => p.is_active));
        setCategories(cats);
        setOrders(ords);
        setCustomers(custs.filter((c) => c.status === "ACTIVE"));
        setUnits(availableUnits);
        setError(null);
      })
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    const timer = setTimeout(loadData, 200);
    return () => clearTimeout(timer);
  }, [search]);

  // Global POS keyboard shortcuts (F2 focus search, F9 smart capture)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F2") {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === "F9") {
        e.preventDefault();
        setCapturing(true);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const addToCart = (product: Product, addQty = 1, productUnitId?: number) => {
    if (product.total_quantity_on_hand <= 0) return;
    setCart((prev) => {
      const existing = prev.find((item) => item.product.id === product.id);
      if (existing) {
        const nextQty = Math.min(
          existing.quantity + addQty,
          product.total_quantity_on_hand,
        );
        return prev.map((item) =>
          item.product.id === product.id ? { ...item, quantity: nextQty } : item,
        );
      }
      return [...prev, { product, quantity: Math.min(addQty, product.total_quantity_on_hand), productUnitId }];
    });
  };

  const availableSalesUnits = (productId: number) =>
    getActiveSalesUnits(productUnits[productId] ?? []);
  const cartUnit = (item: CartEntry) =>
    availableSalesUnits(item.product.id).find((unit) => unit.id === item.productUnitId);
  const cartUnitPrice = (item: CartEntry) =>
    getUnitSellingPrice(item.product, cartUnit(item), priceTier);
  const ensureProductUnits = async (productId: number, forceRefresh = false) => {
    if (!forceRefresh && productUnits[productId]) return productUnits[productId];
    const items = await getProductUnits(productId);
    setProductUnits((current) => ({ ...current, [productId]: items }));
    return items;
  };
  const addProductToCart = async (product: Product) => {
    try {
      const configuredUnits = await ensureProductUnits(product.id, true);
      addToCart(product, 1, getDefaultSaleUnitId(product, configuredUnits));
    } catch {
      // Keep legacy products sellable; checkout still resolves the backend default.
      addToCart(product, 1, product.default_sale_unit_id ?? undefined);
    }
  };

  const handleUnitChange = (productId: number, targetUnitId: number | undefined) => {
    const item = cart.find((entry) => entry.product.id === productId);
    if (!item) return;

    const currentUnit = cartUnit(item);
    const newUnit = targetUnitId
      ? availableSalesUnits(productId).find((unit) => unit.id === targetUnitId)
      : undefined;
    const newFactor = Number(newUnit?.base_quantity_per_unit ?? 1);
    const unitLabel = getUnitLabel(newUnit, units, item.product.unit_of_measure);

    const attempt = convertLineQuantity(
      item.quantity,
      Number(currentUnit?.base_quantity_per_unit ?? 1),
      newFactor,
      allowsFractionalUnit(newUnit, units),
      unitLabel,
      item.product.unit_of_measure,
    );

    // If an exact conversion isn't possible (e.g. 1 PCS -> Dozen), switch to 1 of the new unit.
    let nextQuantity = attempt.ok ? attempt.nextQuantity : 1;
    const requiredBaseStock = nextQuantity * newFactor;
    if (requiredBaseStock > item.product.total_quantity_on_hand) {
      if (newFactor <= item.product.total_quantity_on_hand) {
        nextQuantity = 1;
      } else {
        setError(
          `Not enough stock for 1 ${unitLabel} (needs ${newFactor} ${item.product.unit_of_measure}, only ${item.product.total_quantity_on_hand} in stock).`,
        );
        return;
      }
    }

    setError(null);
    setCart((prev) => prev.map((entry) => entry.product.id === productId ? {
      ...entry,
      productUnitId: targetUnitId,
      quantity: nextQuantity,
    } : entry));
  };

  const updateQuantity = (productId: number, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) => {
          if (item.product.id === productId) {
            const factor = Number(cartUnit(item)?.base_quantity_per_unit ?? 1);
            const maxUnits = Math.max(1, Math.floor(item.product.total_quantity_on_hand / factor));
            const nextQty = item.quantity + delta;
            if (nextQty <= 0) return null;
            if (nextQty > maxUnits) return item;
            return { ...item, quantity: nextQty };
          }
          return item;
        })
        .filter(Boolean) as CartEntry[],
    );
  };

  const setExplicitQuantity = (productId: number, qty: number) => {
    if (qty <= 0) {
      removeFromCart(productId);
      return;
    }
    setCart((prev) =>
      prev.map((item) => {
        if (item.product.id === productId) {
          const factor = Number(cartUnit(item)?.base_quantity_per_unit ?? 1);
          const maxUnits = Math.max(1, Math.floor(item.product.total_quantity_on_hand / factor));
          const clamped = Math.min(qty, maxUnits);
          return { ...item, quantity: clamped };
        }
        return item;
      }),
    );
  };

  const removeFromCart = (productId: number) => {
    setCart((prev) => prev.filter((item) => item.product.id !== productId));
  };

  const clearCart = () => {
    if (cart.length === 0) return;
    setCart([]);
    setAdditionalCharges([]);
    setDiscount(0);
    setCheckoutRequestId(
      typeof crypto !== "undefined" && crypto.randomUUID
        ? crypto.randomUUID()
        : `pos-${Date.now()}-${Math.random().toString(36).slice(2)}`,
    );
  };

  const subtotal = cart.reduce((sum, item) => sum + cartUnitPrice(item) * item.quantity, 0);
  const chargesTotal = additionalCharges.reduce((sum, c) => sum + (Number(c.amount) || 0), 0);
  const total = Math.max(0, subtotal - discount + chargesTotal);
  const isManager =
    !currentUser || currentUser.role === "OWNER" || currentUser.role === "MANAGER";
  const discountCapPercent = isManager ? 100 : 5;
  const maxDiscount = Math.floor(subtotal * discountCapPercent) / 100;

  // Quick denomination adders for cash tenders
  const addQuickCash = (amount: number) => {
    const current = Number(amountPaid || 0);
    setAmountPaid(String(current + amount));
  };

  const selectedCustomer = customers.find((c) => c.id === selectedCustomerId) ?? null;

  const openSavedReceipt = (ord: Order) => {
    const cust = ord.customer_id
      ? customers.find((entry) => entry.id === ord.customer_id) ?? null
      : null;
    setReceiptCustomer(cust);
    setCompletedOrder(ord);
  };

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cart.length === 0) return;
    if (paymentMethod === "CREDIT" && !selectedCustomerId) {
      setError("Please select a registered customer for a credit sale.");
      return;
    }
    if (discount > maxDiscount + 0.001) {
      setError(
        `This login can apply up to ₦${maxDiscount.toLocaleString()} discount ` +
          `(${discountCapPercent}% of the subtotal). Ask a manager or owner to approve more.`,
      );
      return;
    }
    setProcessing(true);
    setError(null);

    const numericAmountPaid =
      paymentMethod === "CREDIT"
        ? Number(amountPaid || 0)
        : paymentMethod === "CASH"
        ? Number(amountPaid === "" ? total : amountPaid)
        : total;

    try {
      const order = await posCheckout({
        items: cart.map((item) => ({
          product_id: item.product.id,
          product_unit_id: item.productUnitId,
          quantity: item.quantity,
        })),
        payment_method: paymentMethod,
        amount_paid: numericAmountPaid,
        discount: Number(discount),
        additional_charges: additionalCharges
          .filter((c) => c.label.trim() && Number(c.amount) > 0)
          .map((c) => ({ label: c.label.trim(), amount: Number(c.amount) })),
        price_tier: priceTier,
        customer_id: selectedCustomerId ?? undefined,
        customer_name: selectedCustomer ? selectedCustomer.name : customerName || undefined,
        notes: notes || undefined,
        client_request_id: checkoutRequestId,
      });

      setReceiptCustomer(selectedCustomer);
      setCompletedOrder(order);
      setCart([]);
      setCheckoutRequestId(
        typeof crypto !== "undefined" && crypto.randomUUID
          ? crypto.randomUUID()
          : `pos-${Date.now()}-${Math.random().toString(36).slice(2)}`,
      );
      setAmountPaid("");
      setSelectedCustomerId(null);
      setCustomerName("");
      setDiscount(0);
      setAdditionalCharges([]);
      setNotes("");
      loadData(); // Refresh product quantities & customer balances
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setProcessing(false);
    }
  };

  // Filter catalogue by category
  const filteredProducts = (products ?? []).filter((p) => {
    if (selectedCategoryId === "all") return true;
    return p.category_id === selectedCategoryId;
  });

  return (
    <div className="space-y-4">
      {/* ── Compact POS Toolbar (Reclaims ~100px vertical space) ── */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-900 p-2.5 px-3.5 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs">
        <div className="flex items-center gap-3">
          {/* Tab switcher: Register vs History */}
          <div className="inline-flex items-center gap-1 p-0.5 bg-slate-100 dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700">
            <button
              type="button"
              onClick={() => setTab("register")}
              className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-md transition-all cursor-pointer ${
                tab === "register"
                  ? "bg-white dark:bg-slate-700 text-brand-600 dark:text-brand-300 shadow-xs"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              <ShoppingBag size={14} /> Register
            </button>
            <button
              type="button"
              onClick={() => setTab("history")}
              className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-md transition-all cursor-pointer ${
                tab === "history"
                  ? "bg-white dark:bg-slate-700 text-brand-600 dark:text-brand-300 shadow-xs"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              <History size={14} /> Order Tickets
            </button>
          </div>

          <span className="text-xs text-slate-300 dark:text-slate-700 hidden sm:inline">|</span>
          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 hidden md:inline">
            Catalogue: <strong className="text-slate-800 dark:text-slate-200 font-bold">{filteredProducts.length}</strong> items
          </span>
        </div>

        <div className="flex items-center gap-2">
          {/* Retail / Wholesale Price Tier Toggle */}
          <div
            className="inline-flex items-center gap-0.5 p-0.5 bg-slate-100 dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700"
            title="Switch between Retail and Wholesale unit prices"
          >
            <button
              type="button"
              onClick={() => setPriceTier("RETAIL")}
              className={`px-2.5 py-1 text-[11px] font-bold rounded-md transition-all cursor-pointer ${
                priceTier === "RETAIL"
                  ? "bg-white dark:bg-slate-700 text-brand-600 dark:text-brand-300 shadow-xs"
                  : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white"
              }`}
            >
              Retail
            </button>
            <button
              type="button"
              onClick={() => setPriceTier("WHOLESALE")}
              className={`px-2.5 py-1 text-[11px] font-bold rounded-md transition-all cursor-pointer ${
                priceTier === "WHOLESALE"
                  ? "bg-white dark:bg-slate-700 text-amber-600 dark:text-amber-300 shadow-xs"
                  : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white"
              }`}
            >
              Wholesale
            </button>
          </div>

          <Button
            variant="outline"
            size="sm"
            onClick={loadData}
            leftIcon={<RefreshCw size={13} className={loading ? "animate-spin" : ""} />}
          >
            Sync
          </Button>

          {/* Smart Capture Action Button */}
          <Button
            variant="primary"
            size="sm"
            onClick={() => setCapturing(true)}
            leftIcon={<Sparkles size={14} />}
            className="shadow-xs font-bold"
          >
            Smart Capture (F9)
          </Button>
        </div>
      </div>

      {/* ── REGISTER TAB ── */}
      {tab === "register" ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Product Search, Category Filter, and Catalogue Cards */}
          <div className="lg:col-span-6 xl:col-span-7 space-y-4">
            {/* Search Bar */}
            <div className="flex gap-2">
              <SearchInput
                ref={searchInputRef}
                placeholder="Scan barcode or search catalogue (F2)..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onClear={() => setSearch("")}
                shortcut="F2"
                className="flex-1"
              />
              <Button
                variant="outline"
                size="md"
                onClick={loadData}
                leftIcon={<RefreshCw size={14} className={loading ? "animate-spin" : ""} />}
              >
                Sync
              </Button>
            </div>

            {/* Category Filter Pills */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 select-none">
              <button
                type="button"
                onClick={() => setSelectedCategoryId("all")}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-all shrink-0 ${
                  selectedCategoryId === "all"
                    ? "bg-brand-600 text-white shadow-xs"
                    : "bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:border-brand-400"
                }`}
              >
                All Products ({products?.length ?? 0})
              </button>
              {categories.map((cat) => {
                const count = (products ?? []).filter((p) => p.category_id === cat.id).length;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setSelectedCategoryId(cat.id)}
                    className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-all shrink-0 ${
                      selectedCategoryId === cat.id
                        ? "bg-brand-600 text-white shadow-xs"
                        : "bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:border-brand-400"
                    }`}
                  >
                    {cat.name} ({count})
                  </button>
                );
              })}
            </div>

            {error && products && (
              <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/50 flex items-center gap-2 text-xs text-red-600 dark:text-red-400">
                <AlertCircle size={16} className="shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {/* Product Cards Grid */}
            {loading && !products ? (
              <div className="py-12">
                <LoadingState label="Loading product catalogue…" />
              </div>
            ) : error && !products ? (
              <div className="py-12">
                <ErrorState
                  message={error}
                  retry={loadData}
                />
              </div>
            ) : filteredProducts.length === 0 ? (
              <div className="py-12">
                <EmptyState
                  title="No matching products found"
                  detail={
                    search
                      ? "Try searching with a different term, SKU, or barcode."
                      : "Register products in the Product Management catalogue to begin selling."
                  }
                />
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3">
                {filteredProducts.map((p) => {
                  const outOfStock = p.total_quantity_on_hand <= 0;
                  const inCart = cart.find((item) => item.product.id === p.id);

                  return (
                    <button
                      key={p.id}
                      type="button"
                      disabled={outOfStock}
                      onClick={() => { void addProductToCart(p); }}
                      className={`p-3 rounded-xl border text-left flex flex-col justify-between transition-all relative overflow-hidden group select-none ${
                        outOfStock
                          ? "opacity-45 bg-slate-100 dark:bg-slate-900 border-slate-200 dark:border-slate-800 cursor-not-allowed"
                          : inCart
                          ? "bg-brand-50/40 dark:bg-brand-950/30 border-brand-400 dark:border-brand-600 shadow-sm hover:border-brand-500 cursor-pointer"
                          : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 shadow-panel hover:shadow-card hover:border-brand-300 dark:hover:border-slate-700 cursor-pointer"
                      }`}
                    >
                      {/* Cart count pill if in cart */}
                      {inCart && (
                        <div className="absolute top-2 right-2 bg-brand-600 text-white font-bold text-[10px] w-5 h-5 rounded-full flex items-center justify-center shadow-xs">
                          {inCart.quantity}
                        </div>
                      )}

                      <div className="space-y-1">
                        <span className="text-[10px] font-mono text-slate-400 uppercase font-semibold">
                          {p.sku}
                        </span>
                        <h4 className="text-xs font-bold text-slate-900 dark:text-slate-100 line-clamp-2 leading-snug m-0">
                          {p.name}
                        </h4>
                      </div>

                      <div className="mt-3 pt-2 border-t border-slate-100 dark:border-slate-800/80 flex items-baseline justify-between">
                        <span className="text-sm font-extrabold text-slate-900 dark:text-slate-100 tabular-nums">
                          ₦{Number(priceTier === "WHOLESALE" ? (p.default_wholesale_price ?? p.default_sale_price ?? p.selling_price) : (p.default_sale_price ?? p.selling_price)).toLocaleString()}
                        </span>
                        <span className="ml-1 text-[9px] font-bold uppercase text-slate-400">
                          / {p.default_sale_unit_code ?? p.unit_of_measure}
                        </span>
                        <span
                          className={`text-[10px] font-semibold ${
                            outOfStock
                              ? "text-red-500"
                              : p.total_quantity_on_hand <= p.reorder_level
                              ? "text-amber-500"
                              : "text-emerald-600 dark:text-emerald-400"
                          }`}
                        >
                          {outOfStock ? "Sold out" : `${p.total_quantity_on_hand} left`}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right: Persistent Cart & Checkout Panel — deliberately generous for active selling. */}
          <div className="lg:col-span-6 xl:col-span-5">
            <Card className="sticky top-4 shadow-md border-slate-200 dark:border-slate-800">
              <CardHeader className="flex items-center justify-between gap-3 pb-3">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-lg bg-brand-50 dark:bg-brand-950/60 text-brand-600 dark:text-brand-400 flex items-center justify-center font-bold">
                    <ShoppingBag size={16} />
                  </div>
                  <div>
                    <CardTitle>Order Cart</CardTitle>
                    <span className="text-[10px] text-slate-400 font-semibold">
                      {cart.length} line{cart.length === 1 ? "" : "s"} · {cart.reduce((sum, item) => sum + item.quantity, 0)} item{cart.reduce((sum, item) => sum + item.quantity, 0) === 1 ? "" : "s"}
                    </span>
                  </div>
                </div>
                {cart.length > 0 && (
                  <button
                    type="button"
                    onClick={clearCart}
                    className="text-xs text-rose-500 hover:text-rose-700 dark:hover:text-rose-400 flex items-center gap-1 font-bold cursor-pointer transition-colors"
                  >
                    <Trash2 size={13} /> Clear
                  </button>
                )}
              </CardHeader>

              <CardContent className="space-y-4">
                {cart.length === 0 ? (
                  <div className="py-16 text-center text-slate-400 space-y-2">
                    <Package className="w-12 h-12 mx-auto opacity-25" />
                    <p className="text-sm font-bold text-slate-600 dark:text-slate-300 m-0">Your order cart is empty.</p>
                    <p className="text-xs text-slate-400 m-0">
                      Scan barcodes, click catalogue items, or use Smart Capture (F9).
                    </p>
                  </div>
                ) : (
                  <>
                    {/* A tall, independently scrolling working area keeps the active order visible. */}
                    <div className="h-[clamp(24rem,58vh,40rem)] min-h-[24rem] overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 pr-2 -mr-1 overscroll-contain">
                      {cart.map((item) => {
                        const { product, quantity } = item;
                        const selectedUnit = cartUnit(item);
                        const factor = Number(selectedUnit?.base_quantity_per_unit ?? 1);
                        const allowFrac = allowsFractionalUnit(selectedUnit, units);
                        const maxUnits = allowFrac
                          ? Number((product.total_quantity_on_hand / factor).toFixed(4))
                          : Math.max(1, Math.floor(product.total_quantity_on_hand / factor));
                        const linePrice = cartUnitPrice(item);
                        const lineTotal = linePrice * quantity;
                        const productPackaging = availableSalesUnits(product.id).filter(
                          (u) => u.is_active && u.is_sales_unit
                        );

                        return (
                        <div
                          key={product.id}
                          className="py-3 flex items-start justify-between gap-3 text-xs animate-in fade-in duration-100"
                        >
                          <div className="flex-1 min-w-0">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0 flex flex-wrap items-center gap-1.5">
                                <span className="font-bold text-slate-900 dark:text-slate-100 line-clamp-2 text-[13px] leading-snug">
                                  {product.name}
                                </span>
                                <button
                                  type="button"
                                  disabled={productPackaging.length <= 1}
                                  onClick={() => setUnitPickerProductId((current) => current === product.id ? null : product.id)}
                                  className={`h-6 shrink-0 rounded-md border px-2 text-[10px] font-bold ${
                                    productPackaging.length > 1
                                      ? "border-brand-200 bg-brand-50 text-brand-700 hover:bg-brand-100 dark:border-brand-900 dark:bg-brand-950/40 dark:text-brand-300"
                                      : "border-slate-200 bg-slate-50 text-slate-400 cursor-default dark:border-slate-700 dark:bg-slate-800"
                                  }`}
                                  aria-expanded={unitPickerProductId === product.id}
                                  aria-label={productPackaging.length > 1 ? `Change unit for ${product.name}` : `${product.name} unit`}
                                  title={productPackaging.length > 1 ? "Change unit" : "No alternative unit configured"}
                                >
                                  {getUnitLabel(selectedUnit, units, product.unit_of_measure)}{productPackaging.length > 1 ? " ▾" : ""}
                                </button>
                              </div>
                              <span className="shrink-0 rounded bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-slate-500 dark:text-slate-400">
                                {product.sku}
                              </span>
                            </div>
                            <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                              {unitPickerProductId === product.id ? (
                                <select
                                  aria-label={`Change unit for ${product.name}`}
                                  value={item.productUnitId ?? product.default_sale_unit_id ?? ""}
                                  onChange={(e) => {
                                    handleUnitChange(product.id, Number(e.target.value));
                                    setUnitPickerProductId(null);
                                  }}
                                  className="h-6 max-w-28 rounded-md border border-brand-200 bg-brand-50 px-1.5 text-[10px] font-bold text-brand-700 cursor-pointer focus:ring-1 focus:ring-brand-500 dark:border-brand-900 dark:bg-brand-950/40 dark:text-brand-300"
                                >
                                  {productPackaging.map((unit) => (
                                    <option key={unit.id} value={unit.id}>
                                      {getUnitLabel(unit, units, product.unit_of_measure)}
                                    </option>
                                  ))}
                                </select>
                              ) : null}
                              <span>₦{linePrice.toLocaleString()} each</span>
                              {factor !== 1 && (
                                <span className="text-[10px] font-mono text-brand-600 dark:text-brand-400 font-semibold">
                                  ({Number((quantity * factor).toFixed(4))} {product.unit_of_measure})
                                </span>
                              )}
                              <strong className="ml-auto text-slate-900 dark:text-slate-100 font-extrabold">
                                ₦{lineTotal.toLocaleString()}
                              </strong>
                            </div>
                          </div>

                          {/* Tactile Stepper Quantity Controls */}
                          <div className="flex items-center gap-1 shrink-0 pt-0.5">
                            <button
                              type="button"
                              onClick={() => updateQuantity(product.id, -1)}
                              className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 flex items-center justify-center font-bold transition-colors cursor-pointer"
                              title="Decrease quantity"
                            >
                              <Minus size={13} />
                            </button>
                            <input
                              type="number"
                              min={allowFrac ? "0.01" : "1"}
                              step={allowFrac ? "any" : "1"}
                              max={maxUnits}
                              value={quantity}
                              onChange={(e) => {
                                const parsed = allowFrac
                                  ? parseFloat(e.target.value)
                                  : parseInt(e.target.value, 10);
                                if (!Number.isNaN(parsed) && parsed > 0) {
                                  setExplicitQuantity(product.id, parsed);
                                }
                              }}
                              className="w-12 h-8 text-center text-xs font-black rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-0 tabular-nums focus:ring-1 focus:ring-brand-500"
                            />
                            <button
                              type="button"
                              onClick={() => updateQuantity(product.id, 1)}
                              className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 flex items-center justify-center font-bold transition-colors cursor-pointer"
                              title="Increase quantity"
                            >
                              <Plus size={13} />
                            </button>
                            <button
                              type="button"
                              onClick={() => removeFromCart(product.id)}
                              className="w-8 h-8 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 flex items-center justify-center transition-colors ml-0.5 cursor-pointer"
                              title="Remove item"
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </div>
                      )})}
                    </div>

                    {/* Order Financial Calculations */}
                    <div className="pt-3 border-t-2 border-dashed border-slate-200 dark:border-slate-800 text-xs space-y-1.5">
                      <div className="flex justify-between text-slate-600 dark:text-slate-400">
                        <span>Cart Subtotal</span>
                        <span className="font-semibold tabular-nums">₦{subtotal.toLocaleString()}</span>
                      </div>
                      <div className="flex justify-between items-center text-slate-600 dark:text-slate-400">
                        <span className="flex items-center gap-1.5">
                          Discount (₦)
                          {!isManager && (
                            <span className="text-[10px] font-semibold text-amber-600 dark:text-amber-400">
                              max {discountCapPercent}%
                            </span>
                          )}
                        </span>
                        <input
                          type="number"
                          min="0"
                          max={maxDiscount}
                          step="0.01"
                          value={discount || ""}
                          placeholder="0"
                          onChange={(e) => setDiscount(Math.max(0, Number(e.target.value)))}
                          title={
                            isManager
                              ? "Manager / owner discount"
                              : `Cashier discount limit: ₦${maxDiscount.toLocaleString()} (${discountCapPercent}%)`
                          }
                          className="w-24 text-right text-xs py-1 px-2 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                        />
                      </div>

                      {/* Additional Charges (Delivery, Loading, Packaging, Custom) */}
                      <div className="pt-1.5 space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <span className="text-slate-600 dark:text-slate-400 font-semibold">
                            Additional Charges {chargesTotal > 0 ? `(₦${chargesTotal.toLocaleString()})` : ""}
                          </span>
                          <div className="flex flex-wrap gap-1">
                            {["Delivery", "Loading", "Packaging"].map((preset) => (
                              <button
                                key={preset}
                                type="button"
                                onClick={() =>
                                  setAdditionalCharges((prev) => [
                                    ...prev,
                                    { label: `${preset} Fee`, amount: 0 },
                                  ])
                                }
                                className="px-2 py-0.5 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:border-brand-500 text-[10px] font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
                              >
                                + {preset}
                              </button>
                            ))}
                            <button
                              type="button"
                              onClick={() =>
                                setAdditionalCharges((prev) => [...prev, { label: "Other Charge", amount: 0 }])
                              }
                              className="px-2 py-0.5 rounded-md border border-dashed border-slate-300 dark:border-slate-700 text-[10px] font-semibold text-brand-600 dark:text-brand-400 hover:border-brand-500 cursor-pointer"
                            >
                              + Custom
                            </button>
                          </div>
                        </div>

                        {additionalCharges.map((charge, idx) => (
                          <div key={idx} className="flex items-center gap-1.5">
                            <input
                              type="text"
                              value={charge.label}
                              placeholder="Charge label (e.g. Delivery Fee)"
                              onChange={(e) =>
                                setAdditionalCharges((prev) =>
                                  prev.map((c, i) => (i === idx ? { ...c, label: e.target.value } : c)),
                                )
                              }
                              className="flex-1 min-w-0 text-xs py-1 px-2 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                            />
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              value={charge.amount || ""}
                              placeholder="0"
                              onChange={(e) =>
                                setAdditionalCharges((prev) =>
                                  prev.map((c, i) =>
                                    i === idx ? { ...c, amount: Math.max(0, Number(e.target.value)) } : c,
                                  ),
                                )
                              }
                              className="w-24 text-right text-xs py-1 px-2 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                setAdditionalCharges((prev) => prev.filter((_, i) => i !== idx))
                              }
                              className="p-1 rounded text-slate-400 hover:text-rose-500 cursor-pointer"
                              title="Remove charge"
                            >
                              <X size={13} />
                            </button>
                          </div>
                        ))}
                      </div>
                      <div className="flex justify-between items-baseline pt-2 border-t border-slate-200 dark:border-slate-800">
                        <span className="text-sm font-extrabold text-slate-900 dark:text-slate-100">
                          Total Due
                        </span>
                        <span className="text-xl font-black text-brand-600 dark:text-brand-400 tabular-nums">
                          ₦{total.toLocaleString()}
                        </span>
                      </div>
                    </div>

                    {/* Checkout Form */}
                    <form onSubmit={handleCheckout} className="space-y-3 pt-2">
                      {/* Customer Account Selector */}
                      <div className="space-y-1">
                        <label className="text-[11px] font-semibold text-slate-500 block uppercase tracking-wider">
                          Customer Account
                        </label>
                        <select
                          aria-label="Select Customer"
                          value={selectedCustomerId ?? ""}
                          onChange={(e) => {
                            const val = e.target.value ? Number(e.target.value) : null;
                            setSelectedCustomerId(val);
                            const customer = customers.find((item) => item.id === val);
                            if (customer?.category === "WHOLESALE") setPriceTier("WHOLESALE");
                            if (!val && paymentMethod === "CREDIT") {
                              setPaymentMethod("CASH");
                            }
                          }}
                          className="w-full bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 text-xs rounded-lg py-2 px-2.5 focus:outline-none focus:border-brand-500"
                        >
                          <option value="">Walk-in Customer (Cash/Instant Sale)</option>
                          {customers.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name} ({c.code}) — Debt: ₦
                              {Number(c.outstanding_balance).toLocaleString()}
                            </option>
                          ))}
                        </select>
                        {!selectedCustomerId && (
                          <Input
                            placeholder="Walk-in name (Optional)"
                            value={customerName}
                            onChange={(e) => setCustomerName(e.target.value)}
                            className="text-xs py-1.5 mt-1.5"
                          />
                        )}
                      </div>

                      <div className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/40 px-2.5 py-2">
                        <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Price</span>
                        <div className="flex rounded-md bg-slate-200/70 dark:bg-slate-700/70 p-0.5">
                          {(["RETAIL", "WHOLESALE"] as const).map((tier) => (
                            <button
                              key={tier}
                              type="button"
                              onClick={() => setPriceTier(tier)}
                              className={`rounded px-2.5 py-1 text-[11px] font-bold transition-colors ${
                                priceTier === tier
                                  ? "bg-white text-brand-700 shadow-xs dark:bg-slate-900 dark:text-brand-300"
                                  : "text-slate-500 dark:text-slate-300"
                              }`}
                            >
                              {tier === "RETAIL" ? "Retail" : "Wholesale"}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Payment Method Selector */}
                      <div className="space-y-1.5">
                        <label className="text-[11px] font-semibold text-slate-500 block uppercase tracking-wider">
                          Payment Method
                        </label>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                          {[
                            { id: "CASH" as const, label: "Cash", icon: Banknote },
                            { id: "CARD" as const, label: "Card", icon: CreditCard },
                            { id: "TRANSFER" as const, label: "Transfer", icon: RefreshCw },
                            { id: "CREDIT" as const, label: "Credit", icon: User },
                          ].map(({ id, label, icon: Icon }) => (
                            <button
                              key={id}
                              type="button"
                              onClick={() => {
                                setPaymentMethod(id);
                                if (id === "CREDIT") setAmountPaid("0");
                              }}
                              className={`flex items-center justify-center gap-1 py-2 px-2 text-xs font-semibold rounded-lg border transition-all cursor-pointer ${
                                paymentMethod === id
                                  ? "bg-brand-600 text-white border-brand-600 shadow-xs"
                                  : "bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-brand-400"
                              }`}
                            >
                              <Icon size={13} />
                              {label}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Cash / Credit / Partial Tender Helper */}
                      {(paymentMethod === "CASH" || paymentMethod === "CREDIT") && (
                        <div className="p-3 bg-slate-50 dark:bg-slate-800/40 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-semibold text-slate-700 dark:text-slate-300">
                              {paymentMethod === "CREDIT"
                                ? "Initial Deposit Paid (₦)"
                                : "Cash Tendered (₦)"}
                            </span>
                            {amountPaid !== "" && Number(amountPaid) >= total && (
                              <span className="font-bold text-emerald-600 text-xs tabular-nums">
                                Change: ₦{(Number(amountPaid) - total).toLocaleString()}
                              </span>
                            )}
                            {selectedCustomerId &&
                              Number(amountPaid || 0) < total && (
                                <span className="font-bold text-rose-600 text-xs tabular-nums">
                                  Balance Due: ₦{(total - Number(amountPaid || 0)).toLocaleString()}
                                </span>
                              )}
                          </div>

                          <Input
                            type="number"
                            min={selectedCustomerId ? 0 : total}
                            placeholder={paymentMethod === "CREDIT" ? "0" : total.toString()}
                            value={amountPaid}
                            onChange={(e) => setAmountPaid(e.target.value)}
                            className="font-mono text-sm py-1.5"
                          />

                          {/* Quick Cash Denomination Buttons */}
                          {paymentMethod === "CASH" && (
                            <div className="flex flex-wrap gap-1 pt-1">
                              <button
                                type="button"
                                onClick={() => setAmountPaid(total.toString())}
                                className="px-2 py-1 text-[11px] font-bold bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded text-slate-700 dark:text-slate-200 hover:border-brand-400 cursor-pointer"
                              >
                                Exact
                              </button>
                              {[500, 1000, 2000, 5000, 10000].map((denom) => (
                                <button
                                  key={denom}
                                  type="button"
                                  onClick={() => addQuickCash(denom)}
                                  className="px-2 py-1 text-[11px] font-medium bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded text-slate-600 dark:text-slate-300 hover:border-brand-400 cursor-pointer"
                                >
                                  +₦{denom.toLocaleString()}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      )}

                      <Button
                        type="submit"
                        variant="primary"
                        size="lg"
                        loading={processing}
                        disabled={processing || cart.length === 0}
                        className="w-full font-bold shadow-md"
                      >
                        {processing ? "Recording Sale…" : `Complete Sale (₦${total.toLocaleString()})`}
                      </Button>
                    </form>
                  </>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      ) : (
        /* ── ORDER HISTORY TAB ── */
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Completed POS Order Tickets</CardTitle>
              <CardDescription>Audited sales receipts generated on this terminal.</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="p-0">
            {!orders || orders.length === 0 ? (
              <div className="p-8">
                <EmptyState
                  title="No completed sales tickets yet"
                  detail="Completed transactions from your POS register will be archived here."
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/30 text-slate-500 font-semibold uppercase tracking-wider">
                      <th className="py-3 px-4">Receipt #</th>
                      <th className="py-3 px-4">Customer</th>
                      <th className="py-3 px-4">Items Count</th>
                      <th className="py-3 px-4">Payment Method</th>
                      <th className="py-3 px-4 text-right">Total Amount</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-slate-700 dark:text-slate-300">
                    {orders.map((ord) => (
                      <tr
                        key={ord.id}
                        className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition-colors"
                      >
                        <td className="py-3 px-4 font-mono font-bold text-brand-600 dark:text-brand-400">
                          <div>{ord.receipt_number}</div>
                          {ord.status === "PARTIALLY_RETURNED" && (
                            <Badge variant="warning" size="sm">
                              Partly returned
                            </Badge>
                          )}
                          {ord.status === "REFUNDED" && (
                            <Badge variant="danger" size="sm">
                              Refunded
                            </Badge>
                          )}
                        </td>
                        <td className="py-3 px-4 font-medium">
                          {ord.customer_name ?? <span className="text-slate-400">Walk-in</span>}
                        </td>
                        <td className="py-3 px-4 font-mono">
                          {ord.items.reduce((sum, it) => sum + it.quantity, 0)} units
                        </td>
                        <td className="py-3 px-4">
                          <Badge
                            variant={
                              ord.payment_method === "CASH"
                                ? "success"
                                : ord.payment_method === "TRANSFER"
                                ? "info"
                                : "neutral"
                            }
                            size="sm"
                          >
                            {ord.payment_method}
                          </Badge>
                        </td>
                        <td className="py-3 px-4 text-right font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                          ₦{Number(ord.total_amount).toLocaleString()}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            {(ord.status === "COMPLETED" ||
                              ord.status === "PARTIALLY_RETURNED") && (
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => setReturningOrder(ord)}
                                leftIcon={<RotateCcw size={13} />}
                              >
                                Return
                              </Button>
                            )}
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => openSavedReceipt(ord)}
                              leftIcon={<Printer size={13} />}
                            >
                              View Receipt
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* ── Receipt Modal Overlay ── */}
      {completedOrder && (
        <ReceiptModal
          order={completedOrder}
          onClose={() => { setCompletedOrder(null); setReceiptCustomer(null); }}
          customerPhone={receiptCustomer?.phone ?? null}
          customerAddress={receiptCustomer?.address ?? null}
          isReprint={tab === "history"}
        />
      )}

      {/* ── Sales Return Modal ── */}
      {returningOrder && (
        <SalesReturnModal
          order={returningOrder}
          onClose={() => setReturningOrder(null)}
          onDone={loadData}
        />
      )}

      {/* ── Guided Smart Capture Modal ── */}
      {capturing && (
        <SmartCaptureModal
          products={products ?? []}
          onClose={() => setCapturing(false)}
          onApplyToCart={(items) => {
            items.forEach(({ product, quantity, productUnitId }) => {
              ensureProductUnits(product.id);
              addToCart(product, quantity, productUnitId);
            });
            setCapturing(false);
          }}
        />
      )}
    </div>
  );
}
