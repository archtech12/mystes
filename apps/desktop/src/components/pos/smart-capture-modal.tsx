import { useEffect, useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  Bot,
  Check,
  CheckCircle2,
  ChevronDown,
  Edit2,
  FileText,
  Image as ImageIcon,
  Loader2,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import {
  ExtractedLineItem,
  getSmartCaptureStatus,
  parseOrderImage,
  parseOrderText,
  Product,
  SmartCaptureProviderStatus,
  SmartCaptureResult,
} from "../../api";
import { Badge, Button, Input } from "../ui";

export interface SmartCaptureModalProps {
  products: Product[];
  onClose: () => void;
  onApplyToCart: (items: { product: Product; quantity: number; productUnitId?: number }[]) => void;
}

interface EditableReviewItem extends ExtractedLineItem {
  approved: boolean;
  userOverrideProduct?: Product;
}

export function SmartCaptureModal({
  products,
  onClose,
  onApplyToCart,
}: SmartCaptureModalProps) {
  const [stage, setStage] = useState<"capture" | "extracting" | "review">("capture");
  const [captureMode, setCaptureMode] = useState<"image" | "text">("image");
  const [noteText, setNoteText] = useState("");
  const [imagePreviewUrl, setImagePreviewUrl] = useState<string | null>(null);
  const [imageBase64, setImageBase64] = useState<string | null>(null);
  const [imageMime, setImageMime] = useState("image/jpeg");
  const [providerStatus, setProviderStatus] = useState<SmartCaptureProviderStatus | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Review items state
  const [reviewItems, setReviewItems] = useState<EditableReviewItem[]>([]);
  const [swappingIndex, setSwappingIndex] = useState<number | null>(null);
  const [productSearch, setProductSearch] = useState("");

  // Load vision status on mount
  useEffect(() => {
    getSmartCaptureStatus()
      .then((status) => {
        setProviderStatus(status);
        if (!status.configured) {
          setCaptureMode("text"); // default to text mode if no vision provider is configured
        }
      })
      .catch(() => {
        setProviderStatus(null);
        setCaptureMode("text");
      });
  }, []);

  const handleImageFile = (file: File) => {
    setError(null);
    setImageMime(file.type || "image/jpeg");
    const preview = URL.createObjectURL(file);
    setImagePreviewUrl(preview);

    const reader = new FileReader();
    reader.onload = () => {
      const res = String(reader.result ?? "");
      setImageBase64(res.includes(",") ? res.split(",")[1] : res);
    };
    reader.onerror = () => setError("Failed to read image file.");
    reader.readAsDataURL(file);
  };

  const handleRunExtraction = async () => {
    setError(null);
    setStage("extracting");

    try {
      let result: SmartCaptureResult;
      if (captureMode === "image") {
        if (!imageBase64) {
          throw new Error("Please select an image file first.");
        }
        result = await parseOrderImage(imageBase64, imageMime);
      } else {
        if (!noteText.trim()) {
          throw new Error("Please type or paste handwritten order text.");
        }
        result = await parseOrderText(noteText.trim());
      }

      const formatted: EditableReviewItem[] = result.items.map((item) => ({
        ...item,
        approved: item.matched && item.matched_product_id !== null,
      }));
      setReviewItems(formatted);
      setStage("review");
    } catch (err) {
      setError((err as Error).message);
      setStage("capture");
    }
  };

  const handleToggleApprove = (index: number) => {
    setReviewItems((prev) =>
      prev.map((item, idx) => (idx === index ? { ...item, approved: !item.approved } : item)),
    );
  };

  const handleUpdateQty = (index: number, newQty: number) => {
    if (newQty < 1) return;
    setReviewItems((prev) =>
      prev.map((item, idx) => (idx === index ? { ...item, quantity: newQty } : item)),
    );
  };

  const handleSwapProduct = (index: number, product: Product) => {
    setReviewItems((prev) =>
      prev.map((item, idx) => {
        if (idx !== index) return item;
        return {
          ...item,
          matched: true,
          matched_product_id: product.id,
          matched_product_name: product.name,
          matched_sku: product.sku,
          unit_price: Number(product.selling_price),
          confidence: 1.0,
          approved: true,
          userOverrideProduct: product,
        };
      }),
    );
    setSwappingIndex(null);
    setProductSearch("");
  };

  const approvedCount = reviewItems.filter(
    (i) => i.approved && (i.matched_product_id || i.userOverrideProduct),
  ).length;

  const handleFinalApply = () => {
    const toAdd: { product: Product; quantity: number; productUnitId?: number }[] = [];
    reviewItems.forEach((item) => {
      if (!item.approved) return;
      const targetProduct =
        item.userOverrideProduct ??
        products.find((p) => p.id === item.matched_product_id);
      if (targetProduct) {
        toAdd.push({ product: targetProduct, quantity: item.quantity, productUnitId: item.matched_product_unit_id ?? undefined });
      }
    });
    onApplyToCart(toAdd);
  };

  const filteredCatalogue = products.filter(
    (p) =>
      p.name.toLowerCase().includes(productSearch.toLowerCase()) ||
      p.sku.toLowerCase().includes(productSearch.toLowerCase()) ||
      (p.barcode && p.barcode.includes(productSearch)),
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/65 backdrop-blur-sm animate-in fade-in duration-150"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-4xl bg-white dark:bg-slate-900 rounded-2xl shadow-floating border border-slate-200 dark:border-slate-800 flex flex-col max-h-[92vh] overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between p-4 px-6 border-b border-slate-100 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/40">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-brand-50 dark:bg-brand-950/60 text-brand-600 flex items-center justify-center">
              <Sparkles size={18} />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 m-0 flex items-center gap-2">
                Smart Capture Order Reader
                <Badge
                  variant={providerStatus?.configured ? "info" : "neutral"}
                  size="sm"
                  dot
                >
                  {providerStatus?.configured
                    ? `AI Vision: ${providerStatus.model}`
                    : "Manual Text Mode"}
                </Badge>
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 m-0">
                OCR extracts handwritten product lines & quantities; authoritative catalogue determines pricing & stock.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
          >
            <X size={18} />
          </button>
        </div>

        {/* Modal Content */}
        <div className="p-6 overflow-y-auto flex-1">
          {error && (
            <div className="mb-4 p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/50 flex items-center gap-2 text-xs text-red-600 dark:text-red-400">
              <AlertCircle size={16} className="shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* ── STAGE 1: CAPTURE ── */}
          {stage === "capture" && (
            <div className="space-y-5">
              {/* Capture Mode Tabs */}
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setCaptureMode("image")}
                    className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                      captureMode === "image"
                        ? "bg-brand-600 text-white shadow-xs"
                        : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200"
                    }`}
                  >
                    <ImageIcon size={14} /> Upload Order Photo
                  </button>
                  <button
                    type="button"
                    onClick={() => setCaptureMode("text")}
                    className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                      captureMode === "text"
                        ? "bg-brand-600 text-white shadow-xs"
                        : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200"
                    }`}
                  >
                    <FileText size={14} /> Type / Paste Text
                  </button>
                </div>
                {!providerStatus?.configured && (
                  <span className="text-[11px] text-amber-600 dark:text-amber-400 font-medium">
                    Vision API unconfigured · Add key in Settings
                  </span>
                )}
              </div>

              {captureMode === "image" ? (
                <div className="space-y-4">
                  <label
                    className={`border-2 border-dashed rounded-xl p-8 flex flex-col items-center justify-center text-center cursor-pointer transition-all ${
                      imageBase64
                        ? "border-brand-500 bg-brand-50/20 dark:bg-brand-950/20"
                        : "border-slate-300 dark:border-slate-700 hover:border-brand-400 bg-slate-50/50 dark:bg-slate-800/30"
                    }`}
                  >
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) handleImageFile(file);
                      }}
                    />
                    {imagePreviewUrl ? (
                      <div className="flex flex-col items-center gap-2">
                        <img
                          src={imagePreviewUrl}
                          alt="Order note preview"
                          className="max-h-56 rounded-lg object-contain border border-slate-200 dark:border-slate-700 shadow-sm"
                        />
                        <span className="text-xs text-brand-600 dark:text-brand-400 font-semibold mt-2">
                          Click to select a different photo
                        </span>
                      </div>
                    ) : (
                      <>
                        <div className="w-12 h-12 rounded-full bg-brand-50 dark:bg-brand-950/60 text-brand-600 flex items-center justify-center mb-2">
                          <Upload size={22} />
                        </div>
                        <span className="text-sm font-bold text-slate-800 dark:text-slate-200">
                          Click to upload customer note photo
                        </span>
                        <p className="text-xs text-slate-400 max-w-sm mt-1">
                          PNG, JPG, or WEBP. Ensure handwritten lines, quantities, and units are legible.
                        </p>
                      </>
                    )}
                  </label>
                </div>
              ) : (
                <div className="space-y-3">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
                    Type or paste customer order lines (one item per line)
                  </label>
                  <textarea
                    rows={7}
                    value={noteText}
                    onChange={(e) => setNoteText(e.target.value)}
                    placeholder="e.g.&#10;3 pkts peak milk&#10;2 dangote sugar 1kg&#10;Indomie super pack x 5&#10;20 sachets milo"
                    className="w-full bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 text-sm rounded-xl p-3.5 focus:outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 font-mono"
                  />
                  <p className="text-[11px] text-slate-400">
                    Supports natural patterns like <code>"3 peak milk"</code>, <code>"Indomie x 5"</code>, or <code>"Sugar 20 pkts"</code>.
                  </p>
                </div>
              )}
            </div>
          )}

          {/* ── STAGE 2: EXTRACTING SPINNER ── */}
          {stage === "extracting" && (
            <div className="py-16 flex flex-col items-center justify-center text-center space-y-4">
              <Loader2 className="w-10 h-10 text-brand-600 animate-spin" />
              <div>
                <h4 className="text-base font-bold text-slate-800 dark:text-slate-100 m-0">
                  {captureMode === "image"
                    ? "Analyzing handwritten photo with Gemini Vision…"
                    : "Parsing order lines against inventory catalogue…"}
                </h4>
                <p className="text-xs text-slate-400 mt-1">
                  Extracting line items and matching against active product catalogue.
                </p>
              </div>
            </div>
          )}

          {/* ── STAGE 3: REVIEW & CORRECTION ── */}
          {stage === "review" && (
            <div className="space-y-4">
              <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-800">
                <div>
                  <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100 m-0">
                    Review Extracted Items ({reviewItems.length} detected)
                  </h4>
                  <p className="text-xs text-slate-500">
                    Verify matched catalogue products, adjust quantities, or swap unmatched lines.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant="success" size="sm">
                    {approvedCount} Approved for Cart
                  </Badge>
                </div>
              </div>

              {/* Side-by-side or stacked review */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                {/* Image Reference Thumbnail (if uploaded) */}
                {imagePreviewUrl && (
                  <div className="lg:col-span-4 p-3 bg-slate-50 dark:bg-slate-800/40 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
                    <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
                      Original Photo Reference
                    </span>
                    <img
                      src={imagePreviewUrl}
                      alt="Uploaded note"
                      className="w-full max-h-72 object-contain rounded-lg border border-slate-200 dark:border-slate-700 bg-white"
                    />
                  </div>
                )}

                {/* Line Items List */}
                <div className={imagePreviewUrl ? "lg:col-span-8" : "lg:col-span-12"}>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden bg-white dark:bg-slate-900">
                    {reviewItems.map((item, idx) => (
                      <div
                        key={idx}
                        className={`p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs transition-colors ${
                          !item.approved
                            ? "bg-slate-50/60 dark:bg-slate-900/40 opacity-70"
                            : "hover:bg-slate-50/50 dark:hover:bg-slate-800/30"
                        }`}
                      >
                        {/* Checkbox & Original note */}
                        <div className="flex items-start gap-3 flex-1 min-w-0">
                          <input
                            type="checkbox"
                            checked={item.approved}
                            onChange={() => handleToggleApprove(idx)}
                            className="mt-1 rounded text-brand-600 focus:ring-brand-500 w-4 h-4"
                          />
                          <div className="truncate">
                            <div className="font-mono text-slate-500 text-[11px]">
                              Note: "{item.raw_text}"
                            </div>
                            <div className="font-bold text-sm text-slate-900 dark:text-slate-100 mt-0.5 truncate">
                              {item.matched_product_name ?? (
                                <span className="text-red-500 font-normal italic">
                                  No catalogue match found
                                </span>
                              )}
                            </div>
                            {item.matched_sku && (
                              <div className="text-[10px] text-slate-400 font-mono">
                                SKU: {item.matched_sku} · Selling: ₦
                                {Number(item.unit_price ?? 0).toLocaleString()}
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Match Status & Qty Stepper */}
                        <div className="flex items-center gap-3 shrink-0 self-end sm:self-center">
                          <Badge
                            variant={
                              item.confidence >= 0.8
                                ? "success"
                                : item.confidence >= 0.4
                                ? "warning"
                                : "danger"
                            }
                            size="sm"
                          >
                            {Math.round(item.confidence * 100)}% match
                          </Badge>

                          {/* Quantity Controls */}
                          <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-lg border border-slate-200 dark:border-slate-700">
                            <button
                              type="button"
                              onClick={() => handleUpdateQty(idx, item.quantity - 1)}
                              className="w-5 h-5 flex items-center justify-center rounded text-slate-500 hover:bg-white dark:hover:bg-slate-700 font-bold"
                            >
                              -
                            </button>
                            <span className="w-7 text-center font-bold text-xs tabular-nums">
                              {item.quantity}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleUpdateQty(idx, item.quantity + 1)}
                              className="w-5 h-5 flex items-center justify-center rounded text-slate-500 hover:bg-white dark:hover:bg-slate-700 font-bold"
                            >
                              +
                            </button>
                          </div>

                          {/* Swap Product Button */}
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setSwappingIndex(idx);
                              setProductSearch(item.detected_product_name || "");
                            }}
                            className="text-[11px] h-7 px-2"
                          >
                            <Edit2 size={12} className="mr-1" />
                            Swap
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Inline Swap Product Popover Dialog */}
              {swappingIndex !== null && (
                <div className="p-4 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 space-y-3 mt-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-100">
                      Swap with Catalogue Product (Item #{swappingIndex + 1})
                    </span>
                    <button
                      type="button"
                      onClick={() => setSwappingIndex(null)}
                      className="text-slate-400 hover:text-slate-600"
                    >
                      <X size={15} />
                    </button>
                  </div>
                  <Input
                    placeholder="Search catalogue by product name or SKU..."
                    value={productSearch}
                    onChange={(e) => setProductSearch(e.target.value)}
                    autoFocus
                    leftIcon={<Search size={14} />}
                  />
                  <div className="max-h-48 overflow-y-auto divide-y divide-slate-200 dark:divide-slate-700 bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-700">
                    {filteredCatalogue.slice(0, 8).map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => handleSwapProduct(swappingIndex, p)}
                        className="w-full text-left p-2.5 px-3 hover:bg-brand-50 dark:hover:bg-brand-950/40 flex items-center justify-between text-xs transition-colors"
                      >
                        <div>
                          <div className="font-semibold text-slate-800 dark:text-slate-200">
                            {p.name}
                          </div>
                          <small className="text-slate-400 font-mono">
                            SKU: {p.sku} · ₦{Number(p.selling_price).toLocaleString()}
                          </small>
                        </div>
                        <Badge variant="neutral" size="sm">
                          {p.total_quantity_on_hand} in stock
                        </Badge>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Modal Actions Footer */}
        <div className="p-4 px-6 bg-slate-50 dark:bg-slate-800/40 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
          {stage === "review" ? (
            <>
              <Button
                variant="outline"
                size="md"
                onClick={() => setStage("capture")}
              >
                Back to Upload
              </Button>
              <div className="flex gap-2">
                <Button variant="outline" size="md" onClick={onClose}>
                  Cancel
                </Button>
                <Button
                  variant="primary"
                  size="md"
                  disabled={approvedCount === 0}
                  onClick={handleFinalApply}
                  rightIcon={<ArrowRight size={14} />}
                >
                  Apply {approvedCount} Approved Items to Cart
                </Button>
              </div>
            </>
          ) : (
            <>
              <Button variant="outline" size="md" onClick={onClose}>
                Cancel
              </Button>
              <Button
                variant="primary"
                size="md"
                disabled={
                  stage === "extracting" ||
                  (captureMode === "image" && !imageBase64) ||
                  (captureMode === "text" && !noteText.trim())
                }
                onClick={handleRunExtraction}
                rightIcon={<Sparkles size={14} />}
              >
                Extract & Match Catalogue
              </Button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
