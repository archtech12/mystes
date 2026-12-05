import { Ionicons } from "@expo/vector-icons";
import React, { useEffect, useMemo, useState } from "react";
import { Alert, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Badge, Button, Card, EmptyState, Field, SectionTitle } from "../../ui/components";
import { colors, font, radius, spacing } from "../../ui/theme";
import {
  addCashbookEntry,
  createPurchase,
  listCashbook,
  listProducts,
  listPurchases,
  listSuppliers,
  LocalCashbookEntry,
  LocalProduct,
  LocalPurchase,
  LocalSupplier,
  recordSupplierPayment,
  saveSupplier,
} from "../db";
import { feedbackPop, feedbackSuccess, feedbackWarning } from "../../feedback";
import { formatDateTime, money, parseNumber, qty } from "../format";
import { ChoiceField, Divider, ModalScreen, ScreenTabs } from "../kit";

type Props = {
  version: number;
  onChanged: () => void;
};

type SubTab = "purchases" | "suppliers" | "cashbook";

const SUB_TABS: { id: SubTab; label: string }[] = [
  { id: "purchases", label: "Purchases" },
  { id: "suppliers", label: "Suppliers" },
  { id: "cashbook", label: "Cashbook" },
];

const METHODS = [
  { label: "Cash", value: "CASH" },
  { label: "Transfer", value: "TRANSFER" },
  { label: "POS", value: "POS" },
];

const CASH_CATEGORIES = [
  { label: "Sale", value: "SALE" },
  { label: "Customer payment", value: "CUSTOMER_PAYMENT" },
  { label: "Purchase", value: "PURCHASE" },
  { label: "Supplier payment", value: "SUPPLIER_PAYMENT" },
  { label: "Expense", value: "EXPENSE" },
  { label: "Other", value: "OTHER" },
];

type PurchaseLine = { productId: number; quantity: string; unitCost: string };

export function FinanceScreen({ version, onChanged }: Props) {
  const [sub, setSub] = useState<SubTab>("purchases");
  const [purchases, setPurchases] = useState<LocalPurchase[]>([]);
  const [suppliers, setSuppliers] = useState<LocalSupplier[]>([]);
  const [cashbook, setCashbook] = useState<LocalCashbookEntry[]>([]);
  const [products, setProducts] = useState<LocalProduct[]>([]);

  const [supplierModal, setSupplierModal] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState<LocalSupplier | null>(null);
  const [supplierName, setSupplierName] = useState("");
  const [contactPerson, setContactPerson] = useState("");
  const [supplierPhone, setSupplierPhone] = useState("");
  const [supplierEmail, setSupplierEmail] = useState("");
  const [supplierAddress, setSupplierAddress] = useState("");

  const [payModal, setPayModal] = useState(false);
  const [paySupplier, setPaySupplier] = useState<LocalSupplier | null>(null);
  const [payAmount, setPayAmount] = useState("");
  const [payMethod, setPayMethod] = useState("CASH");
  const [payNotes, setPayNotes] = useState("");

  const [purchaseModal, setPurchaseModal] = useState(false);
  const [purchaseSupplier, setPurchaseSupplier] = useState("");
  const [invoiceNumber, setInvoiceNumber] = useState("");
  const [lines, setLines] = useState<PurchaseLine[]>([]);
  const [lineProduct, setLineProduct] = useState("");
  const [lineQty, setLineQty] = useState("1");
  const [lineCost, setLineCost] = useState("");
  const [purchasePaid, setPurchasePaid] = useState("");
  const [purchaseNotes, setPurchaseNotes] = useState("");
  const [purchaseBusy, setPurchaseBusy] = useState(false);

  const [cashModal, setCashModal] = useState(false);
  const [cashType, setCashType] = useState<"INFLOW" | "OUTFLOW">("INFLOW");
  const [cashCategory, setCashCategory] = useState("EXPENSE");
  const [cashAmount, setCashAmount] = useState("");
  const [cashMethod, setCashMethod] = useState("CASH");
  const [cashDescription, setCashDescription] = useState("");
  const [cashReference, setCashReference] = useState("");
  const [cashBusy, setCashBusy] = useState(false);

  const refresh = async () => {
    const [purchaseRows, supplierRows, cashRows, productRows] = await Promise.all([
      listPurchases(80),
      listSuppliers(""),
      listCashbook(150),
      listProducts(""),
    ]);
    setPurchases(purchaseRows);
    setSuppliers(supplierRows);
    setCashbook(cashRows);
    setProducts(productRows);
  };

  useEffect(() => {
    void refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version]);

  const supplierOptions = useMemo(
    () => suppliers.map((supplier) => ({ label: supplier.name, value: String(supplier.id) })),
    [suppliers],
  );
  const productOptions = useMemo(
    () =>
      products.map((product) => ({
        label: `${product.name} · ${qty(product.quantity)} ${product.unit}`,
        value: String(product.id),
      })),
    [products],
  );

  const openSupplier = (supplier: LocalSupplier | null) => {
    setEditingSupplier(supplier);
    setSupplierName(supplier?.name ?? "");
    setContactPerson(supplier?.contact_person ?? "");
    setSupplierPhone(supplier?.phone ?? "");
    setSupplierEmail(supplier?.email ?? "");
    setSupplierAddress(supplier?.address ?? "");
    setSupplierModal(true);
  };

  const submitSupplier = async () => {
    try {
      await saveSupplier({
        id: editingSupplier?.id,
        name: supplierName,
        contactPerson,
        phone: supplierPhone,
        email: supplierEmail,
        address: supplierAddress,
      });
      setSupplierModal(false);
      await refresh();
      onChanged();
      feedbackSuccess();
    } catch (error) {
      feedbackWarning();
      Alert.alert("Supplier", (error as Error).message);
    }
  };

  const openPay = (supplier: LocalSupplier) => {
    setPaySupplier(supplier);
    setPayAmount("");
    setPayNotes("");
    setPayMethod("CASH");
    setPayModal(true);
  };

  const submitPay = async () => {
    if (!paySupplier) return;
    try {
      await recordSupplierPayment(
        paySupplier.id,
        parseNumber(payAmount),
        payMethod,
        payNotes,
      );
      setPayModal(false);
      await refresh();
      onChanged();
      feedbackSuccess();
    } catch (error) {
      feedbackWarning();
      Alert.alert("Supplier payment", (error as Error).message);
    }
  };

  const addLine = () => {
    if (!lineProduct || parseNumber(lineQty) <= 0) {
      Alert.alert("Purchase", "Choose a product and enter a quantity.");
      return;
    }
    const existing = lines.find((line) => line.productId === Number(lineProduct));
    if (existing) {
      setLines((prev) =>
        prev.map((line) =>
          line.productId === existing.productId
            ? { ...line, quantity: String(parseNumber(line.quantity) + parseNumber(lineQty)) }
            : line,
        ),
      );
    } else {
      setLines((prev) => [
        ...prev,
        { productId: Number(lineProduct), quantity: lineQty, unitCost: lineCost },
      ]);
    }
    setLineProduct("");
    setLineQty("1");
    setLineCost("");
  };

  const removeLine = (productId: number) => {
    setLines((prev) => prev.filter((line) => line.productId !== productId));
  };

  const purchaseTotal = lines.reduce((sum, line) => {
    const product = products.find((row) => row.id === line.productId);
    const cost = line.unitCost === "" ? product?.cost_price ?? 0 : parseNumber(line.unitCost);
    return sum + parseNumber(line.quantity) * cost;
  }, 0);

  const resetPurchase = () => {
    setPurchaseSupplier("");
    setInvoiceNumber("");
    setLines([]);
    setLineProduct("");
    setLineQty("1");
    setLineCost("");
    setPurchasePaid("");
    setPurchaseNotes("");
  };

  const submitPurchase = async () => {
    if (!purchaseSupplier) {
      Alert.alert("Purchase", "Choose a supplier.");
      return;
    }
    if (lines.length === 0) {
      Alert.alert("Purchase", "Add at least one product line.");
      return;
    }
    const items = lines
      .map((line) => {
        const product = products.find((row) => row.id === line.productId);
        if (!product) return null;
        const unitCost =
          line.unitCost === "" ? product.cost_price : parseNumber(line.unitCost);
        return { product, quantity: parseNumber(line.quantity), unitCost };
      })
      .filter((item): item is { product: LocalProduct; quantity: number; unitCost: number } =>
        Boolean(item),
      );
    if (items.length === 0) {
      Alert.alert("Purchase", "Those products no longer exist.");
      return;
    }
    setPurchaseBusy(true);
    try {
      const grn = await createPurchase({
        supplierId: Number(purchaseSupplier),
        invoiceNumber,
        items,
        amountPaid: parseNumber(purchasePaid),
        notes: purchaseNotes,
      });
      setPurchaseModal(false);
      resetPurchase();
      await refresh();
      onChanged();
      feedbackSuccess();
      Alert.alert("Goods received", `${grn} has been recorded and stock updated.`);
    } catch (error) {
      feedbackWarning();
      Alert.alert("Purchase", (error as Error).message);
    } finally {
      setPurchaseBusy(false);
    }
  };

  const submitCash = async () => {
    setCashBusy(true);
    try {
      await addCashbookEntry({
        entryType: cashType,
        category: cashCategory,
        amount: parseNumber(cashAmount),
        paymentMethod: cashMethod,
        description: cashDescription,
        reference: cashReference,
      });
      setCashModal(false);
      setCashAmount("");
      setCashDescription("");
      setCashReference("");
      await refresh();
      onChanged();
      feedbackSuccess();
    } catch (error) {
      feedbackWarning();
      Alert.alert("Cashbook", (error as Error).message);
    } finally {
      setCashBusy(false);
    }
  };

  const inflow = cashbook
    .filter((entry) => entry.entry_type === "INFLOW")
    .reduce((sum, entry) => sum + entry.amount, 0);
  const outflow = cashbook
    .filter((entry) => entry.entry_type === "OUTFLOW")
    .reduce((sum, entry) => sum + entry.amount, 0);
  const owedSuppliers = suppliers.reduce((sum, supplier) => sum + supplier.outstanding_balance, 0);
  const purchaseDue = purchases.reduce((sum, purchase) => sum + purchase.balance_due, 0);

  return (
    <View style={{ flex: 1 }}>
      <ScreenTabs tabs={SUB_TABS} active={sub} onSelect={setSub} />

      {sub === "purchases" ? (
        <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
          <View style={styles.summaryRow}>
            <View style={styles.summaryCard}>
              <Text style={styles.summaryLabel}>Goods received</Text>
              <Text style={styles.summaryValue}>{purchases.length}</Text>
            </View>
            <View style={styles.summaryCard}>
              <Text style={styles.summaryLabel}>Unpaid to suppliers</Text>
              <Text style={[styles.summaryValue, { color: colors.warning }]}>
                {money(purchaseDue)}
              </Text>
            </View>
          </View>
          <Button
            label="Receive goods"
            icon="download-outline"
            onPress={() => {
              resetPurchase();
              setPurchaseModal(true);
            }}
          />
          {purchases.length === 0 ? (
            <EmptyState
              icon="cube-outline"
              title="No purchases yet"
              message="Receive goods from suppliers to add stock and track what you owe."
              actionLabel="Receive goods"
              onAction={() => setPurchaseModal(true)}
            />
          ) : (
            purchases.map((purchase) => (
              <Card key={purchase.id} style={styles.rowCard}>
                <View style={styles.rowIcon}>
                  <Ionicons name="download-outline" size={18} color={colors.sky} />
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.rowTitle}>{purchase.grn_number}</Text>
                  <Text style={styles.rowMeta} numberOfLines={1}>
                    {purchase.supplier_name ?? "Supplier"} · {formatDateTime(purchase.created_at)}
                  </Text>
                  {purchase.invoice_number ? (
                    <Text style={styles.rowMeta}>Invoice {purchase.invoice_number}</Text>
                  ) : null}
                </View>
                <View style={{ alignItems: "flex-end" }}>
                  <Text style={styles.rowValue}>{money(purchase.total_cost)}</Text>
                  {purchase.balance_due > 0 ? (
                    <Badge label={`${money(purchase.balance_due)} due`} tone="warning" />
                  ) : (
                    <Badge label="Paid" tone="success" />
                  )}
                </View>
              </Card>
            ))
          )}
        </ScrollView>
      ) : null}

      {sub === "suppliers" ? (
        <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
          <View style={styles.summaryRow}>
            <View style={styles.summaryCard}>
              <Text style={styles.summaryLabel}>Suppliers</Text>
              <Text style={styles.summaryValue}>{suppliers.length}</Text>
            </View>
            <View style={styles.summaryCard}>
              <Text style={styles.summaryLabel}>You owe</Text>
              <Text style={[styles.summaryValue, { color: colors.warning }]}>
                {money(owedSuppliers)}
              </Text>
            </View>
          </View>
          <Button
            label="Add supplier"
            icon="add"
            variant="secondary"
            onPress={() => openSupplier(null)}
          />
          {suppliers.length === 0 ? (
            <EmptyState
              icon="business-outline"
              title="No suppliers yet"
              message="Add the businesses you buy stock from to track purchases and balances."
              actionLabel="Add supplier"
              onAction={() => openSupplier(null)}
            />
          ) : (
            suppliers.map((supplier) => (
              <Card key={supplier.id} style={styles.supplierCard}>
                <View style={styles.supplierHead}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.rowTitle}>{supplier.name}</Text>
                    <Text style={styles.rowMeta}>
                      {supplier.contact_person ?? "No contact"} · {supplier.phone ?? "No phone"}
                    </Text>
                  </View>
                  <TouchableOpacity style={styles.smallIcon} onPress={() => openSupplier(supplier)}>
                    <Ionicons name="create-outline" size={17} color={colors.muted} />
                  </TouchableOpacity>
                </View>
                {supplier.email || supplier.address ? (
                  <Text style={styles.rowMeta}>
                    {[supplier.email, supplier.address].filter(Boolean).join(" · ")}
                  </Text>
                ) : null}
                <View style={styles.supplierFooter}>
                  <View>
                    <Text style={styles.summaryLabel}>Outstanding</Text>
                    <Text
                      style={[
                        styles.supplierBalance,
                        supplier.outstanding_balance > 0
                          ? { color: colors.warning }
                          : { color: colors.primary },
                      ]}
                    >
                      {money(supplier.outstanding_balance)}
                    </Text>
                  </View>
                  <Button
                    label="Pay supplier"
                    icon="cash-outline"
                    size="sm"
                    variant="secondary"
                    onPress={() => openPay(supplier)}
                  />
                </View>
              </Card>
            ))
          )}
        </ScrollView>
      ) : null}

      {sub === "cashbook" ? (
        <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
          <View style={styles.summaryRow}>
            <View style={styles.summaryCard}>
              <Text style={styles.summaryLabel}>Inflow</Text>
              <Text style={[styles.summaryValue, { color: colors.primary }]}>{money(inflow)}</Text>
            </View>
            <View style={styles.summaryCard}>
              <Text style={styles.summaryLabel}>Outflow</Text>
              <Text style={[styles.summaryValue, { color: colors.danger }]}>{money(outflow)}</Text>
            </View>
            <View style={styles.summaryCard}>
              <Text style={styles.summaryLabel}>Net</Text>
              <Text
                style={[
                  styles.summaryValue,
                  { color: inflow - outflow >= 0 ? colors.primary : colors.danger },
                ]}
              >
                {money(inflow - outflow)}
              </Text>
            </View>
          </View>
          <Button
            label="Add cash entry"
            icon="add"
            onPress={() => setCashModal(true)}
          />
          {cashbook.length === 0 ? (
            <EmptyState
              icon="cash-outline"
              title="Cashbook is empty"
              message="Record expenses, owner drawings, and other cash movements here."
              actionLabel="Add cash entry"
              onAction={() => setCashModal(true)}
            />
          ) : (
            cashbook.map((entry) => (
              <Card key={entry.id} style={styles.rowCard}>
                <View
                  style={[
                    styles.rowIcon,
                    entry.entry_type === "INFLOW"
                      ? { backgroundColor: "rgba(16, 185, 129, 0.12)" }
                      : { backgroundColor: "rgba(244, 63, 94, 0.12)" },
                  ]}
                >
                  <Ionicons
                    name={entry.entry_type === "INFLOW" ? "arrow-down" : "arrow-up"}
                    size={17}
                    color={entry.entry_type === "INFLOW" ? colors.primary : colors.danger}
                  />
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.rowTitle} numberOfLines={1}>
                    {entry.description}
                  </Text>
                  <Text style={styles.rowMeta} numberOfLines={1}>
                    {entry.category.replace(/_/g, " ")} · {entry.payment_method} ·{" "}
                    {formatDateTime(entry.created_at)}
                  </Text>
                  {entry.reference ? (
                    <Text style={styles.rowMeta}>Ref {entry.reference}</Text>
                  ) : null}
                </View>
                <Text
                  style={[
                    styles.rowValue,
                    {
                      color: entry.entry_type === "INFLOW" ? colors.primary : colors.danger,
                    },
                  ]}
                >
                  {entry.entry_type === "INFLOW" ? "+" : "-"}
                  {money(entry.amount)}
                </Text>
              </Card>
            ))
          )}
        </ScrollView>
      ) : null}

      <ModalScreen
        visible={supplierModal}
        title={editingSupplier ? "Edit supplier" : "New supplier"}
        onClose={() => setSupplierModal(false)}
        footer={
          <>
            <Button
              label="Cancel"
              variant="secondary"
              onPress={() => setSupplierModal(false)}
              style={{ flex: 1 }}
            />
            <Button label="Save supplier" onPress={submitSupplier} style={{ flex: 1.3 }} />
          </>
        }
      >
        <Field label="Supplier name" value={supplierName} onChangeText={setSupplierName} autoCapitalize="words" />
        <Field label="Contact person" value={contactPerson} onChangeText={setContactPerson} />
        <View style={styles.twoColumn}>
          <Field label="Phone" value={supplierPhone} onChangeText={setSupplierPhone} keyboardType="phone-pad" style={{ flex: 1 }} />
          <Field label="Email" value={supplierEmail} onChangeText={setSupplierEmail} keyboardType="email-address" autoCapitalize="none" style={{ flex: 1 }} />
        </View>
        <Field label="Address" value={supplierAddress} onChangeText={setSupplierAddress} multiline />
      </ModalScreen>

      <ModalScreen
        visible={payModal}
        title={`Pay ${paySupplier?.name ?? "supplier"}`}
        subtitle={paySupplier ? `${money(paySupplier.outstanding_balance)} outstanding` : undefined}
        onClose={() => setPayModal(false)}
        footer={
          <>
            <Button label="Cancel" variant="secondary" onPress={() => setPayModal(false)} style={{ flex: 1 }} />
            <Button label="Save payment" onPress={submitPay} style={{ flex: 1.3 }} />
          </>
        }
      >
        <Field label="Amount" value={payAmount} onChangeText={setPayAmount} keyboardType="decimal-pad" placeholder="0" />
        <ChoiceField label="Method" value={payMethod} options={METHODS} onSelect={setPayMethod} />
        <Field label="Notes" value={payNotes} onChangeText={setPayNotes} placeholder="Optional reference" />
      </ModalScreen>

      <ModalScreen
        visible={purchaseModal}
        title="Receive goods"
        subtitle="Add stock and record what you owe"
        onClose={() => setPurchaseModal(false)}
        footer={
          <>
            <Button label="Cancel" variant="secondary" onPress={() => setPurchaseModal(false)} style={{ flex: 1 }} />
            <Button
              label={`Receive · ${money(purchaseTotal)}`}
              onPress={submitPurchase}
              loading={purchaseBusy}
              style={{ flex: 1.4 }}
            />
          </>
        }
      >
        <ChoiceField
          label="Supplier"
          value={purchaseSupplier}
          options={supplierOptions}
          onSelect={setPurchaseSupplier}
          placeholder="Choose supplier"
        />
        <Field
          label="Supplier invoice number"
          value={invoiceNumber}
          onChangeText={setInvoiceNumber}
          placeholder="Optional"
        />

        <Card>
          <SectionTitle title="Products received" right={<Badge label={`${lines.length}`} />} />
          {lines.length === 0 ? (
            <Text style={styles.emptyText}>Add at least one product below.</Text>
          ) : (
            lines.map((line) => {
              const product = products.find((row) => row.id === line.productId);
              if (!product) return null;
              const cost = line.unitCost === "" ? product.cost_price : parseNumber(line.unitCost);
              return (
                <View key={line.productId} style={styles.lineRow}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.rowTitle} numberOfLines={1}>
                      {product.name}
                    </Text>
                    <Text style={styles.rowMeta}>
                      {qty(parseNumber(line.quantity))} {product.unit} × {money(cost)}
                    </Text>
                  </View>
                  <Text style={styles.rowValue}>{money(parseNumber(line.quantity) * cost)}</Text>
                  <TouchableOpacity style={styles.smallIcon} onPress={() => removeLine(line.productId)}>
                    <Ionicons name="close" size={16} color={colors.danger} />
                  </TouchableOpacity>
                </View>
              );
            })
          )}
          <Divider />
          <ChoiceField
            label="Product"
            value={lineProduct}
            options={productOptions}
            onSelect={(value) => {
              setLineProduct(value);
              const product = products.find((row) => String(row.id) === value);
              if (product) setLineCost(String(product.cost_price));
            }}
            placeholder="Choose product"
          />
          <View style={styles.twoColumn}>
            <Field
              label="Quantity"
              value={lineQty}
              onChangeText={setLineQty}
              keyboardType="decimal-pad"
              style={{ flex: 1 }}
            />
            <Field
              label="Unit cost"
              value={lineCost}
              onChangeText={setLineCost}
              keyboardType="decimal-pad"
              style={{ flex: 1 }}
            />
          </View>
          <Button
            label="Add product line"
            icon="add"
            size="sm"
            variant="secondary"
            onPress={addLine}
          />
        </Card>

        <Field
          label="Amount paid now"
          value={purchasePaid}
          onChangeText={setPurchasePaid}
          keyboardType="decimal-pad"
          placeholder="0"
        />
        <Field
          label="Notes"
          value={purchaseNotes}
          onChangeText={setPurchaseNotes}
          placeholder="Optional"
          multiline
        />
      </ModalScreen>

      <ModalScreen
        visible={cashModal}
        title="Add cash entry"
        onClose={() => setCashModal(false)}
        footer={
          <>
            <Button label="Cancel" variant="secondary" onPress={() => setCashModal(false)} style={{ flex: 1 }} />
            <Button label="Save entry" onPress={submitCash} loading={cashBusy} style={{ flex: 1.3 }} />
          </>
        }
      >
        <View style={styles.twoColumn}>
          <Button
            label="Money in"
            icon="arrow-down"
            size="sm"
            variant={cashType === "INFLOW" ? "primary" : "secondary"}
            onPress={() => setCashType("INFLOW")}
            style={{ flex: 1 }}
          />
          <Button
            label="Money out"
            icon="arrow-up"
            size="sm"
            variant={cashType === "OUTFLOW" ? "danger" : "secondary"}
            onPress={() => setCashType("OUTFLOW")}
            style={{ flex: 1 }}
          />
        </View>
        <ChoiceField
          label="Category"
          value={cashCategory}
          options={CASH_CATEGORIES}
          onSelect={setCashCategory}
        />
        <Field
          label="Amount"
          value={cashAmount}
          onChangeText={setCashAmount}
          keyboardType="decimal-pad"
          placeholder="0"
        />
        <ChoiceField label="Method" value={cashMethod} options={METHODS} onSelect={setCashMethod} />
        <Field
          label="Description"
          value={cashDescription}
          onChangeText={setCashDescription}
          placeholder="e.g. Generator fuel"
        />
        <Field
          label="Reference"
          value={cashReference}
          onChangeText={setCashReference}
          placeholder="Optional"
        />
      </ModalScreen>
    </View>
  );
}

const styles = StyleSheet.create({
  scroll: {
    paddingBottom: spacing.xxl,
    gap: spacing.sm,
  },
  summaryRow: {
    flexDirection: "row",
    gap: spacing.sm,
    marginBottom: spacing.xs,
  },
  summaryCard: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.sm + 2,
  },
  summaryLabel: {
    color: colors.muted,
    fontSize: font.tiny,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  summaryValue: {
    color: colors.text,
    fontSize: font.body,
    fontWeight: "900",
    marginTop: 2,
  },
  rowCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingVertical: spacing.md,
  },
  rowIcon: {
    width: 38,
    height: 38,
    borderRadius: radius.sm,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(56, 189, 248, 0.12)",
  },
  rowTitle: {
    color: colors.text,
    fontSize: font.small,
    fontWeight: "800",
  },
  rowMeta: {
    color: colors.faint,
    fontSize: font.tiny,
    marginTop: 2,
  },
  rowValue: {
    color: colors.text,
    fontSize: font.small,
    fontWeight: "900",
  },
  supplierCard: {
    paddingVertical: spacing.md,
    gap: spacing.xs,
  },
  supplierHead: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  supplierFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: spacing.sm,
  },
  supplierBalance: {
    fontSize: font.heading,
    fontWeight: "900",
    marginTop: 2,
  },
  smallIcon: {
    width: 32,
    height: 32,
    borderRadius: radius.sm,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.border,
  },
  twoColumn: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  emptyText: {
    color: colors.faint,
    fontSize: font.small,
    paddingVertical: spacing.sm,
  },
  lineRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.surfaceAlt,
  },
});
