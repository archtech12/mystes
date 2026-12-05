import { Ionicons } from "@expo/vector-icons";
import React, { useEffect, useMemo, useState } from "react";
import {
  Alert,
  FlatList,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { Badge, Button, Card, EmptyState, Field, SectionTitle } from "../../ui/components";
import { colors, font, radius, spacing } from "../../ui/theme";
import {
  deleteCategory,
  deleteUnit,
  listCategories,
  listMovements,
  listProducts,
  listUnits,
  LocalCategory,
  LocalMovement,
  LocalProduct,
  LocalUnit,
  saveCategory,
  saveUnit,
  setProductActive,
} from "../db";
import { feedbackPop, feedbackSuccess, feedbackWarning } from "../../feedback";
import { formatDateTime, money, qty } from "../format";
import { ChoiceField, Divider, ModalScreen, ScreenTabs, ToggleRow } from "../kit";
import { ProductEditor } from "./ProductEditor";

type Props = {
  version: number;
  onChanged: () => void;
};

type SubTab = "products" | "categories" | "units" | "movements";

const SUB_TABS: { id: SubTab; label: string }[] = [
  { id: "products", label: "Products" },
  { id: "categories", label: "Categories" },
  { id: "units", label: "Units" },
  { id: "movements", label: "Stock history" },
];

export function InventoryScreen({ version, onChanged }: Props) {
  const [sub, setSub] = useState<SubTab>("products");
  const [products, setProducts] = useState<LocalProduct[]>([]);
  const [categories, setCategories] = useState<LocalCategory[]>([]);
  const [units, setUnits] = useState<LocalUnit[]>([]);
  const [movements, setMovements] = useState<LocalMovement[]>([]);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [includeInactive, setIncludeInactive] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<LocalProduct | null>(null);

  const [categoryModal, setCategoryModal] = useState(false);
  const [categoryRow, setCategoryRow] = useState<LocalCategory | null>(null);
  const [categoryName, setCategoryName] = useState("");
  const [categoryDescription, setCategoryDescription] = useState("");

  const [unitModal, setUnitModal] = useState(false);
  const [unitRow, setUnitRow] = useState<LocalUnit | null>(null);
  const [unitCode, setUnitCode] = useState("");
  const [unitName, setUnitName] = useState("");
  const [unitFractional, setUnitFractional] = useState(false);
  const [busy, setBusy] = useState(false);

  const refresh = async () => {
    const [productRows, categoryRows, unitRows, movementRows] = await Promise.all([
      listProducts("", { includeInactive: true }),
      listCategories(),
      listUnits(),
      listMovements(undefined, 150),
    ]);
    setProducts(productRows);
    setCategories(categoryRows);
    setUnits(unitRows);
    setMovements(movementRows);
  };

  useEffect(() => {
    void refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return products.filter((product) => {
      if (!includeInactive && !product.is_active) return false;
      if (categoryFilter && String(product.category_id ?? "") !== categoryFilter) return false;
      if (!term) return true;
      return (
        product.name.toLowerCase().includes(term) ||
        product.sku.toLowerCase().includes(term) ||
        (product.barcode ?? "").toLowerCase().includes(term)
      );
    });
  }, [products, search, categoryFilter, includeInactive]);

  const openNew = () => {
    setEditing(null);
    setEditorOpen(true);
  };

  const openEdit = (product: LocalProduct) => {
    setEditing(product);
    setEditorOpen(true);
  };

  const toggleActive = (product: LocalProduct) => {
    const archiving = product.is_active;
    Alert.alert(
      archiving ? "Archive product" : "Restore product",
      archiving
        ? `${product.name} will be hidden from selling and stock lists. Its history stays intact.`
        : `${product.name} will return to selling and stock lists.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: archiving ? "Archive" : "Restore",
          style: archiving ? "destructive" : "default",
          onPress: async () => {
            try {
              await setProductActive(product.id, !archiving);
              await refresh();
              onChanged();
              feedbackSuccess();
            } catch (error) {
              feedbackWarning();
              Alert.alert("Product", (error as Error).message);
            }
          },
        },
      ],
    );
  };

  const openCategory = (row: LocalCategory | null) => {
    setCategoryRow(row);
    setCategoryName(row?.name ?? "");
    setCategoryDescription(row?.description ?? "");
    setCategoryModal(true);
  };

  const submitCategory = async () => {
    setBusy(true);
    try {
      await saveCategory({
        id: categoryRow?.id,
        name: categoryName,
        description: categoryDescription,
      });
      await refresh();
      setCategoryModal(false);
      feedbackSuccess();
      onChanged();
    } catch (error) {
      feedbackWarning();
      Alert.alert("Category", (error as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const removeCategory = (row: LocalCategory) => {
    Alert.alert("Delete category", `Delete ${row.name}?`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          try {
            await deleteCategory(row.id);
            await refresh();
            onChanged();
          } catch (error) {
            Alert.alert("Delete category", (error as Error).message);
          }
        },
      },
    ]);
  };

  const openUnit = (row: LocalUnit | null) => {
    setUnitRow(row);
    setUnitCode(row?.code ?? "");
    setUnitName(row?.name ?? "");
    setUnitFractional(row?.allows_fractional ?? false);
    setUnitModal(true);
  };

  const submitUnit = async () => {
    setBusy(true);
    try {
      await saveUnit({
        id: unitRow?.id,
        code: unitCode,
        name: unitName,
        allowsFractional: unitFractional,
      });
      await refresh();
      setUnitModal(false);
      feedbackSuccess();
      onChanged();
    } catch (error) {
      feedbackWarning();
      Alert.alert("Unit", (error as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const removeUnit = (row: LocalUnit) => {
    Alert.alert("Delete unit", `Delete ${row.name}?`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          try {
            await deleteUnit(row.id);
            await refresh();
            onChanged();
          } catch (error) {
            Alert.alert("Delete unit", (error as Error).message);
          }
        },
      },
    ]);
  };

  const categoryOptions = useMemo(
    () => [
      { label: "All categories", value: "" },
      ...categories.map((category) => ({ label: category.name, value: String(category.id) })),
    ],
    [categories],
  );

  const activeCount = products.filter((product) => product.is_active).length;
  const lowCount = products.filter(
    (product) => product.is_active && product.quantity <= product.reorder_level,
  ).length;
  const costValue = products
    .filter((product) => product.is_active)
    .reduce((sum, product) => sum + product.quantity * product.cost_price, 0);

  return (
    <View style={{ flex: 1 }}>
      <ScreenTabs tabs={SUB_TABS} active={sub} onSelect={setSub} />

      {sub === "products" ? (
        <>
          <View style={styles.summaryRow}>
            <SummaryPill label="Active" value={String(activeCount)} />
            <SummaryPill label="Low" value={String(lowCount)} tone="warning" />
            <SummaryPill label="Stock value" value={money(costValue)} tone="sky" />
          </View>
          <View style={styles.searchRow}>
            <Field
              icon="search"
              placeholder="Search name, SKU, or barcode"
              value={search}
              onChangeText={setSearch}
              style={{ flex: 1, marginBottom: 0 }}
              autoCorrect={false}
            />
            <Button label="Add" icon="add" size="sm" onPress={openNew} />
          </View>
          <View style={styles.filterRow}>
            <View style={{ flex: 1 }}>
              <ChoiceField
                value={categoryFilter}
                options={categoryOptions}
                onSelect={setCategoryFilter}
              />
            </View>
            <TouchableOpacity
              onPress={() => setIncludeInactive((value) => !value)}
              style={[styles.filterToggle, includeInactive && styles.filterToggleOn]}
            >
              <Ionicons
                name={includeInactive ? "checkbox" : "square-outline"}
                size={15}
                color={includeInactive ? colors.primary : colors.faint}
              />
              <Text
                style={[styles.filterToggleText, includeInactive && { color: colors.primary }]}
              >
                Archived
              </Text>
            </TouchableOpacity>
          </View>

          <FlatList
            data={filtered}
            keyExtractor={(item) => String(item.id)}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ paddingBottom: spacing.xxl }}
            ListEmptyComponent={
              <EmptyState
                icon="cube-outline"
                title={search || categoryFilter ? "No matching products" : "No products yet"}
                message={
                  search || categoryFilter
                    ? "Try a different search or category."
                    : "Add your first product with full pricing, units, and stock."
                }
                actionLabel="Add a product"
                onAction={openNew}
              />
            }
            renderItem={({ item }) => {
              const outOfStock = item.quantity <= 0;
              const low = item.quantity <= item.reorder_level;
              return (
                <TouchableOpacity onPress={() => openEdit(item)} accessibilityRole="button">
                  <View style={styles.productRow}>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <View style={styles.productNameRow}>
                        <Text style={styles.productName} numberOfLines={1}>
                          {item.name}
                        </Text>
                        {!item.is_active ? <Badge label="Archived" /> : null}
                        {outOfStock ? (
                          <Badge label="Out" tone="danger" />
                        ) : low ? (
                          <Badge label="Low" tone="warning" />
                        ) : null}
                      </View>
                      <Text style={styles.productMeta} numberOfLines={1}>
                        {item.sku}
                        {item.category_name ? ` · ${item.category_name}` : ""} · {qty(item.quantity)}{" "}
                        {item.unit}
                      </Text>
                      <View style={styles.priceRow}>
                        <Text style={styles.productPrice}>{money(item.selling_price)}</Text>
                        {item.wholesale_price > 0 ? (
                          <Text style={styles.wholesalePrice}>
                            WS {money(item.wholesale_price)}
                          </Text>
                        ) : null}
                        <Text style={styles.costPrice}>Cost {money(item.cost_price)}</Text>
                      </View>
                    </View>
                    <TouchableOpacity
                      style={styles.smallIcon}
                      onPress={() => toggleActive(item)}
                      accessibilityLabel={item.is_active ? `Archive ${item.name}` : `Restore ${item.name}`}
                    >
                      <Ionicons
                        name={item.is_active ? "archive-outline" : "refresh-outline"}
                        size={17}
                        color={item.is_active ? colors.muted : colors.primary}
                      />
                    </TouchableOpacity>
                    <Ionicons name="chevron-forward" size={17} color={colors.faint} />
                  </View>
                </TouchableOpacity>
              );
            }}
          />
        </>
      ) : null}

      {sub === "categories" ? (
        <ScrollView contentContainerStyle={styles.listScroll} showsVerticalScrollIndicator={false}>
          <Button label="Add category" icon="add" variant="secondary" onPress={() => openCategory(null)} />
          {categories.length === 0 ? (
            <EmptyState
              icon="pricetags-outline"
              title="No categories"
              message="Group products into categories for faster search and reporting."
            />
          ) : (
            categories.map((category) => {
              const count = products.filter((product) => product.category_id === category.id).length;
              return (
                <Card key={category.id} style={styles.simpleRow}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.simpleTitle}>{category.name}</Text>
                    <Text style={styles.simpleMeta} numberOfLines={1}>
                      {count} product{count === 1 ? "" : "s"}
                      {category.description ? ` · ${category.description}` : ""}
                    </Text>
                  </View>
                  <TouchableOpacity style={styles.smallIcon} onPress={() => openCategory(category)}>
                    <Ionicons name="create-outline" size={17} color={colors.muted} />
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.smallIcon} onPress={() => removeCategory(category)}>
                    <Ionicons name="trash-outline" size={17} color={colors.danger} />
                  </TouchableOpacity>
                </Card>
              );
            })
          )}
        </ScrollView>
      ) : null}

      {sub === "units" ? (
        <ScrollView contentContainerStyle={styles.listScroll} showsVerticalScrollIndicator={false}>
          <Button label="Add unit" icon="add" variant="secondary" onPress={() => openUnit(null)} />
          {units.length === 0 ? (
            <EmptyState
              icon="layers-outline"
              title="No units"
              message="Add measurement or packaging units such as cartons, kg, or litres."
            />
          ) : (
            units.map((unit) => (
              <Card key={unit.id} style={styles.simpleRow}>
                <View style={styles.unitBadge}>
                  <Text style={styles.unitBadgeText}>{unit.code}</Text>
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.simpleTitle}>{unit.name}</Text>
                  <Text style={styles.simpleMeta}>
                    {unit.allows_fractional ? "Allows fractions" : "Whole quantities only"}
                  </Text>
                </View>
                <TouchableOpacity style={styles.smallIcon} onPress={() => openUnit(unit)}>
                  <Ionicons name="create-outline" size={17} color={colors.muted} />
                </TouchableOpacity>
                <TouchableOpacity style={styles.smallIcon} onPress={() => removeUnit(unit)}>
                  <Ionicons name="trash-outline" size={17} color={colors.danger} />
                </TouchableOpacity>
              </Card>
            ))
          )}
        </ScrollView>
      ) : null}

      {sub === "movements" ? (
        <ScrollView contentContainerStyle={styles.listScroll} showsVerticalScrollIndicator={false}>
          {movements.length === 0 ? (
            <EmptyState
              icon="swap-vertical-outline"
              title="No stock movements"
              message="Opening stock, sales, purchases, and adjustments will be logged here."
            />
          ) : (
            movements.map((movement) => (
              <Card key={movement.id} style={styles.movementRow}>
                <View style={styles.movementIcon}>
                  <Ionicons
                    name={
                      movement.quantity_delta >= 0
                        ? "arrow-down-circle-outline"
                        : "arrow-up-circle-outline"
                    }
                    size={18}
                    color={movement.quantity_delta >= 0 ? colors.primary : colors.danger}
                  />
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.simpleTitle} numberOfLines={1}>
                    {movement.product_name ?? "Product"}
                  </Text>
                  <Text style={styles.simpleMeta} numberOfLines={1}>
                    {movement.movement_type} · {formatDateTime(movement.created_at)}
                  </Text>
                  {movement.notes ? (
                    <Text style={styles.simpleMeta} numberOfLines={1}>
                      {movement.notes}
                    </Text>
                  ) : null}
                </View>
                <View style={{ alignItems: "flex-end" }}>
                  <Text
                    style={[
                      styles.movementDelta,
                      { color: movement.quantity_delta >= 0 ? colors.primary : colors.danger },
                    ]}
                  >
                    {movement.quantity_delta > 0 ? "+" : ""}
                    {qty(movement.quantity_delta)}
                  </Text>
                  <Text style={styles.simpleMeta}>
                    {qty(movement.quantity_after)} left
                  </Text>
                </View>
              </Card>
            ))
          )}
        </ScrollView>
      ) : null}

      <ProductEditor
        visible={editorOpen}
        product={editing}
        categories={categories}
        units={units}
        onClose={() => setEditorOpen(false)}
        onSaved={() => {
          void refresh();
          onChanged();
        }}
      />

      <ModalScreen
        visible={categoryModal}
        title={categoryRow ? "Edit category" : "New category"}
        onClose={() => setCategoryModal(false)}
        footer={
          <>
            <Button
              label="Cancel"
              variant="secondary"
              onPress={() => setCategoryModal(false)}
              style={{ flex: 1 }}
            />
            <Button
              label="Save category"
              onPress={submitCategory}
              loading={busy}
              style={{ flex: 1.3 }}
            />
          </>
        }
      >
        <Field
          label="Category name"
          value={categoryName}
          onChangeText={setCategoryName}
          placeholder="e.g. Beverages"
          autoCapitalize="words"
        />
        <Field
          label="Description"
          value={categoryDescription}
          onChangeText={setCategoryDescription}
          placeholder="Optional"
          multiline
        />
      </ModalScreen>

      <ModalScreen
        visible={unitModal}
        title={unitRow ? "Edit unit" : "New unit"}
        onClose={() => setUnitModal(false)}
        footer={
          <>
            <Button
              label="Cancel"
              variant="secondary"
              onPress={() => setUnitModal(false)}
              style={{ flex: 1 }}
            />
            <Button label="Save unit" onPress={submitUnit} loading={busy} style={{ flex: 1.3 }} />
          </>
        }
      >
        <Field
          label="Unit code"
          value={unitCode}
          onChangeText={setUnitCode}
          placeholder="e.g. CTN"
          autoCapitalize="characters"
          autoCorrect={false}
        />
        <Field
          label="Unit name"
          value={unitName}
          onChangeText={setUnitName}
          placeholder="e.g. Carton"
          autoCapitalize="words"
        />
        <ToggleRow
          label="Allow fractional quantities"
          hint="Use for weight, volume, or length units such as kg and litres."
          value={unitFractional}
          onChange={setUnitFractional}
        />
      </ModalScreen>
    </View>
  );
}

function SummaryPill({
  label,
  value,
  tone = "default",
}: {
  label: string;
  value: string;
  tone?: "default" | "warning" | "sky";
}) {
  return (
    <View style={styles.summaryPill}>
      <Text style={styles.summaryLabel}>{label}</Text>
      <Text
        style={[
          styles.summaryValue,
          tone === "warning" && { color: colors.warning },
          tone === "sky" && { color: colors.sky },
        ]}
      >
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  summaryRow: {
    flexDirection: "row",
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  summaryPill: {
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
  searchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
  filterRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
  filterToggle: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.sm + 2,
    backgroundColor: colors.surface,
  },
  filterToggleOn: {
    borderColor: "rgba(16, 185, 129, 0.4)",
    backgroundColor: "rgba(16, 185, 129, 0.08)",
  },
  filterToggleText: {
    color: colors.faint,
    fontSize: font.tiny,
    fontWeight: "700",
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
    gap: spacing.xs,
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
  priceRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    marginTop: 3,
    flexWrap: "wrap",
  },
  productPrice: {
    color: colors.primary,
    fontSize: font.small,
    fontWeight: "900",
  },
  wholesalePrice: {
    color: colors.sky,
    fontSize: font.tiny,
    fontWeight: "700",
  },
  costPrice: {
    color: colors.faint,
    fontSize: font.tiny,
  },
  listScroll: {
    paddingBottom: spacing.xxl,
    gap: spacing.sm,
  },
  simpleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: spacing.md,
  },
  simpleTitle: {
    color: colors.text,
    fontSize: font.body,
    fontWeight: "700",
  },
  simpleMeta: {
    color: colors.faint,
    fontSize: font.tiny,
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
  unitBadge: {
    minWidth: 46,
    paddingHorizontal: spacing.sm,
    height: 34,
    borderRadius: radius.sm,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.border,
  },
  unitBadgeText: {
    color: colors.primary,
    fontSize: font.tiny,
    fontWeight: "900",
    letterSpacing: 0.5,
  },
  movementRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: spacing.md,
  },
  movementIcon: {
    width: 36,
    height: 36,
    borderRadius: radius.sm,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.surfaceAlt,
  },
  movementDelta: {
    fontSize: font.body,
    fontWeight: "900",
  },
});
