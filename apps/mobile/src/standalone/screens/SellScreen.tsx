import { Ionicons } from "@expo/vector-icons";
import { CameraView, useCameraPermissions } from "expo-camera";
import React, { useEffect, useMemo, useState } from "react";
import {
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  IconButton,
  Pill,
  SaleSuccessModal,
  SectionTitle,
} from "../../ui/components";
import { colors, font, radius, spacing } from "../../ui/theme";
import {
  checkout,
  CheckoutResult,
  findByBarcode,
  getProductUnits,
  getSaleItems,
  listCustomers,
  listProducts,
  listSales,
  LocalCartItem,
  LocalCustomer,
  LocalProduct,
  LocalProductUnit,
  LocalSale,
  LocalSaleItem,
  PaymentMethod,
} from "../db";
import { feedbackPop, feedbackSuccess, feedbackWarning } from "../../feedback";
import { formatDateTime, money, parseNumber, qty } from "../format";
import { ChoiceField, InfoRow, ModalScreen } from "../kit";

const PAYMENT_METHODS: PaymentMethod[] = ["CASH", "TRANSFER", "POS", "CREDIT"];

type Props = {
  version: number;
  onCommitted: () => void;
  onOpenCustomers: () => void;
};

export function SellScreen({ version, onCommitted, onOpenCustomers }: Props) {
  const [mode, setMode] = useState<"terminal" | "history">("terminal");
  const [products, setProducts] = useState<LocalProduct[]>([]);
  const [customers, setCustomers] = useState<LocalCustomer[]>([]);
  const [sales, setSales] = useState<LocalSale[]>([]);
  const [search, setSearch] = useState("");
  const [cart, setCart] = useState<LocalCartItem[]>([]);
  const [payment, setPayment] = useState<PaymentMethod>("CASH");
  const [customerId, setCustomerId] = useState("");
  const [discount, setDiscount] = useState("");
  const [amountPaid, setAmountPaid] = useState("");
  const [busy, setBusy] = useState(false);
  const [sale, setSale] = useState<CheckoutResult | null>(null);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [scanLocked, setScanLocked] = useState(false);
  const [detail, setDetail] = useState<LocalSale | null>(null);
  const [detailItems, setDetailItems] = useState<LocalSaleItem[]>([]);
  const [permission, requestPermission] = useCameraPermissions();

  const refresh = async (term = search) => {
    const [rows, people, history] = await Promise.all([
      listProducts(term),
      listCustomers(""),
      listSales(40),
    ]);
    setProducts(rows);
    setCustomers(people);
    setSales(history);
  };

  useEffect(() => {
    void refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version]);

  const selectedCustomer = customers.find((customer) => String(customer.id) === customerId) ?? null;
  const isWholesale = selectedCustomer?.category === "WHOLESALE" || selectedCustomer?.category === "VIP";

  const addProduct = async (product: LocalProduct) => {
    if (product.quantity <= 0) {
      feedbackWarning();
      Alert.alert("Out of stock", `${product.name} has no stock left on this phone.`);
      return;
    }
    try {
      const units = await getProductUnits(product.id);
      const active = units.filter((unit) => unit.is_active && unit.is_sales_unit);
      const chosen: LocalProductUnit | undefined =
        active.find((unit) => unit.is_default_sale) ??
        active.find((unit) => unit.base_quantity_per_unit === 1) ??
        active[0];
      const factor = Number(chosen?.base_quantity_per_unit ?? 1) || 1;
      const unitCode = chosen?.unit_code ?? product.unit;
      const price = pickPrice(product, chosen, isWholesale);

      const inCart = cart
        .filter((item) => item.product.id === product.id)
        .reduce((sum, item) => sum + item.qty * item.unitFactor, 0);
      if (inCart + factor > product.quantity) {
        feedbackWarning();
        Alert.alert(
          "Stock limit",
          `Only ${qty(product.quantity)} ${product.unit} of ${product.name} available.`,
        );
        return;
      }

      feedbackPop();
      setCart((prev) => {
        const index = prev.findIndex(
          (item) =>
            item.product.id === product.id &&
            item.unitCode === unitCode &&
            item.unitPrice === price,
        );
        if (index >= 0) {
          return prev.map((item, position) =>
            position === index ? { ...item, qty: item.qty + 1 } : item,
          );
        }
        return [
          ...prev,
          {
            product,
            qty: 1,
            productUnitId: chosen?.id ?? null,
            unitCode,
            unitFactor: factor,
            unitPrice: price,
          },
        ];
      });
    } catch (error) {
      feedbackWarning();
      Alert.alert("Add to sale", (error as Error).message);
    }
  };

  const changeQty = (line: LocalCartItem, delta: number) => {
    if (delta > 0) {
      const base = cart
        .filter((item) => item.product.id === line.product.id)
        .reduce((sum, item) => sum + item.qty * item.unitFactor, 0);
      if (base + line.unitFactor > line.product.quantity) {
        feedbackWarning();
        Alert.alert("Stock limit", `Only ${qty(line.product.quantity)} ${line.product.unit} available.`);
        return;
      }
      feedbackPop();
    }
    setCart((prev) =>
      prev
        .map((item) =>
          item.product.id === line.product.id &&
          item.unitCode === line.unitCode &&
          item.unitPrice === line.unitPrice
            ? { ...item, qty: item.qty + delta }
            : item,
        )
        .filter((item) => item.qty > 0),
    );
  };

  const subtotal = cart.reduce((sum, item) => sum + item.unitPrice * item.qty, 0);
  const discountValue = Math.min(Math.max(0, parseNumber(discount)), subtotal);
  const total = Math.max(0, subtotal - discountValue);
  const cartCount = cart.reduce((sum, item) => sum + item.qty, 0);
  const creditPaid = payment === "CREDIT" ? Math.min(Math.max(0, parseNumber(amountPaid)), total) : total;
  const balance = Math.max(0, total - creditPaid);

  const resetSale = () => {
    setCart([]);
    setDiscount("");
    setAmountPaid("");
    setCustomerId("");
    setPayment("CASH");
  };

  const handleCheckout = async () => {
    if (cart.length === 0) return;
    if (payment === "CREDIT" && !customerId) {
      Alert.alert("Credit sale", "Choose a customer before selling on credit.");
      return;
    }
    setBusy(true);
    try {
      const result = await checkout({
        items: cart,
        paymentMethod: payment,
        customerId: customerId ? Number(customerId) : null,
        discount: discountValue,
        amountPaid: payment === "CREDIT" ? parseNumber(amountPaid) : undefined,
      });
      setSale(result);
      resetSale();
      feedbackSuccess();
      onCommitted();
      await refresh();
    } catch (error) {
      feedbackWarning();
      Alert.alert("Checkout", (error as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const openScanner = async () => {
    if (!permission?.granted) {
      const result = await requestPermission();
      if (!result.granted) {
        Alert.alert("Camera", "Allow camera access to scan product barcodes.");
        return;
      }
    }
    setScanLocked(false);
    setScannerOpen(true);
  };

  const handleScan = async ({ data }: { data: string }) => {
    if (scanLocked) return;
    setScanLocked(true);
    setScannerOpen(false);
    const product = await findByBarcode(data.trim());
    if (!product) {
      setSearch(data.trim());
      setMode("terminal");
      Alert.alert("Unknown barcode", "No product uses that code yet.");
      return;
    }
    await addProduct(product);
  };

  const openDetail = async (saleRow: LocalSale) => {
    setDetail(saleRow);
    setDetailItems(await getSaleItems(saleRow.id));
  };

  const searchProducts = (term: string) => {
    setSearch(term);
    void listProducts(term).then(setProducts);
  };

  const customerOptions = useMemo(
    () => [
      { label: "Walk-in customer", value: "" },
      ...customers.map((customer) => ({
        label: `${customer.name}${customer.outstanding_balance > 0 ? ` · ${money(customer.outstanding_balance)} owing` : ""}`,
        value: String(customer.id),
      })),
    ],
    [customers],
  );

  if (mode === "history") {
    return (
      <View style={{ flex: 1 }}>
        <View style={styles.modeRow}>
          <Pill label="Terminal" onPress={() => setMode("terminal")} />
          <Pill label="Sales history" active onPress={() => setMode("history")} />
        </View>
        <ScrollView contentContainerStyle={styles.historyScroll} showsVerticalScrollIndicator={false}>
          {sales.length === 0 ? (
            <EmptyState
              icon="receipt-outline"
              title="No sales recorded"
              message="Completed sales will appear here with receipts and payment status."
              actionLabel="Open terminal"
              onAction={() => setMode("terminal")}
            />
          ) : (
            sales.map((row) => (
              <TouchableOpacity key={row.id} onPress={() => void openDetail(row)}>
                <Card style={styles.historyRow}>
                  <View style={styles.historyIcon}>
                    <Ionicons name="receipt-outline" size={18} color={colors.sky} />
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.historyReceipt}>{row.receipt_number}</Text>
                    <Text style={styles.historyMeta} numberOfLines={1}>
                      {row.customer_name ?? "Walk-in"} · {formatDateTime(row.created_at)}
                    </Text>
                    <Text style={styles.historyMeta}>
                      {row.payment_method} · {row.payment_status}
                    </Text>
                  </View>
                  <View style={{ alignItems: "flex-end" }}>
                    <Text style={styles.historyTotal}>{money(row.total)}</Text>
                    <Badge
                      label={row.payment_status}
                      tone={row.payment_status === "PAID" ? "success" : "warning"}
                    />
                  </View>
                </Card>
              </TouchableOpacity>
            ))
          )}
        </ScrollView>
        <SaleDetailModal
          sale={detail}
          items={detailItems}
          onClose={() => setDetail(null)}
        />
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <View style={styles.modeRow}>
        <Pill label="Terminal" active onPress={() => setMode("terminal")} />
        <Pill label={`Sales history${sales.length ? ` · ${sales.length}` : ""}`} onPress={() => setMode("history")} />
      </View>

      <View style={styles.searchRow}>
        <Field
          icon="search"
          placeholder="Search name, SKU, or barcode"
          value={search}
          onChangeText={searchProducts}
          style={{ flex: 1, marginBottom: 0 }}
          autoCorrect={false}
        />
        <IconButton name="scan-outline" label="Scan barcode" onPress={openScanner} size={21} />
      </View>

      <FlatList
        data={products}
        keyExtractor={(item) => String(item.id)}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: cart.length > 0 ? spacing.md : spacing.xxl }}
        ListEmptyComponent={
          <EmptyState
            icon="cube-outline"
            title={search ? "No matching products" : "No products yet"}
            message={
              search
                ? "Try a different name, SKU, or barcode."
                : "Add products in Inventory before selling from this phone."
            }
          />
        }
        renderItem={({ item }) => {
          const outOfStock = item.quantity <= 0;
          const low = item.quantity <= item.reorder_level;
          return (
            <View style={styles.productRow}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <View style={styles.productNameRow}>
                  <Text style={styles.productName} numberOfLines={1}>
                    {item.name}
                  </Text>
                  {outOfStock ? (
                    <Badge label="Out" tone="danger" />
                  ) : low ? (
                    <Badge label="Low" tone="warning" />
                  ) : null}
                </View>
                <Text style={styles.productMeta} numberOfLines={1}>
                  {item.sku} · {qty(item.quantity)} {item.unit}
                  {item.category_name ? ` · ${item.category_name}` : ""}
                </Text>
                <Text style={styles.productPrice}>
                  {money(isWholesale && item.wholesale_price > 0 ? item.wholesale_price : item.selling_price)}
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => void addProduct(item)}
                disabled={outOfStock}
                accessibilityLabel={`Add ${item.name} to sale`}
                style={[styles.addButton, outOfStock && { opacity: 0.35 }]}
              >
                <Ionicons name="add" size={22} color={colors.white} />
              </TouchableOpacity>
            </View>
          );
        }}
      />

      {cart.length > 0 ? (
        <Card style={styles.cartPanel}>
          <View style={styles.cartHeader}>
            <View>
              <Text style={styles.cartTitle}>Current sale</Text>
              <Text style={styles.cartSubtitle}>
                {cartCount} item{cartCount === 1 ? "" : "s"}
              </Text>
            </View>
            <TouchableOpacity onPress={resetSale}>
              <Text style={styles.clearText}>Clear</Text>
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.cartScroll} showsVerticalScrollIndicator={false}>
            {cart.map((item) => (
              <View key={`${item.product.id}-${item.unitCode}-${item.unitPrice}`} style={styles.cartRow}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.cartName} numberOfLines={1}>
                    {item.product.name}
                  </Text>
                  <Text style={styles.cartMeta}>
                    {money(item.unitPrice)} / {item.unitCode}
                    {item.unitFactor > 1 ? ` · ${qty(item.unitFactor)} ${item.product.unit}` : ""}
                  </Text>
                  <Text style={styles.cartLineTotal}>{money(item.unitPrice * item.qty)}</Text>
                </View>
                <View style={styles.qtyControls}>
                  <TouchableOpacity style={styles.qtyButton} onPress={() => changeQty(item, -1)}>
                    <Ionicons name="remove" size={15} color={colors.text} />
                  </TouchableOpacity>
                  <Text style={styles.qtyValue}>{qty(item.qty)}</Text>
                  <TouchableOpacity style={styles.qtyButton} onPress={() => changeQty(item, 1)}>
                    <Ionicons name="add" size={15} color={colors.text} />
                  </TouchableOpacity>
                </View>
              </View>
            ))}
          </ScrollView>

          <ChoiceField
            label="Customer"
            value={customerId}
            options={customerOptions}
            onSelect={setCustomerId}
          />
          <View style={styles.cartInputRow}>
            <Field
              label="Discount"
              placeholder="0"
              value={discount}
              onChangeText={setDiscount}
              keyboardType="decimal-pad"
              style={{ flex: 1 }}
            />
            {payment === "CREDIT" ? (
              <Field
                label="Amount paid"
                placeholder="0"
                value={amountPaid}
                onChangeText={setAmountPaid}
                keyboardType="decimal-pad"
                style={{ flex: 1 }}
              />
            ) : null}
          </View>

          <View style={styles.paymentRow}>
            {PAYMENT_METHODS.map((method) => (
              <Pill
                key={method}
                label={method}
                active={payment === method}
                onPress={() => setPayment(method)}
              />
            ))}
          </View>

          {payment === "CREDIT" ? (
            <View style={styles.creditNote}>
              <Ionicons name="information-circle-outline" size={14} color={colors.warning} />
              <Text style={styles.creditNoteText}>
                {customerId
                  ? `${money(balance)} will be added to the customer ledger.`
                  : "Choose a customer to sell on credit."}
              </Text>
            </View>
          ) : null}

          <View style={styles.totalBlock}>
            <View style={styles.totalRow}>
              <Text style={styles.totalLabel}>Subtotal</Text>
              <Text style={styles.totalSub}>{money(subtotal)}</Text>
            </View>
            {discountValue > 0 ? (
              <View style={styles.totalRow}>
                <Text style={styles.totalLabel}>Discount</Text>
                <Text style={[styles.totalSub, { color: colors.warning }]}>-{money(discountValue)}</Text>
              </View>
            ) : null}
            <View style={styles.totalRow}>
              <Text style={styles.totalLabel}>Total</Text>
              <Text style={styles.totalValue}>{money(total)}</Text>
            </View>
          </View>
          <Button
            label={busy ? "Completing sale…" : `Checkout · ${money(total)}`}
            icon="checkmark-circle-outline"
            onPress={handleCheckout}
            loading={busy}
          />
        </Card>
      ) : null}

      <Modal visible={scannerOpen} animationType="slide" onRequestClose={() => setScannerOpen(false)}>
        <View style={styles.scannerScreen}>
          <CameraView
            style={{ flex: 1 }}
            facing="back"
            onBarcodeScanned={scanLocked ? undefined : (result) => void handleScan(result)}
          />
          <View style={styles.scannerFooter}>
            <Text style={styles.scannerHint}>Point the camera at a product barcode</Text>
            <Button
              label="Close scanner"
              icon="close"
              variant="danger"
              onPress={() => setScannerOpen(false)}
            />
          </View>
        </View>
      </Modal>

      <SaleSuccessModal
        visible={Boolean(sale)}
        receiptNumber={sale?.receiptNumber}
        total={sale?.total ?? 0}
        hint={
          sale && sale.balance > 0
            ? `${money(sale.balance)} added to the customer's ledger.`
            : "Stock and today's totals have been updated on this phone."
        }
        onNext={() => setSale(null)}
        onDone={() => {
          setSale(null);
          setMode("history");
        }}
        doneLabel="View sales history"
      />

      <SaleDetailModal sale={detail} items={detailItems} onClose={() => setDetail(null)} />
    </KeyboardAvoidingView>
  );
}

function pickPrice(
  product: LocalProduct,
  unit: LocalProductUnit | undefined,
  wholesale: boolean,
): number {
  if (wholesale) {
    const wholesalePrice = unit?.wholesale_price ?? product.wholesale_price;
    if (wholesalePrice && wholesalePrice > 0) return wholesalePrice;
  }
  return unit?.selling_price ?? product.selling_price;
}

function SaleDetailModal({
  sale,
  items,
  onClose,
}: {
  sale: LocalSale | null;
  items: LocalSaleItem[];
  onClose: () => void;
}) {
  return (
    <ModalScreen
      visible={Boolean(sale)}
      title={sale ? `Receipt ${sale.receipt_number}` : "Receipt"}
      subtitle={sale ? formatDateTime(sale.created_at) : undefined}
      onClose={onClose}
    >
      {sale ? (
        <>
          <Card>
            <SectionTitle title="Items" />
            {items.map((item) => (
              <View key={item.id} style={styles.detailItem}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.detailName} numberOfLines={1}>
                    {item.name}
                  </Text>
                  <Text style={styles.detailMeta}>
                    {qty(item.quantity)} {item.unit_code} × {money(item.unit_price)}
                    {item.base_quantity !== item.quantity ? ` · ${qty(item.base_quantity)} base` : ""}
                  </Text>
                </View>
                <Text style={styles.detailTotal}>{money(item.line_total)}</Text>
              </View>
            ))}
          </Card>
          <Card>
            <InfoRow label="Customer" value={sale.customer_name ?? "Walk-in customer"} />
            <InfoRow label="Payment" value={`${sale.payment_method} · ${sale.payment_status}`} />
            <InfoRow label="Subtotal" value={money(sale.subtotal)} />
            {sale.discount > 0 ? <InfoRow label="Discount" value={`-${money(sale.discount)}`} /> : null}
            <InfoRow label="Total" value={money(sale.total)} />
            <InfoRow label="Amount paid" value={money(sale.amount_paid)} />
            {sale.total - sale.amount_paid > 0 ? (
              <InfoRow
                label="Balance"
                value={money(sale.total - sale.amount_paid)}
                tone="negative"
              />
            ) : null}
            <InfoRow label="Profit" value={money(sale.profit)} tone="positive" />
          </Card>
        </>
      ) : null}
    </ModalScreen>
  );
}

const styles = StyleSheet.create({
  modeRow: {
    flexDirection: "row",
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  searchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  productRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.surfaceAlt,
  },
  productNameRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    marginBottom: 2,
  },
  productName: {
    color: colors.text,
    fontSize: font.body,
    fontWeight: "700",
    flexShrink: 1,
  },
  productMeta: {
    color: colors.faint,
    fontSize: font.tiny,
  },
  productPrice: {
    color: colors.primary,
    fontSize: font.body,
    fontWeight: "900",
    marginTop: 3,
  },
  addButton: {
    width: 42,
    height: 42,
    borderRadius: radius.md,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: colors.primary,
    shadowOpacity: 0.35,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  cartPanel: {
    marginTop: spacing.sm,
    padding: spacing.md,
  },
  cartHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: spacing.sm,
  },
  cartTitle: {
    color: colors.text,
    fontSize: font.body,
    fontWeight: "800",
  },
  cartSubtitle: {
    color: colors.faint,
    fontSize: font.tiny,
    marginTop: 1,
  },
  clearText: {
    color: colors.danger,
    fontSize: font.small,
    fontWeight: "700",
  },
  cartScroll: {
    maxHeight: 120,
  },
  cartRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.surfaceAlt,
  },
  cartName: {
    color: colors.text,
    fontSize: font.small,
    fontWeight: "700",
  },
  cartMeta: {
    color: colors.faint,
    fontSize: font.tiny,
    marginTop: 1,
  },
  cartLineTotal: {
    color: colors.muted,
    fontSize: font.tiny,
    marginTop: 2,
    fontWeight: "700",
  },
  cartInputRow: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  qtyControls: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  qtyButton: {
    width: 28,
    height: 28,
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  qtyValue: {
    color: colors.text,
    fontSize: font.small,
    fontWeight: "800",
    minWidth: 20,
    textAlign: "center",
  },
  paymentRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
    marginTop: spacing.xs,
    marginBottom: spacing.sm,
  },
  creditNote: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    backgroundColor: "rgba(251, 191, 36, 0.1)",
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: "rgba(251, 191, 36, 0.28)",
    padding: spacing.sm,
    marginBottom: spacing.sm,
  },
  creditNoteText: {
    color: colors.warning,
    fontSize: font.tiny,
    flex: 1,
  },
  totalBlock: {
    marginBottom: spacing.sm,
  },
  totalRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 2,
  },
  totalLabel: {
    color: colors.muted,
    fontSize: font.small,
    fontWeight: "700",
  },
  totalSub: {
    color: colors.text,
    fontSize: font.small,
    fontWeight: "700",
  },
  totalValue: {
    color: colors.text,
    fontSize: font.heading,
    fontWeight: "900",
  },
  scannerScreen: {
    flex: 1,
    backgroundColor: colors.black,
  },
  scannerFooter: {
    padding: spacing.lg,
    backgroundColor: "rgba(5, 11, 24, 0.94)",
    gap: spacing.sm,
  },
  scannerHint: {
    color: colors.muted,
    fontSize: font.small,
    textAlign: "center",
  },
  historyScroll: {
    paddingBottom: spacing.xxl,
  },
  historyRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingVertical: spacing.md,
    marginBottom: spacing.sm,
  },
  historyIcon: {
    width: 38,
    height: 38,
    borderRadius: radius.sm,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(56, 189, 248, 0.12)",
  },
  historyReceipt: {
    color: colors.text,
    fontSize: font.small,
    fontWeight: "800",
  },
  historyMeta: {
    color: colors.faint,
    fontSize: font.tiny,
    marginTop: 2,
  },
  historyTotal: {
    color: colors.text,
    fontSize: font.body,
    fontWeight: "900",
  },
  detailItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.surfaceAlt,
  },
  detailName: {
    color: colors.text,
    fontSize: font.small,
    fontWeight: "700",
  },
  detailMeta: {
    color: colors.faint,
    fontSize: font.tiny,
    marginTop: 2,
  },
  detailTotal: {
    color: colors.text,
    fontSize: font.small,
    fontWeight: "800",
  },
});
