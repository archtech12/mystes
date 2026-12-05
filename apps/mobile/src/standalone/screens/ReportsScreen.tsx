import { Ionicons } from "@expo/vector-icons";
import React, { useEffect, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { Badge, Card, EmptyState, Pill, SectionTitle, StatCard } from "../../ui/components";
import { colors, font, radius, spacing } from "../../ui/theme";
import {
  cashbookReport,
  CashbookReport,
  inventoryReport,
  InventoryReport,
  salesReport,
  SalesReport,
} from "../db";
import { isoDay, money, qty, shiftDays, startOfMonth } from "../format";
import { ScreenTabs } from "../kit";

type Props = {
  version: number;
};

type SubTab = "sales" | "inventory" | "cashbook";
type Period = "today" | "week" | "month" | "thisMonth";

const SUB_TABS: { id: SubTab; label: string }[] = [
  { id: "sales", label: "Sales" },
  { id: "inventory", label: "Inventory" },
  { id: "cashbook", label: "Cashbook" },
];

const PERIODS: { id: Period; label: string }[] = [
  { id: "today", label: "Today" },
  { id: "week", label: "7 days" },
  { id: "month", label: "30 days" },
  { id: "thisMonth", label: "This month" },
];

function range(period: Period): { from: string; to: string } {
  const to = isoDay();
  if (period === "today") return { from: to, to };
  if (period === "week") return { from: shiftDays(-6), to };
  if (period === "month") return { from: shiftDays(-29), to };
  return { from: startOfMonth(), to };
}

export function ReportsScreen({ version }: Props) {
  const [sub, setSub] = useState<SubTab>("sales");
  const [period, setPeriod] = useState<Period>("today");
  const [sales, setSales] = useState<SalesReport | null>(null);
  const [inventory, setInventory] = useState<InventoryReport | null>(null);
  const [cash, setCash] = useState<CashbookReport | null>(null);

  useEffect(() => {
    let cancelled = false;
    const { from, to } = range(period);
    const load = async () => {
      const [salesData, inventoryData, cashData] = await Promise.all([
        salesReport(from, to),
        inventoryReport(),
        cashbookReport(from, to),
      ]);
      if (cancelled) return;
      setSales(salesData);
      setInventory(inventoryData);
      setCash(cashData);
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [version, period]);

  const maxPayment = Math.max(1, ...(sales?.byPayment.map((row) => row.total) ?? [1]));
  const maxDaily = Math.max(1, ...(sales?.daily.map((row) => row.total) ?? [1]));

  return (
    <View style={{ flex: 1 }}>
      <ScreenTabs tabs={SUB_TABS} active={sub} onSelect={setSub} />
      {sub === "inventory" ? null : (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.periodRow}
        >
          {PERIODS.map((item) => (
            <Pill
              key={item.id}
              label={item.label}
              active={period === item.id}
              onPress={() => setPeriod(item.id)}
            />
          ))}
        </ScrollView>
      )}

      {sub === "sales" ? (
        <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
          <View style={styles.statRow}>
            <StatCard label="Revenue" value={money(sales?.revenue ?? 0)} icon="trending-up" tone="primary" />
            <StatCard label="Profit" value={money(sales?.profit ?? 0)} icon="cash-outline" tone="sky" />
          </View>
          <View style={styles.statRow}>
            <StatCard label="Orders" value={String(sales?.orders ?? 0)} icon="receipt-outline" tone="warning" />
            <StatCard
              label="Average sale"
              value={money(sales?.average ?? 0)}
              icon="stats-chart-outline"
              tone="primary"
            />
          </View>

          <Card>
            <SectionTitle title="Payment mix" />
            {(sales?.byPayment.length ?? 0) === 0 ? (
              <Text style={styles.muted}>No sales in this period.</Text>
            ) : (
              sales?.byPayment.map((row) => (
                <View key={row.method} style={styles.barRow}>
                  <View style={styles.barHead}>
                    <Text style={styles.barLabel}>{row.method}</Text>
                    <Text style={styles.barValue}>{money(row.total)}</Text>
                  </View>
                  <View style={styles.barTrack}>
                    <View style={[styles.barFill, { width: `${(row.total / maxPayment) * 100}%` }]} />
                  </View>
                  <Text style={styles.barMeta}>
                    {row.orders} order{row.orders === 1 ? "" : "s"}
                  </Text>
                </View>
              ))
            )}
          </Card>

          <Card>
            <SectionTitle title="Top products" />
            {(sales?.topProducts.length ?? 0) === 0 ? (
              <Text style={styles.muted}>No product sales in this period.</Text>
            ) : (
              sales?.topProducts.map((row, index) => (
                <View key={`${row.name}-${index}`} style={styles.rankRow}>
                  <View style={styles.rankBadge}>
                    <Text style={styles.rankText}>{index + 1}</Text>
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.rankName} numberOfLines={1}>
                      {row.name}
                    </Text>
                    <Text style={styles.muted}>{qty(row.quantity)} sold</Text>
                  </View>
                  <Text style={styles.rankValue}>{money(row.revenue)}</Text>
                </View>
              ))
            )}
          </Card>

          <Card>
            <SectionTitle title="Daily trend" />
            {(sales?.daily.length ?? 0) === 0 ? (
              <Text style={styles.muted}>No activity in this period.</Text>
            ) : (
              sales?.daily.map((row) => (
                <View key={row.day} style={styles.barRow}>
                  <View style={styles.barHead}>
                    <Text style={styles.barLabel}>{row.day}</Text>
                    <Text style={styles.barValue}>{money(row.total)}</Text>
                  </View>
                  <View style={styles.barTrack}>
                    <View
                      style={[
                        styles.barFill,
                        { width: `${(row.total / maxDaily) * 100}%`, backgroundColor: colors.sky },
                      ]}
                    />
                  </View>
                  <Text style={styles.barMeta}>{row.orders} orders</Text>
                </View>
              ))
            )}
          </Card>
          <Card style={styles.footCard}>
            <FootRow label="Discounts given" value={money(sales?.discount ?? 0)} />
            <FootRow label="Cost of goods sold" value={money(sales?.cost ?? 0)} />
          </Card>
        </ScrollView>
      ) : null}

      {sub === "inventory" ? (
        <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
          <View style={styles.statRow}>
            <StatCard label="Products" value={String(inventory?.products ?? 0)} icon="cube-outline" tone="primary" />
            <StatCard label="Units in stock" value={qty(inventory?.units ?? 0)} icon="layers-outline" tone="sky" />
          </View>
          <View style={styles.statRow}>
            <StatCard label="Cost value" value={money(inventory?.costValue ?? 0)} icon="pricetag-outline" tone="warning" />
            <StatCard label="Retail value" value={money(inventory?.retailValue ?? 0)} icon="trending-up" tone="primary" />
          </View>
          <View style={styles.statRow}>
            <StatCard label="Low stock" value={String(inventory?.lowStock ?? 0)} icon="alert-circle-outline" tone="warning" />
            <StatCard label="Out of stock" value={String(inventory?.outOfStock ?? 0)} icon="close-circle-outline" tone="danger" />
          </View>

          <Card>
            <SectionTitle title="Stock valuation" right={<Badge label={`${inventory?.rows.length ?? 0} rows`} />} />
            {(inventory?.rows.length ?? 0) === 0 ? (
              <EmptyState
                icon="cube-outline"
                title="No active products"
                message="Add products to see stock valuation here."
              />
            ) : (
              inventory?.rows.slice(0, 40).map((row) => (
                <View key={row.id} style={styles.rankRow}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.rankName} numberOfLines={1}>
                      {row.name}
                    </Text>
                    <Text style={styles.muted}>
                      {qty(row.quantity)} {row.unit} · cost {money(row.cost_price)}
                    </Text>
                  </View>
                  <View style={{ alignItems: "flex-end" }}>
                    <Text style={styles.rankValue}>{money(row.quantity * row.cost_price)}</Text>
                    <Text style={styles.muted}>retail {money(row.quantity * row.selling_price)}</Text>
                  </View>
                </View>
              ))
            )}
          </Card>
        </ScrollView>
      ) : null}

      {sub === "cashbook" ? (
        <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
          <View style={styles.statRow}>
            <StatCard label="Inflow" value={money(cash?.inflow ?? 0)} icon="arrow-down-circle-outline" tone="primary" />
            <StatCard label="Outflow" value={money(cash?.outflow ?? 0)} icon="arrow-up-circle-outline" tone="danger" />
          </View>
          <Card style={styles.netCard}>
            <View style={{ flex: 1 }}>
              <Text style={styles.netLabel}>Net cash movement</Text>
              <Text
                style={[
                  styles.netValue,
                  { color: (cash?.net ?? 0) >= 0 ? colors.primary : colors.danger },
                ]}
              >
                {money(cash?.net ?? 0)}
              </Text>
            </View>
            <Ionicons
              name={(cash?.net ?? 0) >= 0 ? "trending-up" : "trending-down"}
              size={26}
              color={(cash?.net ?? 0) >= 0 ? colors.primary : colors.danger}
            />
          </Card>

          <Card>
            <SectionTitle title="By category" />
            {(cash?.byCategory.length ?? 0) === 0 ? (
              <Text style={styles.muted}>No cash entries in this period.</Text>
            ) : (
              cash?.byCategory.map((row) => (
                <View key={row.category} style={styles.categoryRow}>
                  <Text style={styles.rankName}>{row.category.replace(/_/g, " ")}</Text>
                  <View style={{ alignItems: "flex-end" }}>
                    {row.inflow > 0 ? (
                      <Text style={[styles.rankValue, { color: colors.primary }]}>
                        +{money(row.inflow)}
                      </Text>
                    ) : null}
                    {row.outflow > 0 ? (
                      <Text style={[styles.rankValue, { color: colors.danger }]}>
                        -{money(row.outflow)}
                      </Text>
                    ) : null}
                  </View>
                </View>
              ))
            )}
          </Card>

          <Card>
            <SectionTitle title="Entries" right={<Badge label={`${cash?.rows.length ?? 0}`} />} />
            {(cash?.rows.length ?? 0) === 0 ? (
              <Text style={styles.muted}>No entries in this period.</Text>
            ) : (
              cash?.rows.slice(0, 50).map((entry) => (
                <View key={entry.id} style={styles.rankRow}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.rankName} numberOfLines={1}>
                      {entry.description}
                    </Text>
                    <Text style={styles.muted}>
                      {entry.category.replace(/_/g, " ")} · {entry.payment_method}
                    </Text>
                  </View>
                  <Text
                    style={[
                      styles.rankValue,
                      { color: entry.entry_type === "INFLOW" ? colors.primary : colors.danger },
                    ]}
                  >
                    {entry.entry_type === "INFLOW" ? "+" : "-"}
                    {money(entry.amount)}
                  </Text>
                </View>
              ))
            )}
          </Card>
        </ScrollView>
      ) : null}
    </View>
  );
}

function FootRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.footRow}>
      <Text style={styles.muted}>{label}</Text>
      <Text style={styles.rankValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  periodRow: {
    flexDirection: "row",
    gap: spacing.sm,
    paddingBottom: spacing.md,
  },
  scroll: {
    paddingBottom: spacing.xxl,
    gap: spacing.md,
  },
  statRow: {
    flexDirection: "row",
    gap: spacing.md,
  },
  barRow: {
    marginBottom: spacing.md,
  },
  barHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 4,
  },
  barLabel: {
    color: colors.text,
    fontSize: font.small,
    fontWeight: "700",
  },
  barValue: {
    color: colors.muted,
    fontSize: font.small,
    fontWeight: "700",
  },
  barTrack: {
    height: 7,
    borderRadius: 4,
    backgroundColor: colors.surfaceAlt,
    overflow: "hidden",
  },
  barFill: {
    height: "100%",
    borderRadius: 4,
    backgroundColor: colors.primary,
  },
  barMeta: {
    color: colors.faint,
    fontSize: font.tiny,
    marginTop: 3,
  },
  rankRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.surfaceAlt,
  },
  rankBadge: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: colors.surfaceAlt,
    alignItems: "center",
    justifyContent: "center",
  },
  rankText: {
    color: colors.muted,
    fontSize: font.tiny,
    fontWeight: "900",
  },
  rankName: {
    color: colors.text,
    fontSize: font.small,
    fontWeight: "700",
  },
  rankValue: {
    color: colors.text,
    fontSize: font.small,
    fontWeight: "900",
  },
  muted: {
    color: colors.faint,
    fontSize: font.tiny,
    marginTop: 2,
  },
  categoryRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.surfaceAlt,
  },
  netCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  netLabel: {
    color: colors.muted,
    fontSize: font.tiny,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 0.6,
  },
  netValue: {
    fontSize: 26,
    fontWeight: "900",
    marginTop: 2,
  },
  footCard: {
    gap: spacing.sm,
  },
  footRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
});
