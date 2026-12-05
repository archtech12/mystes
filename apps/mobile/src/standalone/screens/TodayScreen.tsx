import { Ionicons } from "@expo/vector-icons";
import React, { useEffect, useState } from "react";
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Badge, Button, Card, EmptyState, SectionTitle, StatCard } from "../../ui/components";
import { colors, font, radius, spacing } from "../../ui/theme";
import {
  inventoryReport,
  listProducts,
  listSales,
  LocalProduct,
  LocalSale,
  LocalShop,
  todaySummary,
} from "../db";
import { formatDateTime, money, qty } from "../format";

type Props = {
  shop: LocalShop;
  version: number;
  onStartSale: () => void;
  onOpenInventory: () => void;
  onOpenCustomers: () => void;
  onOpenReports: () => void;
  onOpenFinance: () => void;
};

type Summary = Awaited<ReturnType<typeof todaySummary>>;

export function TodayScreen({
  shop,
  version,
  onStartSale,
  onOpenInventory,
  onOpenCustomers,
  onOpenReports,
  onOpenFinance,
}: Props) {
  const [summary, setSummary] = useState<Summary>({
    total: 0,
    orders: 0,
    lowStock: 0,
    profit: 0,
    cash: 0,
    credit: 0,
  });
  const [products, setProducts] = useState<LocalProduct[]>([]);
  const [recent, setRecent] = useState<LocalSale[]>([]);
  const [stockValue, setStockValue] = useState(0);
  const [retailValue, setRetailValue] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      const [today, all, sales, report] = await Promise.all([
        todaySummary(),
        listProducts(""),
        listSales(6),
        inventoryReport(),
      ]);
      if (cancelled) return;
      setSummary(today);
      setProducts(all);
      setRecent(sales);
      setStockValue(report.costValue);
      setRetailValue(report.retailValue);
      setLoading(false);
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [version]);

  const lowStock = products
    .filter((product) => product.is_active && product.quantity <= product.reorder_level)
    .sort((a, b) => a.quantity - b.quantity);
  const average = summary.orders > 0 ? summary.total / summary.orders : 0;

  return (
    <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
      <View style={styles.hero}>
        <View style={styles.heroTop}>
          <View style={{ flex: 1 }}>
            <Text style={styles.heroLabel}>Today's sales</Text>
            <Text style={styles.heroValue}>{money(summary.total)}</Text>
            <Text style={styles.heroHint}>
              {summary.orders} order{summary.orders === 1 ? "" : "s"} · {money(average)} average
            </Text>
          </View>
          <View style={styles.heroIcon}>
            <Ionicons name="trending-up" size={24} color={colors.white} />
          </View>
        </View>
        <View style={styles.heroMetaRow}>
          <View style={styles.heroMeta}>
            <Text style={styles.heroMetaValue}>{money(summary.cash)}</Text>
            <Text style={styles.heroMetaLabel}>Cash movement</Text>
          </View>
          <View style={styles.heroDivider} />
          <View style={styles.heroMeta}>
            <Text style={styles.heroMetaValue}>{money(summary.profit)}</Text>
            <Text style={styles.heroMetaLabel}>Gross profit</Text>
          </View>
          <View style={styles.heroDivider} />
          <View style={styles.heroMeta}>
            <Text style={styles.heroMetaValue}>{money(summary.credit)}</Text>
            <Text style={styles.heroMetaLabel}>Credit given</Text>
          </View>
        </View>
      </View>

      <View style={styles.statRow}>
        <StatCard
          label="Products"
          value={String(products.length)}
          icon="cube-outline"
          tone="sky"
          hint={`${money(stockValue)} cost value`}
        />
        <StatCard
          label="Low stock"
          value={String(lowStock.length)}
          icon="alert-circle-outline"
          tone={lowStock.length > 0 ? "warning" : "primary"}
          hint={lowStock.length > 0 ? "Needs restocking" : "All healthy"}
        />
      </View>

      <View style={styles.quickGrid}>
        <QuickAction icon="cart-outline" label="New sale" onPress={onStartSale} primary />
        <QuickAction icon="cube-outline" label="Inventory" onPress={onOpenInventory} />
        <QuickAction icon="people-outline" label="Customers" onPress={onOpenCustomers} />
        <QuickAction icon="stats-chart-outline" label="Reports" onPress={onOpenReports} />
        <QuickAction icon="cash-outline" label="Finance" onPress={onOpenFinance} wide />
      </View>

      <View>
        <SectionTitle
          title="Low stock watchlist"
          right={
            <Badge
              label={`${lowStock.length}`}
              tone={lowStock.length > 0 ? "warning" : "success"}
            />
          }
        />
        {lowStock.length === 0 ? (
          <Card style={styles.quietCard}>
            <Ionicons name="checkmark-circle" size={18} color={colors.primary} />
            <Text style={styles.quietText}>Every product is above its reorder level.</Text>
          </Card>
        ) : (
          lowStock.slice(0, 5).map((product) => (
            <Card key={product.id} style={styles.watchRow}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.watchName} numberOfLines={1}>
                  {product.name}
                </Text>
                <Text style={styles.watchMeta}>
                  {product.sku} · reorder at {qty(product.reorder_level)} {product.unit}
                </Text>
              </View>
              <Badge
                label={`${qty(product.quantity)} ${product.unit}`}
                tone={product.quantity <= 0 ? "danger" : "warning"}
              />
            </Card>
          ))
        )}
      </View>

      <View>
        <SectionTitle
          title="Recent sales"
          right={
            <TouchableOpacity onPress={onOpenReports}>
              <Text style={styles.linkText}>View reports</Text>
            </TouchableOpacity>
          }
        />
        {recent.length === 0 ? (
          <EmptyState
            icon="receipt-outline"
            title={loading ? "Loading…" : "No sales yet"}
            message="Sales you record on this phone will appear here."
            actionLabel="Start a sale"
            onAction={onStartSale}
          />
        ) : (
          recent.map((sale) => (
            <Card key={sale.id} style={styles.saleRow}>
              <View style={styles.saleIcon}>
                <Ionicons name="receipt-outline" size={17} color={colors.sky} />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.saleReceipt}>{sale.receipt_number}</Text>
                <Text style={styles.saleMeta} numberOfLines={1}>
                  {sale.customer_name ?? "Walk-in"} · {formatDateTime(sale.created_at)}
                </Text>
              </View>
              <View style={{ alignItems: "flex-end" }}>
                <Text style={styles.saleTotal}>{money(sale.total)}</Text>
                <Badge
                  label={sale.payment_status}
                  tone={sale.payment_status === "PAID" ? "success" : "warning"}
                />
              </View>
            </Card>
          ))
        )}
      </View>

      <Card style={styles.valueCard}>
        <View style={{ flex: 1 }}>
          <Text style={styles.valueLabel}>Retail stock value</Text>
          <Text style={styles.valueText}>{money(retailValue)}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.valueLabel}>Cost of stock</Text>
          <Text style={styles.valueText}>{money(stockValue)}</Text>
        </View>
        <Button
          label="Inventory"
          icon="arrow-forward"
          size="sm"
          variant="secondary"
          onPress={onOpenInventory}
        />
      </Card>

      <Text style={styles.footerNote}>
        {shop.name} · data stored only on this phone
      </Text>
    </ScrollView>
  );
}

function QuickAction({
  icon,
  label,
  onPress,
  primary = false,
  wide = false,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  primary?: boolean;
  wide?: boolean;
}) {
  return (
    <TouchableOpacity
      onPress={onPress}
      style={[styles.quick, wide && { flex: 2 }, primary && styles.quickPrimary]}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <View style={[styles.quickIcon, primary && styles.quickIconPrimary]}>
        <Ionicons name={icon} size={19} color={primary ? colors.white : colors.primary} />
      </View>
      <Text style={[styles.quickLabel, primary && { color: colors.white }]}>{label}</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  scroll: {
    paddingBottom: spacing.xl,
    gap: spacing.md,
  },
  hero: {
    backgroundColor: colors.primaryDark,
    borderRadius: radius.xl,
    padding: spacing.xl,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.12)",
    shadowColor: colors.primary,
    shadowOpacity: 0.3,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 6,
  },
  heroTop: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: spacing.md,
  },
  heroLabel: {
    color: "rgba(255,255,255,0.72)",
    fontSize: font.small,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 0.8,
  },
  heroValue: {
    color: colors.white,
    fontSize: 34,
    fontWeight: "900",
    marginTop: 4,
    letterSpacing: -0.9,
  },
  heroHint: {
    color: "rgba(255,255,255,0.68)",
    fontSize: font.tiny,
    marginTop: 4,
  },
  heroIcon: {
    width: 46,
    height: 46,
    borderRadius: radius.md,
    backgroundColor: "rgba(255,255,255,0.14)",
    alignItems: "center",
    justifyContent: "center",
  },
  heroMetaRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: spacing.xl,
  },
  heroMeta: {
    flex: 1,
  },
  heroMetaValue: {
    color: colors.white,
    fontSize: font.body,
    fontWeight: "800",
  },
  heroMetaLabel: {
    color: "rgba(255,255,255,0.62)",
    fontSize: font.tiny,
    marginTop: 1,
  },
  heroDivider: {
    width: 1,
    height: 28,
    backgroundColor: "rgba(255,255,255,0.18)",
    marginHorizontal: spacing.sm,
  },
  statRow: {
    flexDirection: "row",
    gap: spacing.md,
  },
  quickGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
  },
  quick: {
    flex: 1,
    minWidth: "28%",
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    alignItems: "flex-start",
    gap: spacing.sm,
  },
  quickPrimary: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  quickIcon: {
    width: 34,
    height: 34,
    borderRadius: radius.sm,
    backgroundColor: "rgba(16, 185, 129, 0.12)",
    alignItems: "center",
    justifyContent: "center",
  },
  quickIconPrimary: {
    backgroundColor: "rgba(255,255,255,0.2)",
  },
  quickLabel: {
    color: colors.text,
    fontSize: font.small,
    fontWeight: "700",
  },
  quietCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: spacing.md,
  },
  quietText: {
    color: colors.muted,
    fontSize: font.small,
    flex: 1,
  },
  watchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingVertical: spacing.md,
    marginBottom: spacing.sm,
  },
  watchName: {
    color: colors.text,
    fontSize: font.body,
    fontWeight: "700",
  },
  watchMeta: {
    color: colors.faint,
    fontSize: font.tiny,
    marginTop: 2,
  },
  linkText: {
    color: colors.primary,
    fontSize: font.small,
    fontWeight: "700",
  },
  saleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingVertical: spacing.md,
    marginBottom: spacing.sm,
  },
  saleIcon: {
    width: 36,
    height: 36,
    borderRadius: radius.sm,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(56, 189, 248, 0.12)",
  },
  saleReceipt: {
    color: colors.text,
    fontSize: font.small,
    fontWeight: "800",
  },
  saleMeta: {
    color: colors.faint,
    fontSize: font.tiny,
    marginTop: 2,
  },
  saleTotal: {
    color: colors.text,
    fontSize: font.body,
    fontWeight: "900",
  },
  valueCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  valueLabel: {
    color: colors.muted,
    fontSize: font.tiny,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  valueText: {
    color: colors.text,
    fontSize: font.body,
    fontWeight: "900",
    marginTop: 2,
  },
  footerNote: {
    color: colors.faint,
    fontSize: font.tiny,
    textAlign: "center",
    marginTop: spacing.xs,
  },
});
