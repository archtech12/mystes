import { Ionicons } from "@expo/vector-icons";
import React, { useEffect, useMemo, useState } from "react";
import { Alert, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Badge, Button, Card, Field, SectionTitle } from "../../ui/components";
import { colors, font, radius, spacing } from "../../ui/theme";
import {
  adjustStock,
  createProduct,
  deleteProduct,
  getProduct,
  getProductUnits,
  listMovements,
  LocalCategory,
  LocalMovement,
  LocalProduct,
  LocalProductUnit,
  LocalUnit,
  saveProductUnit,
  setProductActive,
  updateProduct,
} from "../db";
import { feedbackPop, feedbackSuccess, feedbackWarning } from "../../feedback";
import { formatDateTime, money, parseNumber, qty } from "../format";
import { ChoiceField, Divider, InfoRow, ModalScreen, ToggleRow } from "../kit";

type Props = {
  visible: boolean;
  product: LocalProduct | null;
  categories: LocalCategory[];
  units: LocalUnit[];
  onClose: () => void;
  onSaved: () => void;
};

type UnitDraft = {
  factor: string;
  purchasePrice: string;
  retailPrice: string;
  wholesalePrice: string;
  barcode: string;
  isSale: boolean;
  isPurchase: boolean;
  defaultSale: boolean;
  defaultPurchase: boolean;
  active: boolean;
};

function draftFromUnit(unit: LocalProductUnit): UnitDraft {
  return {
    factor: String(unit.base_quantity_per_unit),
    purchasePrice: unit.purchase_price == null ? "" : String(unit.purchase_price),
    retailPrice: unit.selling_price == null ? "" : String(unit.selling_price),
    wholesalePrice: unit.wholesale_price == null ? "" : String(unit.wholesale_price),
    barcode: unit.barcode ?? "",
    isSale: unit.is_sales_unit,
    isPurchase: unit.is_purchase_unit,
    defaultSale: unit.is_default_sale,
    defaultPurchase: unit.is_default_purchase,
    active: unit.is_active,
  };
}

export function ProductEditor({ visible, product, categories, units, onClose, onSaved }: Props) {
  const [working, setWorking] = useState<LocalProduct | null>(product);
  const [sku, setSku] = useState("");
  const [barcode, setBarcode] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [unitCode, setUnitCode] = useState("PCS");
  const [cost, setCost] = useState("");
  const [retail, setRetail] = useState("");
  const [retailMargin, setRetailMargin] = useState("");
  const [wholesale, setWholesale] = useState("");
  const [wholesaleMargin, setWholesaleMargin] = useState("");
  const [reorder, setReorder] = useState("5");
  const [opening, setOpening] = useState("0");
  const [packaging, setPackaging] = useState<LocalProductUnit[]>([]);
  const [drafts, setDrafts] = useState<Record<number, UnitDraft>>({});
  const [newUnitCode, setNewUnitCode] = useState("");
  const [newFactor, setNewFactor] = useState("");
  const [newPurchase, setNewPurchase] = useState("");
  const [newRetail, setNewRetail] = useState("");
  const [newWholesale, setNewWholesale] = useState("");
  const [newBarcode, setNewBarcode] = useState("");
  const [newIsSale, setNewIsSale] = useState(true);
  const [newIsPurchase, setNewIsPurchase] = useState(true);
  const [newDefaultSale, setNewDefaultSale] = useState(false);
  const [newDefaultPurchase, setNewDefaultPurchase] = useState(false);
  const [adjust, setAdjust] = useState("");
  const [reason, setReason] = useState("Manual adjustment");
  const [movements, setMovements] = useState<LocalMovement[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const isEdit = Boolean(working);

  const resetForm = (row: LocalProduct | null) => {
    setWorking(row);
    setSku(row?.sku ?? "");
    setBarcode(row?.barcode ?? "");
    setName(row?.name ?? "");
    setDescription(row?.description ?? "");
    setCategoryId(row?.category_id ? String(row.category_id) : "");
    setUnitCode(row?.unit ?? "PCS");
    const costValue = row ? Number(row.cost_price) : 0;
    const retailValue = row ? Number(row.selling_price) : 0;
    const wholesaleValue = row ? Number(row.wholesale_price) : 0;
    setCost(row ? String(row.cost_price) : "");
    setRetail(row ? String(row.selling_price) : "");
    setWholesale(row ? String(row.wholesale_price) : "");
    setRetailMargin(
      costValue > 0 ? String(Number((((retailValue - costValue) / costValue) * 100).toFixed(1))) : "",
    );
    setWholesaleMargin(
      costValue > 0 && wholesaleValue > 0
        ? String(Number((((wholesaleValue - costValue) / costValue) * 100).toFixed(1)))
        : "",
    );
    setReorder(row ? String(row.reorder_level) : "5");
    setOpening("0");
    setAdjust("");
    setReason("Manual adjustment");
    setError(null);
    setNotice(null);
  };

  useEffect(() => {
    if (!visible) return;
    resetForm(product);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, product?.id]);

  const loadPackaging = async (productId: number) => {
    const [rows, history] = await Promise.all([
      getProductUnits(productId),
      listMovements(productId, 8),
    ]);
    setPackaging(rows);
    setMovements(history);
    const nextDrafts: Record<number, UnitDraft> = {};
    for (const unit of rows) nextDrafts[unit.id] = draftFromUnit(unit);
    setDrafts(nextDrafts);
  };

  useEffect(() => {
    if (!working) {
      setPackaging([]);
      setDrafts({});
      setMovements([]);
      return;
    }
    void loadPackaging(working.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [working?.id]);

  const numCost = parseNumber(cost);
  const numRetail = parseNumber(retail);
  const numWholesale = parseNumber(wholesale);
  const profit = numRetail - numCost;
  const margin = numRetail > 0 ? ((profit / numRetail) * 100).toFixed(1) : "0.0";

  const categoryOptions = useMemo(
    () => [
      { label: "Uncategorized", value: "" },
      ...categories.map((category) => ({ label: category.name, value: String(category.id) })),
    ],
    [categories],
  );
  const unitOptions = useMemo(
    () => units.map((unit) => ({ label: `${unit.name} (${unit.code})`, value: unit.code })),
    [units],
  );
  const packagingOptions = useMemo(
    () =>
      units
        .filter((unit) => !packaging.some((row) => row.unit_code === unit.code))
        .map((unit) => ({ label: `${unit.name} (${unit.code})`, value: unit.code })),
    [units, packaging],
  );

  const changeCost = (value: string) => {
    setCost(value);
    const nextCost = parseNumber(value);
    if (nextCost <= 0) return;
    if (retailMargin !== "") {
      setRetail(String(Number((nextCost * (1 + parseNumber(retailMargin) / 100)).toFixed(2))));
    } else if (numRetail > 0) {
      setRetailMargin(String(Number((((numRetail - nextCost) / nextCost) * 100).toFixed(1))));
    }
    if (wholesaleMargin !== "") {
      setWholesale(
        String(Number((nextCost * (1 + parseNumber(wholesaleMargin) / 100)).toFixed(2))),
      );
    } else if (numWholesale > 0) {
      setWholesaleMargin(
        String(Number((((numWholesale - nextCost) / nextCost) * 100).toFixed(1))),
      );
    }
  };

  const changeRetailMargin = (value: string) => {
    setRetailMargin(value);
    if (value === "" || cost === "") return;
    setRetail(String(Number((numCost * (1 + parseNumber(value) / 100)).toFixed(2))));
  };

  const changeRetail = (value: string) => {
    setRetail(value);
    if (numCost > 0) {
      setRetailMargin(String(Number(((((parseNumber(value) - numCost) / numCost) * 100).toFixed(1)))));
    }
  };

  const changeWholesaleMargin = (value: string) => {
    setWholesaleMargin(value);
    if (value === "" || cost === "") return;
    setWholesale(String(Number((numCost * (1 + parseNumber(value) / 100)).toFixed(2))));
  };

  const changeWholesale = (value: string) => {
    setWholesale(value);
    if (numCost > 0) {
      setWholesaleMargin(
        String(Number(((((parseNumber(value) - numCost) / numCost) * 100).toFixed(1)))),
      );
    }
  };

  const save = async () => {
    if (!sku.trim() || !name.trim()) {
      setError("SKU and product name are required.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const payload = {
        sku,
        barcode,
        name,
        description,
        categoryId: categoryId ? Number(categoryId) : null,
        unit: unitCode,
        costPrice: numCost,
        sellingPrice: numRetail,
        wholesalePrice: numWholesale,
        reorderLevel: parseNumber(reorder),
      };
      if (!working) {
        const id = await createProduct({ ...payload, openingQuantity: parseNumber(opening) });
        const created = await getProduct(id);
        feedbackSuccess();
        onSaved();
        if (created) {
          resetForm(created);
          setNotice("Product saved. Add cartons, packs, and unit prices below.");
        }
      } else {
        await updateProduct(working.id, payload);
        const refreshed = await getProduct(working.id);
        if (refreshed) setWorking(refreshed);
        feedbackSuccess();
        onSaved();
        setNotice("Product updated.");
      }
    } catch (err) {
      feedbackWarning();
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const updateDraft = (id: number, patch: Partial<UnitDraft>) => {
    setDrafts((prev) => ({ ...prev, [id]: { ...prev[id], ...patch } }));
  };

  const saveUnitRow = async (unit: LocalProductUnit) => {
    if (!working) return;
    const draft = drafts[unit.id];
    if (!draft) return;
    setBusy(true);
    setError(null);
    try {
      await saveProductUnit(working.id, {
        unitCode: unit.unit_code,
        baseQuantityPerUnit: parseNumber(draft.factor) || 1,
        purchasePrice: draft.purchasePrice === "" ? null : parseNumber(draft.purchasePrice),
        sellingPrice: draft.retailPrice === "" ? null : parseNumber(draft.retailPrice),
        wholesalePrice:
          draft.wholesalePrice === "" ? null : parseNumber(draft.wholesalePrice),
        barcode: draft.barcode,
        isSalesUnit: draft.isSale,
        isPurchaseUnit: draft.isPurchase,
        isDefaultSale: draft.defaultSale,
        isDefaultPurchase: draft.defaultPurchase,
        isActive: draft.active,
      });
      await loadPackaging(working.id);
      onSaved();
      setNotice(`Updated ${unit.unit_name}.`);
      feedbackPop();
    } catch (err) {
      feedbackWarning();
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const addUnit = async () => {
    if (!working) return;
    if (!newUnitCode || parseNumber(newFactor) <= 0) {
      setError("Choose a unit and enter a conversion factor above zero.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await saveProductUnit(working.id, {
        unitCode: newUnitCode,
        baseQuantityPerUnit: parseNumber(newFactor),
        purchasePrice: newPurchase === "" ? null : parseNumber(newPurchase),
        sellingPrice: newRetail === "" ? null : parseNumber(newRetail),
        wholesalePrice: newWholesale === "" ? null : parseNumber(newWholesale),
        barcode: newBarcode,
        isSalesUnit: newIsSale,
        isPurchaseUnit: newIsPurchase,
        isDefaultSale: newDefaultSale,
        isDefaultPurchase: newDefaultPurchase,
      });
      await loadPackaging(working.id);
      onSaved();
      setNewUnitCode("");
      setNewFactor("");
      setNewPurchase("");
      setNewRetail("");
      setNewWholesale("");
      setNewBarcode("");
      setNewDefaultSale(false);
      setNewDefaultPurchase(false);
      setNotice("Packaging unit added.");
      feedbackPop();
    } catch (err) {
      feedbackWarning();
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const applyAdjustment = async () => {
    if (!working) return;
    const delta = parseNumber(adjust);
    if (!delta) {
      setError("Enter a positive or negative adjustment quantity.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await adjustStock(working.id, delta, reason.trim() || "Manual adjustment");
      const refreshed = await getProduct(working.id);
      if (refreshed) setWorking(refreshed);
      await loadPackaging(working.id);
      setAdjust("");
      onSaved();
      setNotice("Stock updated.");
      feedbackPop();
    } catch (err) {
      feedbackWarning();
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const confirmRemove = () => {
    if (!working) return;
    Alert.alert(
      "Remove product",
      `Remove ${working.name}? Products with sales history are archived instead of deleted.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Remove",
          style: "destructive",
          onPress: async () => {
            try {
              await deleteProduct(working.id);
              onSaved();
              onClose();
            } catch (err) {
              Alert.alert("Remove product", (err as Error).message);
            }
          },
        },
      ],
    );
  };

  const toggleActive = async () => {
    if (!working) return;
    try {
      await setProductActive(working.id, !working.is_active);
      const refreshed = await getProduct(working.id);
      if (refreshed) setWorking(refreshed);
      onSaved();
    } catch (err) {
      Alert.alert("Product status", (err as Error).message);
    }
  };

  const baseUnit = packaging.find((row) => Number(row.base_quantity_per_unit) === 1);

  return (
    <ModalScreen
      visible={visible}
      title={isEdit ? `Edit ${working?.name}` : "New product"}
      subtitle={
        isEdit
          ? `${working?.sku} · ${qty(working?.quantity ?? 0)} ${working?.unit} in stock`
          : "Create a stock item with full pricing and packaging"
      }
      onClose={onClose}
      footer={
        <>
          <Button label="Cancel" variant="secondary" onPress={onClose} style={{ flex: 1 }} />
          <Button
            label={isEdit ? "Save changes" : "Add product"}
            icon="checkmark"
            onPress={save}
            loading={busy}
            style={{ flex: 1.4 }}
          />
        </>
      }
    >
      {error ? (
        <View style={styles.bannerError}>
          <Ionicons name="alert-circle" size={15} color={colors.danger} />
          <Text style={styles.bannerErrorText}>{error}</Text>
        </View>
      ) : null}
      {notice ? (
        <View style={styles.bannerOk}>
          <Ionicons name="checkmark-circle" size={15} color={colors.primary} />
          <Text style={styles.bannerOkText}>{notice}</Text>
        </View>
      ) : null}

      <Card>
        <SectionTitle title="Product identification" />
        <View style={styles.twoColumn}>
          <Field
            label="SKU / item code"
            placeholder="e.g. MILK-500"
            value={sku}
            onChangeText={setSku}
            autoCapitalize="characters"
            autoCorrect={false}
            style={{ flex: 1 }}
          />
          <Field
            label="Barcode"
            placeholder="Optional"
            value={barcode}
            onChangeText={setBarcode}
            autoCapitalize="none"
            autoCorrect={false}
            style={{ flex: 1 }}
          />
        </View>
        <Field
          label="Product name"
          placeholder="e.g. Bottled water 75cl"
          value={name}
          onChangeText={setName}
          autoCapitalize="words"
        />
        <ChoiceField
          label="Category"
          value={categoryId}
          options={categoryOptions}
          onSelect={setCategoryId}
        />
        <ChoiceField
          label="Base stock unit"
          value={unitCode}
          options={unitOptions}
          onSelect={setUnitCode}
          disabled={isEdit}
          hint={
            isEdit
              ? "The base unit is locked to protect stock history."
              : "Inventory is always stored in this base unit."
          }
        />
        <Field
          label="Description"
          placeholder="Package details, shelf location, notes…"
          value={description}
          onChangeText={setDescription}
          multiline
        />
      </Card>

      <Card>
        <SectionTitle title={`Base unit pricing (${unitCode})`} />
        <View style={styles.twoColumn}>
          <Field
            label="Cost price"
            placeholder="0.00"
            value={cost}
            onChangeText={changeCost}
            keyboardType="decimal-pad"
            style={{ flex: 1 }}
          />
          <Field
            label="Retail margin %"
            placeholder="e.g. 10"
            value={retailMargin}
            onChangeText={changeRetailMargin}
            keyboardType="decimal-pad"
            style={{ flex: 1 }}
          />
        </View>
        <Field
          label="Retail price"
          placeholder="0.00"
          value={retail}
          onChangeText={changeRetail}
          keyboardType="decimal-pad"
        />
        <View style={styles.twoColumn}>
          <Field
            label="Wholesale margin %"
            placeholder="Optional"
            value={wholesaleMargin}
            onChangeText={changeWholesaleMargin}
            keyboardType="decimal-pad"
            style={{ flex: 1 }}
          />
          <Field
            label="Wholesale price"
            placeholder="Optional"
            value={wholesale}
            onChangeText={changeWholesale}
            keyboardType="decimal-pad"
            style={{ flex: 1 }}
          />
        </View>
        <View style={styles.marginRow}>
          <Text style={styles.marginLabel}>Gross margin per base unit</Text>
          <Text style={[styles.marginValue, profit < 0 && { color: colors.danger }]}>
            {money(profit)} ({margin}%)
          </Text>
        </View>
      </Card>

      <Card>
        <SectionTitle title="Inventory tracking" />
        <View style={styles.twoColumn}>
          {isEdit ? (
            <View style={[styles.balanceBox, { flex: 1 }]}>
              <Text style={styles.balanceLabel}>Current balance</Text>
              <Text style={styles.balanceValue}>
                {qty(working?.quantity ?? 0)} {unitCode}
              </Text>
            </View>
          ) : (
            <Field
              label={`Opening stock (${unitCode})`}
              placeholder="0"
              value={opening}
              onChangeText={setOpening}
              keyboardType="decimal-pad"
              style={{ flex: 1 }}
            />
          )}
          <Field
            label={`Reorder level (${unitCode})`}
            placeholder="5"
            value={reorder}
            onChangeText={setReorder}
            keyboardType="decimal-pad"
            style={{ flex: 1 }}
          />
        </View>

        {isEdit ? (
          <>
            <Divider />
            <Text style={styles.subLabel}>Adjust stock</Text>
            <View style={styles.twoColumn}>
              <Field
                label="Change (+ or -)"
                placeholder="e.g. 12 or -3"
                value={adjust}
                onChangeText={setAdjust}
                keyboardType="numbers-and-punctuation"
                style={{ flex: 1 }}
              />
              <Field
                label="Reason"
                placeholder="Stock count, damage…"
                value={reason}
                onChangeText={setReason}
                style={{ flex: 1.4 }}
              />
            </View>
            <Button
              label="Apply stock adjustment"
              icon="swap-vertical"
              variant="secondary"
              size="sm"
              onPress={applyAdjustment}
              loading={busy}
            />
          </>
        ) : null}
      </Card>

      {isEdit ? (
        <Card>
          <SectionTitle
            title="Packaging & selling units"
            right={<Badge label={`Base: ${unitCode}`} tone="info" />}
          />
          <Text style={styles.helper}>
            Set conversion factors, unit-specific prices, and the default POS selling unit.
          </Text>

          {packaging.map((unit) => {
            const draft = drafts[unit.id];
            if (!draft) return null;
            const isBase = Number(unit.base_quantity_per_unit) === 1;
            return (
              <View key={unit.id} style={styles.unitCard}>
                <View style={styles.unitHead}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.unitName}>
                      {unit.unit_name} ({unit.unit_code})
                    </Text>
                    <Text style={styles.unitFactor}>
                      1 {unit.unit_code} = {draft.factor || "?"} {unitCode}
                    </Text>
                  </View>
                  {draft.defaultSale ? <Badge label="POS" tone="success" /> : null}
                  {draft.defaultPurchase ? <Badge label="GRN" tone="info" /> : null}
                </View>
                <View style={styles.unitFieldRow}>
                  <Field
                    label={`Factor (${unitCode})`}
                    value={draft.factor}
                    editable={!isBase}
                    onChangeText={(value) => updateDraft(unit.id, { factor: value })}
                    keyboardType="decimal-pad"
                    style={{ flex: 1 }}
                  />
                  <Field
                    label="Purchase"
                    value={draft.purchasePrice}
                    onChangeText={(value) => updateDraft(unit.id, { purchasePrice: value })}
                    keyboardType="decimal-pad"
                    style={{ flex: 1 }}
                  />
                </View>
                <View style={styles.unitFieldRow}>
                  <Field
                    label="Retail"
                    value={draft.retailPrice}
                    onChangeText={(value) => updateDraft(unit.id, { retailPrice: value })}
                    keyboardType="decimal-pad"
                    style={{ flex: 1 }}
                  />
                  <Field
                    label="Wholesale"
                    value={draft.wholesalePrice}
                    onChangeText={(value) => updateDraft(unit.id, { wholesalePrice: value })}
                    keyboardType="decimal-pad"
                    style={{ flex: 1 }}
                  />
                </View>
                <Field
                  label="Package barcode"
                  value={draft.barcode}
                  onChangeText={(value) => updateDraft(unit.id, { barcode: value })}
                  autoCapitalize="none"
                  autoCorrect={false}
                />
                <View style={styles.toggleWrap}>
                  <ToggleRow
                    label="Permit sale"
                    value={draft.isSale}
                    onChange={(value) =>
                      updateDraft(unit.id, {
                        isSale: value,
                        defaultSale: value ? draft.defaultSale : false,
                      })
                    }
                  />
                  <ToggleRow
                    label="Permit purchase"
                    value={draft.isPurchase}
                    onChange={(value) =>
                      updateDraft(unit.id, {
                        isPurchase: value,
                        defaultPurchase: value ? draft.defaultPurchase : false,
                      })
                    }
                  />
                  <ToggleRow
                    label="Default selling unit"
                    value={draft.defaultSale}
                    onChange={(value) =>
                      updateDraft(unit.id, { defaultSale: value, isSale: value || draft.isSale })
                    }
                  />
                  <ToggleRow
                    label="Default purchase unit"
                    value={draft.defaultPurchase}
                    onChange={(value) =>
                      updateDraft(unit.id, {
                        defaultPurchase: value,
                        isPurchase: value || draft.isPurchase,
                      })
                    }
                  />
                  {!isBase ? (
                    <ToggleRow
                      label="Active"
                      value={draft.active}
                      onChange={(value) => updateDraft(unit.id, { active: value })}
                    />
                  ) : null}
                </View>
                <Button
                  label={`Save ${unit.unit_code} unit`}
                  size="sm"
                  variant="secondary"
                  onPress={() => saveUnitRow(unit)}
                  loading={busy}
                />
              </View>
            );
          })}

          <Divider />
          <Text style={styles.subLabel}>Add packaging / alternate unit</Text>
          {baseUnit ? (
            <Text style={styles.helper}>
              1 carton = factor × {qty(baseUnit.base_quantity_per_unit)} {unitCode}. Enter how many{" "}
              {unitCode} are in the new unit.
            </Text>
          ) : null}
          <ChoiceField
            label="Unit"
            value={newUnitCode}
            options={packagingOptions}
            onSelect={setNewUnitCode}
            placeholder="Select unit (e.g. Carton)"
          />
          <View style={styles.twoColumn}>
            <Field
              label={`Quantity in ${unitCode}`}
              placeholder="e.g. 24"
              value={newFactor}
              onChangeText={setNewFactor}
              keyboardType="decimal-pad"
              style={{ flex: 1 }}
            />
            <Field
              label="Package barcode"
              placeholder="Optional"
              value={newBarcode}
              onChangeText={setNewBarcode}
              autoCapitalize="none"
              autoCorrect={false}
              style={{ flex: 1 }}
            />
          </View>
          <View style={styles.twoColumn}>
            <Field
              label="Purchase price"
              placeholder="Optional"
              value={newPurchase}
              onChangeText={setNewPurchase}
              keyboardType="decimal-pad"
              style={{ flex: 1 }}
            />
            <Field
              label="Retail price"
              placeholder="Optional"
              value={newRetail}
              onChangeText={setNewRetail}
              keyboardType="decimal-pad"
              style={{ flex: 1 }}
            />
          </View>
          <Field
            label="Wholesale price"
            placeholder="Optional"
            value={newWholesale}
            onChangeText={setNewWholesale}
            keyboardType="decimal-pad"
          />
          <View style={styles.toggleWrap}>
            <ToggleRow label="Sellable" value={newIsSale} onChange={setNewIsSale} />
            <ToggleRow label="Purchasable" value={newIsPurchase} onChange={setNewIsPurchase} />
            <ToggleRow
              label="Default POS selling unit"
              value={newDefaultSale}
              onChange={(value) => {
                setNewDefaultSale(value);
                if (value) setNewIsSale(true);
              }}
            />
            <ToggleRow
              label="Default purchase unit"
              value={newDefaultPurchase}
              onChange={(value) => {
                setNewDefaultPurchase(value);
                if (value) setNewIsPurchase(true);
              }}
            />
          </View>
          <Button
            label="Add unit level"
            icon="add"
            variant="secondary"
            size="sm"
            onPress={addUnit}
            loading={busy}
            disabled={!newUnitCode || parseNumber(newFactor) <= 0}
          />
        </Card>
      ) : null}

      {isEdit ? (
        <Card>
          <SectionTitle
            title="Recent stock movements"
            right={
              <TouchableOpacity onPress={() => void loadPackaging(working!.id)}>
                <Text style={styles.linkText}>Refresh</Text>
              </TouchableOpacity>
            }
          />
          {movements.length === 0 ? (
            <Text style={styles.helper}>No stock movements recorded yet.</Text>
          ) : (
            movements.map((movement) => (
              <View key={movement.id} style={styles.movementRow}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.movementType}>{movement.movement_type}</Text>
                  <Text style={styles.movementMeta} numberOfLines={1}>
                    {formatDateTime(movement.created_at)}
                    {movement.notes ? ` · ${movement.notes}` : ""}
                  </Text>
                </View>
                <Text
                  style={[
                    styles.movementDelta,
                    { color: movement.quantity_delta >= 0 ? colors.primary : colors.danger },
                  ]}
                >
                  {movement.quantity_delta > 0 ? "+" : ""}
                  {qty(movement.quantity_delta)}
                </Text>
              </View>
            ))
          )}
          <Divider />
          <InfoRow label="Created" value={formatDateTime(working?.created_at)} />
          <InfoRow label="Status" value={working?.is_active ? "Active" : "Archived"} />
          <View style={styles.dangerRow}>
            <Button
              label={working?.is_active ? "Archive" : "Restore"}
              variant="secondary"
              size="sm"
              onPress={toggleActive}
              style={{ flex: 1 }}
            />
            <Button
              label="Delete"
              variant="danger"
              size="sm"
              onPress={confirmRemove}
              style={{ flex: 1 }}
            />
          </View>
        </Card>
      ) : null}
    </ModalScreen>
  );
}

const styles = StyleSheet.create({
  bannerError: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    backgroundColor: "rgba(244, 63, 94, 0.12)",
    borderWidth: 1,
    borderColor: "rgba(244, 63, 94, 0.3)",
    borderRadius: radius.md,
    padding: spacing.sm,
  },
  bannerErrorText: {
    color: colors.danger,
    fontSize: font.small,
    flex: 1,
  },
  bannerOk: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    backgroundColor: "rgba(16, 185, 129, 0.12)",
    borderWidth: 1,
    borderColor: "rgba(16, 185, 129, 0.3)",
    borderRadius: radius.md,
    padding: spacing.sm,
  },
  bannerOkText: {
    color: colors.primary,
    fontSize: font.small,
    flex: 1,
  },
  twoColumn: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  marginRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.md,
    padding: spacing.sm + 2,
    marginTop: spacing.xs,
  },
  marginLabel: {
    color: colors.muted,
    fontSize: font.small,
  },
  marginValue: {
    color: colors.primary,
    fontSize: font.small,
    fontWeight: "900",
  },
  balanceBox: {
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    marginBottom: spacing.sm + 2,
    justifyContent: "center",
  },
  balanceLabel: {
    color: colors.muted,
    fontSize: font.tiny,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  balanceValue: {
    color: colors.text,
    fontSize: font.heading,
    fontWeight: "900",
    marginTop: 2,
  },
  subLabel: {
    color: colors.text,
    fontSize: font.small,
    fontWeight: "800",
    marginBottom: spacing.sm,
  },
  helper: {
    color: colors.faint,
    fontSize: font.tiny,
    lineHeight: 16,
    marginBottom: spacing.sm,
  },
  unitCard: {
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    marginBottom: spacing.sm,
    gap: spacing.xs,
  },
  unitHead: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    marginBottom: spacing.xs,
  },
  unitName: {
    color: colors.text,
    fontSize: font.small,
    fontWeight: "800",
  },
  unitFactor: {
    color: colors.primary,
    fontSize: font.tiny,
    marginTop: 1,
    fontWeight: "700",
  },
  unitFieldRow: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  toggleWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    columnGap: spacing.lg,
  },
  linkText: {
    color: colors.primary,
    fontSize: font.small,
    fontWeight: "700",
  },
  movementRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.surfaceAlt,
  },
  movementType: {
    color: colors.text,
    fontSize: font.small,
    fontWeight: "700",
  },
  movementMeta: {
    color: colors.faint,
    fontSize: font.tiny,
    marginTop: 1,
  },
  movementDelta: {
    fontSize: font.body,
    fontWeight: "900",
  },
  dangerRow: {
    flexDirection: "row",
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
});
