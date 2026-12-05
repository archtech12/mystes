import {
  AlertCircle,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Download,
  Edit3,
  History,
  Layers,
  Package,
  Plus,
  Power,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Tags,
  Upload,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import {
  Category,
  exportCatalogCsv,
  exportCatalogJson,
  getCategories,
  getProducts,
  getStockMovements,
  getUnits,
  importCatalog,
  Product,
  StockMovement,
  Unit,
  updateProductStatus,
} from "./api";
import { CategoryModal } from "./components/products/category-modal";
import { MovementHistoryModal } from "./components/products/movement-history-modal";
import { ProductDrawer } from "./components/products/product-drawer";
import { StockAdjustModal } from "./components/products/stock-adjust-modal";
import { UnitModal } from "./components/products/unit-modal";
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, SearchInput } from "./components/ui";
import { EmptyState, ErrorState, LoadingState, Toast } from "./ui";

type StockFilter = "all" | "in_stock" | "low_stock" | "out_of_stock" | "inactive";
type SortOption = "name_asc" | "stock_asc" | "stock_desc" | "price_desc" | "price_asc";

export function ProductsPage() {
  const [products, setProducts] = useState<Product[] | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [units, setUnits] = useState<Unit[]>([]);
  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [stockFilter, setStockFilter] = useState<StockFilter>("all");
  const [sortBy, setSortBy] = useState<SortOption>("name_asc");
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 15;

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Modals & Drawers state
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [categoryModalOpen, setCategoryModalOpen] = useState(false);
  const [unitModalOpen, setUnitModalOpen] = useState(false);
  const [catalogModalOpen, setCatalogModalOpen] = useState(false);
  const [importDuplicateMode, setImportDuplicateMode] = useState<"skip" | "update_prices">("skip");
  const [importPriceAdj, setImportPriceAdj] = useState<string>("0");
  const [importingCatalog, setImportingCatalog] = useState(false);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [adjustingProduct, setAdjustingProduct] = useState<Product | null>(null);
  const [historyProduct, setHistoryProduct] = useState<Product | null>(null);
  const [movements, setMovements] = useState<StockMovement[] | null>(null);

  const loadData = () => {
    setLoading(true);
    Promise.all([getProducts(search), getCategories(), getUnits()])
      .then(([prods, cats, availableUnits]) => {
        setProducts(prods);
        setCategories(cats);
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

  const viewHistory = (product: Product) => {
    setHistoryProduct(product);
    getStockMovements(product.id)
      .then(setMovements)
      .catch((err: Error) => setError((err as Error).message));
  };

  const handleToggleActive = async (p: Product) => {
    try {
      await updateProductStatus(p.id, !p.is_active);
      setNotice(`${p.name} ${p.is_active ? "deactivated" : "activated"}.`);
      loadData();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  // Filtered & Sorted products computation
  const filteredProducts = useMemo(() => {
    if (!products) return [];

    return products
      .filter((p) => {
        // Category filter
        if (selectedCategory !== "all") {
          if (String(p.category_id) !== selectedCategory) return false;
        }

        // Stock status filter
        if (stockFilter === "in_stock") {
          return p.is_active && p.total_quantity_on_hand > p.reorder_level;
        }
        if (stockFilter === "low_stock") {
          return (
            p.is_active &&
            p.total_quantity_on_hand <= p.reorder_level &&
            p.total_quantity_on_hand > 0
          );
        }
        if (stockFilter === "out_of_stock") {
          return p.is_active && p.total_quantity_on_hand <= 0;
        }
        if (stockFilter === "inactive") {
          return !p.is_active;
        }

        return true;
      })
      .sort((a, b) => {
        if (sortBy === "name_asc") return a.name.localeCompare(b.name);
        if (sortBy === "stock_asc") return a.total_quantity_on_hand - b.total_quantity_on_hand;
        if (sortBy === "stock_desc") return b.total_quantity_on_hand - a.total_quantity_on_hand;
        if (sortBy === "price_desc") return Number(b.selling_price) - Number(a.selling_price);
        if (sortBy === "price_asc") return Number(a.selling_price) - Number(b.selling_price);
        return 0;
      });
  }, [products, selectedCategory, stockFilter, sortBy]);

  // Pagination calculation
  const totalPages = Math.max(1, Math.ceil(filteredProducts.length / pageSize));
  const paginatedProducts = filteredProducts.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize,
  );

  return (
    <div className="space-y-6">
      {/* ── Page Header ── */}
      <header className="page-header flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <p className="eyebrow">INVENTORY & CATALOGUE</p>
          <h1 className="text-2xl font-black text-slate-900 dark:text-slate-50 tracking-tight">
            Product Management
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Maintain SKU definitions, barcode mappings, unit costs, selling prices, and audited stock levels.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            variant="outline"
            size="md"
            onClick={() => setCategoryModalOpen(true)}
            leftIcon={<Tags size={15} />}
          >
            Categories ({categories.length})
          </Button>
          <Button variant="outline" size="md" onClick={() => setUnitModalOpen(true)} leftIcon={<Layers size={15} />}>
            Units ({units.length})
          </Button>
          <Button
            variant="outline"
            size="md"
            onClick={() => {
              setCatalogError(null);
              setCatalogModalOpen(true);
            }}
            leftIcon={<Download size={15} />}
          >
            Export / Import
          </Button>
          <Button
            variant="primary"
            size="md"
            onClick={() => {
              setEditingProduct(null);
              setDrawerOpen(true);
            }}
            leftIcon={<Plus size={16} />}
          >
            Register Product
          </Button>
        </div>
      </header>

      {/* ── Filter & Search Toolbar ── */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row gap-3">
          <SearchInput
            placeholder="Search by product name, SKU, or barcode..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setCurrentPage(1);
            }}
            onClear={() => setSearch("")}
            className="flex-1"
          />

          <div className="flex items-center gap-2">
            {/* Category Dropdown */}
            <select
              value={selectedCategory}
              onChange={(e) => {
                setSelectedCategory(e.target.value);
                setCurrentPage(1);
              }}
              className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 text-xs font-semibold rounded-lg py-2 px-3 focus:outline-none focus:border-brand-500"
            >
              <option value="all">All Categories</option>
              {categories.map((c) => (
                <option key={c.id} value={String(c.id)}>
                  {c.name}
                </option>
              ))}
            </select>

            {/* Sort Dropdown */}
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 text-xs font-semibold rounded-lg py-2 px-3 focus:outline-none focus:border-brand-500"
            >
              <option value="name_asc">Name (A → Z)</option>
              <option value="stock_asc">Stock (Low → High)</option>
              <option value="stock_desc">Stock (High → Low)</option>
              <option value="price_desc">Price (High → Low)</option>
              <option value="price_asc">Price (Low → High)</option>
            </select>
          </div>
        </div>

        {/* Stock Filter Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 select-none text-xs">
          {[
            { id: "all" as const, label: "All Items", count: products?.length ?? 0 },
            {
              id: "in_stock" as const,
              label: "In Stock",
              count: (products ?? []).filter((p) => p.is_active && p.total_quantity_on_hand > p.reorder_level).length,
            },
            {
              id: "low_stock" as const,
              label: "Low Stock Alert",
              count: (products ?? []).filter(
                (p) => p.is_active && p.total_quantity_on_hand <= p.reorder_level && p.total_quantity_on_hand > 0,
              ).length,
            },
            {
              id: "out_of_stock" as const,
              label: "Out of Stock",
              count: (products ?? []).filter((p) => p.is_active && p.total_quantity_on_hand <= 0).length,
            },
            {
              id: "inactive" as const,
              label: "Archived / Inactive",
              count: (products ?? []).filter((p) => !p.is_active).length,
            },
          ].map(({ id, label, count }) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setStockFilter(id);
                setCurrentPage(1);
              }}
              className={`px-3 py-1.5 rounded-full font-semibold transition-all shrink-0 flex items-center gap-1.5 ${
                stockFilter === id
                  ? "bg-brand-600 text-white shadow-xs"
                  : "bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:border-brand-400"
              }`}
            >
              <span>{label}</span>
              <span
                className={`text-[10px] font-mono px-1.5 py-0.2 rounded-full font-bold ${
                  stockFilter === id
                    ? "bg-brand-700 text-white"
                    : "bg-slate-100 dark:bg-slate-700 text-slate-500 dark:text-slate-300"
                }`}
              >
                {count}
              </span>
            </button>
          ))}
        </div>
      </div>

      {error ? (
        <ErrorState message={error} retry={loadData} />
      ) : loading && !products ? (
        <div className="py-12">
          <LoadingState label="Loading product catalogue…" />
        </div>
      ) : filteredProducts.length === 0 ? (
        <div className="py-12">
          <EmptyState
            title="No matching products found"
            detail={
              search || stockFilter !== "all" || selectedCategory !== "all"
                ? "Try clearing filters to display products."
                : "Get started by registering your first catalogue item."
            }
          />
        </div>
      ) : (
        /* ── Product Data Table ── */
        <Card className="shadow-panel">
          <CardHeader className="flex items-center justify-between py-3">
            <div className="flex items-center gap-2">
              <Package size={17} className="text-brand-600" />
              <CardTitle>Catalogue Inventory Ledger</CardTitle>
            </div>
            <span className="text-xs text-slate-500 font-mono">
              Showing {(currentPage - 1) * pageSize + 1}–
              {Math.min(currentPage * pageSize, filteredProducts.length)} of{" "}
              {filteredProducts.length} items
            </span>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-slate-500 font-semibold uppercase tracking-wider">
                    <th className="py-3 px-4">SKU / Code</th>
                    <th className="py-3 px-4">Product Details</th>
                    <th className="py-3 px-4">Category</th>
                    <th className="py-3 px-4 text-right">Cost Price</th>
                    <th className="py-3 px-4 text-right">Selling Price</th>
                    <th className="py-3 px-4 text-right">Gross Margin</th>
                    <th className="py-3 px-4 text-center">Stock Balance</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-slate-700 dark:text-slate-300">
                  {paginatedProducts.map((p) => {
                    const cost = Number(p.cost_price);
                    const selling = Number(p.selling_price);
                    const margin = selling - cost;
                    const marginPct = selling > 0 ? ((margin / selling) * 100).toFixed(0) : "0";
                    const isLowStock =
                      p.total_quantity_on_hand <= p.reorder_level && p.total_quantity_on_hand > 0;
                    const isOutOfStock = p.total_quantity_on_hand <= 0;

                    return (
                      <tr
                        key={p.id}
                        className={`hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors ${
                          !p.is_active ? "opacity-60 bg-slate-50/40 dark:bg-slate-900/40" : ""
                        }`}
                      >
                        {/* SKU */}
                        <td className="py-3 px-4 font-mono font-bold text-slate-800 dark:text-slate-200">
                          {p.sku}
                        </td>

                        {/* Name & Barcode */}
                        <td className="py-3 px-4 max-w-xs">
                          <div className="font-bold text-slate-900 dark:text-slate-100 truncate">
                            {p.name}
                          </div>
                          {p.barcode && (
                            <div className="text-[10px] text-slate-400 font-mono">
                              Barcode: {p.barcode}
                            </div>
                          )}
                        </td>

                        {/* Category */}
                        <td className="py-3 px-4 text-slate-500">
                          {categories.find((c) => c.id === p.category_id)?.name ?? (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>

                        {/* Cost Price */}
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-500">
                          ₦{cost.toLocaleString("en-NG", { minimumFractionDigits: 2 })}
                        </td>

                        {/* Selling Price */}
                        <td className="py-3 px-4 text-right font-mono font-bold tabular-nums text-slate-900 dark:text-slate-100">
                          ₦{selling.toLocaleString("en-NG", { minimumFractionDigits: 2 })}
                        </td>

                        {/* Margin */}
                        <td className="py-3 px-4 text-right font-mono tabular-nums">
                          <span
                            className={
                              margin >= 0
                                ? "text-emerald-600 dark:text-emerald-400 font-semibold"
                                : "text-red-500 font-semibold"
                            }
                          >
                            ₦{margin.toLocaleString()} ({marginPct}%)
                          </span>
                        </td>

                        {/* Stock Balance Pill */}
                        <td className="py-3 px-4 text-center">
                          <Badge
                            variant={
                              !p.is_active
                                ? "neutral"
                                : isOutOfStock
                                ? "danger"
                                : isLowStock
                                ? "warning"
                                : "success"
                            }
                            size="sm"
                          >
                            {!p.is_active
                              ? "Inactive"
                              : isOutOfStock
                              ? "0 Out of stock"
                              : `${p.total_quantity_on_hand} ${p.unit_of_measure}`}
                          </Badge>
                          {p.is_active && !isOutOfStock && p.stock_display && p.stock_display !== `${p.total_quantity_on_hand} ${p.unit_of_measure}` && (
                            <div className="text-[10px] text-slate-400 font-medium mt-0.5">
                              {p.stock_display}
                            </div>
                          )}
                        </td>

                        {/* Action Buttons */}
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingProduct(p);
                                setDrawerOpen(true);
                              }}
                              className="p-1.5 rounded-lg text-slate-500 hover:text-brand-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                              title="Edit product attributes"
                            >
                              <Edit3 size={14} />
                            </button>

                            <button
                              type="button"
                              onClick={() => setAdjustingProduct(p)}
                              className="px-2 py-1 rounded-lg text-[11px] font-semibold border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-brand-500 transition-colors"
                              title="Adjust stock balance"
                            >
                              Adjust
                            </button>

                            <button
                              type="button"
                              onClick={() => viewHistory(p)}
                              className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                              title="View immutable stock movement ledger"
                            >
                              <History size={14} />
                            </button>

                            <button
                              type="button"
                              onClick={() => handleToggleActive(p)}
                              className={`p-1.5 rounded-lg transition-colors ${
                                p.is_active
                                  ? "text-slate-400 hover:text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-950/40"
                                  : "text-emerald-500 hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
                              }`}
                              title={p.is_active ? "Deactivate item" : "Activate item"}
                            >
                              <Power size={14} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Pagination Controls */}
            {totalPages > 1 && (
              <div className="p-3 px-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs bg-slate-50/50 dark:bg-slate-800/30">
                <span className="text-slate-500">
                  Page {currentPage} of {totalPages}
                </span>
                <div className="flex items-center gap-1.5">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={currentPage === 1}
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    leftIcon={<ChevronLeft size={13} />}
                  >
                    Previous
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={currentPage === totalPages}
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    rightIcon={<ChevronRight size={13} />}
                  >
                    Next
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}
      {unitModalOpen && <UnitModal units={units} onClose={() => setUnitModalOpen(false)} onCreated={loadData} />}

      {/* ── Slide-Over Product Creator / Editor Drawer ── */}
      <ProductDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        categories={categories}
        product={editingProduct}
        onSaved={() => {
          setNotice(
            editingProduct ? "Product updated successfully." : "Product registered to inventory.",
          );
          loadData();
        }}
      />

      {/* ── Categories Management Modal ── */}
      {categoryModalOpen && (
        <CategoryModal
          categories={categories}
          onClose={() => setCategoryModalOpen(false)}
          onCreated={() => {
            setNotice("Category created.");
            loadData();
          }}
        />
      )}

      {/* ── Stock Adjustment Auditing Modal ── */}
      {adjustingProduct && (
        <StockAdjustModal
          product={adjustingProduct}
          onClose={() => setAdjustingProduct(null)}
          onDone={() => {
            setNotice(`Stock adjustment recorded for ${adjustingProduct.name}.`);
            loadData();
          }}
        />
      )}

      {/* ── Movement History Ledger Modal ── */}
      {historyProduct && (
        <MovementHistoryModal
          product={historyProduct}
          movements={movements}
          onClose={() => {
            setHistoryProduct(null);
            setMovements(null);
          }}
        />
      )}

      {/* ── Reusable Catalog Export / Import Modal ── */}
      {catalogModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 m-0">
                Product Catalog Export &amp; Import
              </h3>
              <button
                type="button"
                onClick={() => setCatalogModalOpen(false)}
                className="text-xs font-semibold text-slate-400 hover:text-slate-600"
              >
                Close
              </button>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 m-0">
              Export only products, categories, prices, and UOM packaging (no sales, customers, or stock counts) to reuse in another shop. Imported products start with <strong>0 stock</strong>.
            </p>

            {catalogError && (
              <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-600 dark:text-rose-400">
                {catalogError}
              </div>
            )}

            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-2.5">
              <div className="text-xs font-bold text-slate-700 dark:text-slate-200">1. Export Current Catalog</div>
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="primary"
                  leftIcon={<Download size={14} />}
                  onClick={async () => {
                    try {
                      const data = await exportCatalogJson();
                      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement("a");
                      a.href = url;
                      a.download = "stes-catalog.json";
                      a.click();
                      URL.revokeObjectURL(url);
                      setNotice(`Exported ${data.products.length} products (JSON with UOMs).`);
                    } catch (err) {
                      setCatalogError((err as Error).message);
                    }
                  }}
                >
                  Download JSON (Full UOMs)
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  leftIcon={<Download size={14} />}
                  onClick={async () => {
                    try {
                      const csvText = await exportCatalogCsv();
                      const blob = new Blob([csvText], { type: "text/csv;charset=utf-8;" });
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement("a");
                      a.href = url;
                      a.download = "stes-catalog.csv";
                      a.click();
                      URL.revokeObjectURL(url);
                      setNotice("Exported CSV catalog for Excel.");
                    } catch (err) {
                      setCatalogError((err as Error).message);
                    }
                  }}
                >
                  Download CSV (Excel)
                </Button>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-3">
              <div className="text-xs font-bold text-slate-700 dark:text-slate-200">2. Import Into This Shop</div>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">If SKU Exists</label>
                  <select
                    value={importDuplicateMode}
                    onChange={(e) => setImportDuplicateMode(e.target.value as "skip" | "update_prices")}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
                  >
                    <option value="skip">Skip Existing</option>
                    <option value="update_prices">Update Prices</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">Price Adjustment (%)</label>
                  <input
                    type="number"
                    step="0.5"
                    value={importPriceAdj}
                    onChange={(e) => setImportPriceAdj(e.target.value)}
                    onFocus={(e) => e.currentTarget.select()}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
                    placeholder="0 (or e.g. 10)"
                  />
                </div>
              </div>

              <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold cursor-pointer">
                <Upload size={14} />
                <span>{importingCatalog ? "Importing..." : "Select .json or .csv File to Import"}</span>
                <input
                  type="file"
                  accept=".json,.csv"
                  className="hidden"
                  disabled={importingCatalog}
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    setImportingCatalog(true);
                    setCatalogError(null);
                    try {
                      const text = await file.text();
                      const adj = Number(importPriceAdj) || 0;
                      const res = file.name.toLowerCase().endsWith(".csv")
                        ? await importCatalog({
                            csv_text: text,
                            on_duplicate: importDuplicateMode,
                            price_adjustment_percent: adj,
                          })
                        : await importCatalog({
                            products: (JSON.parse(text) as { products: Record<string, unknown>[] }).products,
                            on_duplicate: importDuplicateMode,
                            price_adjustment_percent: adj,
                          });
                      setNotice(
                        `Catalog imported: ${res.created} added, ${res.updated} updated, ${res.skipped} skipped.`,
                      );
                      setCatalogModalOpen(false);
                      loadData();
                    } catch (err) {
                      setCatalogError((err as Error).message);
                    } finally {
                      setImportingCatalog(false);
                      e.target.value = "";
                    }
                  }}
                />
              </label>
            </div>
          </div>
        </div>
      )}

      {notice && <Toast message={notice} dismiss={() => setNotice(null)} />}
    </div>
  );
}
