import { Ionicons } from "@expo/vector-icons";
import React, { useEffect, useMemo, useState } from "react";
import { Alert, FlatList, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Badge, Button, Card, EmptyState, Field, SectionTitle } from "../../ui/components";
import { colors, font, radius, spacing } from "../../ui/theme";
import {
  createCustomer,
  getCustomer,
  listCustomerLedger,
  listCustomerPayments,
  listCustomers,
  LocalCustomer,
  LocalCustomerPayment,
  LocalLedgerEntry,
  recordCustomerPayment,
  setCustomerStatus,
  updateCustomer,
} from "../db";
import { feedbackPop, feedbackSuccess, feedbackWarning } from "../../feedback";
import { formatDateTime, money, parseNumber } from "../format";
import { ChoiceField, Divider, InfoRow, ModalScreen } from "../kit";

type Props = {
  version: number;
  onChanged: () => void;
};

const CATEGORIES = [
  { label: "Retail", value: "RETAIL" },
  { label: "Wholesale", value: "WHOLESALE" },
  { label: "VIP", value: "VIP" },
];

const PAYMENT_METHODS = [
  { label: "Cash", value: "CASH" },
  { label: "Transfer", value: "TRANSFER" },
  { label: "POS", value: "POS" },
];

export function CustomersScreen({ version, onChanged }: Props) {
  const [customers, setCustomers] = useState<LocalCustomer[]>([]);
  const [search, setSearch] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<LocalCustomer | null>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [altPhone, setAltPhone] = useState("");
  const [address, setAddress] = useState("");
  const [email, setEmail] = useState("");
  const [category, setCategory] = useState("RETAIL");
  const [creditLimit, setCreditLimit] = useState("");
  const [opening, setOpening] = useState("");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);

  const [detail, setDetail] = useState<LocalCustomer | null>(null);
  const [ledger, setLedger] = useState<LocalLedgerEntry[]>([]);
  const [payments, setPayments] = useState<LocalCustomerPayment[]>([]);
  const [payAmount, setPayAmount] = useState("");
  const [payMethod, setPayMethod] = useState("CASH");
  const [payNotes, setPayNotes] = useState("");
  const [payBusy, setPayBusy] = useState(false);

  const refresh = async () => {
    setCustomers(await listCustomers(""));
  };

  useEffect(() => {
    void refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return customers;
    return customers.filter(
      (customer) =>
        customer.name.toLowerCase().includes(term) ||
        customer.code.toLowerCase().includes(term) ||
        (customer.phone ?? "").toLowerCase().includes(term),
    );
  }, [customers, search]);

  const openNew = () => {
    setEditing(null);
    setName("");
    setPhone("");
    setAltPhone("");
    setAddress("");
    setEmail("");
    setCategory("RETAIL");
    setCreditLimit("");
    setOpening("");
    setNotes("");
    setFormOpen(true);
  };

  const openEdit = (customer: LocalCustomer) => {
    setEditing(customer);
    setName(customer.name);
    setPhone(customer.phone ?? "");
    setAltPhone(customer.alt_phone ?? "");
    setAddress(customer.address ?? "");
    setEmail(customer.email ?? "");
    setCategory(customer.category);
    setCreditLimit(String(customer.credit_limit));
    setOpening("");
    setNotes(customer.notes ?? "");
    setFormOpen(true);
  };

  const submit = async () => {
    if (!name.trim()) {
      Alert.alert("Customer", "Enter the customer's name.");
      return;
    }
    setBusy(true);
    try {
      const payload = {
        name,
        phone,
        altPhone,
        address,
        email,
        category,
        creditLimit: parseNumber(creditLimit),
        notes,
      };
      if (editing) {
        await updateCustomer(editing.id, payload);
      } else {
        await createCustomer({ ...payload, openingBalance: parseNumber(opening) });
      }
      setFormOpen(false);
      await refresh();
      if (editing && detail && detail.id === editing.id) {
        await reloadDetail(editing.id);
      }
      onChanged();
      feedbackSuccess();
    } catch (error) {
      feedbackWarning();
      Alert.alert("Customer", (error as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const openDetail = async (customer: LocalCustomer) => {
    setDetail(customer);
    setPayAmount("");
    setPayNotes("");
    setPayMethod("CASH");
    const [entries, paymentRows] = await Promise.all([
      listCustomerLedger(customer.id),
      listCustomerPayments(customer.id),
    ]);
    setLedger(entries);
    setPayments(paymentRows);
  };

  const reloadDetail = async (customerId: number) => {
    const [fresh, entries, paymentRows] = await Promise.all([
      getCustomer(customerId),
      listCustomerLedger(customerId),
      listCustomerPayments(customerId),
    ]);
    setDetail(fresh);
    setLedger(entries);
    setPayments(paymentRows);
  };

  const submitPayment = async () => {
    if (!detail) return;
    setPayBusy(true);
    try {
      await recordCustomerPayment(detail.id, parseNumber(payAmount), payMethod, payNotes);
      setPayAmount("");
      setPayNotes("");
      await reloadDetail(detail.id);
      await refresh();
      onChanged();
      feedbackSuccess();
    } catch (error) {
      feedbackWarning();
      Alert.alert("Payment", (error as Error).message);
    } finally {
      setPayBusy(false);
    }
  };

  const changeStatus = (customer: LocalCustomer) => {
    const nextStatus = customer.status === "ACTIVE" ? "SUSPENDED" : "ACTIVE";
    Alert.alert(
      nextStatus === "SUSPENDED" ? "Suspend customer" : "Reactivate customer",
      `${customer.name} will be marked ${nextStatus.toLowerCase()}.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Confirm",
          onPress: async () => {
            await setCustomerStatus(customer.id, nextStatus);
            await refresh();
            await reloadDetail(customer.id);
            onChanged();
            feedbackPop();
          },
        },
      ],
    );
  };

  const totalOwed = customers.reduce((sum, customer) => sum + customer.outstanding_balance, 0);

  return (
    <View style={{ flex: 1 }}>
      <View style={styles.summaryRow}>
        <View style={styles.summaryCard}>
          <Text style={styles.summaryLabel}>Customers</Text>
          <Text style={styles.summaryValue}>{customers.length}</Text>
        </View>
        <View style={styles.summaryCard}>
          <Text style={styles.summaryLabel}>Owed to you</Text>
          <Text style={[styles.summaryValue, { color: colors.warning }]}>{money(totalOwed)}</Text>
        </View>
      </View>
      <View style={styles.searchRow}>
        <Field
          icon="search"
          placeholder="Search name, code, or phone"
          value={search}
          onChangeText={setSearch}
          style={{ flex: 1, marginBottom: 0 }}
          autoCorrect={false}
        />
        <Button label="Add" icon="add" size="sm" onPress={openNew} />
      </View>

      <FlatList
        data={filtered}
        keyExtractor={(item) => String(item.id)}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: spacing.xxl }}
        ListEmptyComponent={
          <EmptyState
            icon="people-outline"
            title={search ? "No matching customers" : "No customers yet"}
            message={
              search
                ? "Try a different name, code, or phone number."
                : "Add customers to track credit sales, payments, and balances."
            }
            actionLabel={search ? undefined : "Add customer"}
            onAction={search ? undefined : openNew}
          />
        }
        renderItem={({ item }) => (
          <TouchableOpacity onPress={() => void openDetail(item)}>
            <Card style={styles.customerRow}>
              <View style={styles.avatar}>
                <Text style={styles.avatarText}>{item.name.slice(0, 1).toUpperCase()}</Text>
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <View style={styles.nameRow}>
                  <Text style={styles.customerName} numberOfLines={1}>
                    {item.name}
                  </Text>
                  {item.status !== "ACTIVE" ? <Badge label={item.status} tone="danger" /> : null}
                  {item.category !== "RETAIL" ? <Badge label={item.category} tone="info" /> : null}
                </View>
                <Text style={styles.customerMeta} numberOfLines={1}>
                  {item.code} · {item.phone ?? "No phone"}
                </Text>
                <Text style={styles.customerMeta}>
                  Limit {money(item.credit_limit)}
                </Text>
              </View>
              <View style={{ alignItems: "flex-end" }}>
                <Text
                  style={[
                    styles.balance,
                    item.outstanding_balance > 0 ? { color: colors.warning } : { color: colors.faint },
                  ]}
                >
                  {money(item.outstanding_balance)}
                </Text>
                <Text style={styles.customerMeta}>balance</Text>
              </View>
            </Card>
          </TouchableOpacity>
        )}
      />

      <ModalScreen
        visible={formOpen}
        title={editing ? `Edit ${editing.name}` : "New customer"}
        subtitle={editing ? editing.code : "Track contact details and credit"}
        onClose={() => setFormOpen(false)}
        footer={
          <>
            <Button
              label="Cancel"
              variant="secondary"
              onPress={() => setFormOpen(false)}
              style={{ flex: 1 }}
            />
            <Button
              label={editing ? "Save changes" : "Add customer"}
              onPress={submit}
              loading={busy}
              style={{ flex: 1.3 }}
            />
          </>
        }
      >
        <Field
          label="Full name"
          value={name}
          onChangeText={setName}
          placeholder="e.g. Amina Bello"
          autoCapitalize="words"
        />
        <View style={styles.twoColumn}>
          <Field
            label="Phone"
            value={phone}
            onChangeText={setPhone}
            placeholder="080…"
            keyboardType="phone-pad"
            style={{ flex: 1 }}
          />
          <Field
            label="Alternate phone"
            value={altPhone}
            onChangeText={setAltPhone}
            placeholder="Optional"
            keyboardType="phone-pad"
            style={{ flex: 1 }}
          />
        </View>
        <Field
          label="Email"
          value={email}
          onChangeText={setEmail}
          placeholder="Optional"
          keyboardType="email-address"
          autoCapitalize="none"
        />
        <Field
          label="Address"
          value={address}
          onChangeText={setAddress}
          placeholder="Optional"
          multiline
        />
        <ChoiceField
          label="Customer category"
          value={category}
          options={CATEGORIES}
          onSelect={setCategory}
        />
        <View style={styles.twoColumn}>
          <Field
            label="Credit limit"
            value={creditLimit}
            onChangeText={setCreditLimit}
            placeholder="0 = no limit"
            keyboardType="decimal-pad"
            style={{ flex: 1 }}
          />
          {!editing ? (
            <Field
              label="Opening balance"
              value={opening}
              onChangeText={setOpening}
              placeholder="0"
              keyboardType="decimal-pad"
              style={{ flex: 1 }}
            />
          ) : null}
        </View>
        <Field
          label="Notes"
          value={notes}
          onChangeText={setNotes}
          placeholder="Optional"
          multiline
        />
      </ModalScreen>

      <ModalScreen
        visible={Boolean(detail)}
        title={detail?.name ?? "Customer"}
        subtitle={detail ? `${detail.code} · ${detail.phone ?? "No phone"}` : undefined}
        onClose={() => setDetail(null)}
      >
        {detail ? (
          <>
            <Card>
              <SectionTitle
                title="Profile"
                right={
                  <View style={styles.rowActions}>
                    <TouchableOpacity style={styles.smallIcon} onPress={() => openEdit(detail)}>
                      <Ionicons name="create-outline" size={17} color={colors.muted} />
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.smallIcon} onPress={() => changeStatus(detail)}>
                      <Ionicons
                        name={detail.status === "ACTIVE" ? "pause-outline" : "play-outline"}
                        size={17}
                        color={detail.status === "ACTIVE" ? colors.danger : colors.primary}
                      />
                    </TouchableOpacity>
                  </View>
                }
              />
              <InfoRow label="Status" value={detail.status} />
              <InfoRow label="Category" value={detail.category} />
              <InfoRow label="Phone" value={detail.phone ?? "—"} />
              <InfoRow label="Address" value={detail.address ?? "—"} />
              <InfoRow label="Email" value={detail.email ?? "—"} />
              <InfoRow label="Credit limit" value={money(detail.credit_limit)} />
              <InfoRow
                label="Outstanding"
                value={money(detail.outstanding_balance)}
                tone={detail.outstanding_balance > 0 ? "negative" : "positive"}
              />
              {detail.notes ? <InfoRow label="Notes" value={detail.notes} /> : null}
            </Card>

            <Card>
              <SectionTitle title="Record payment" />
              <View style={styles.twoColumn}>
                <Field
                  label="Amount"
                  value={payAmount}
                  onChangeText={setPayAmount}
                  placeholder="0"
                  keyboardType="decimal-pad"
                  style={{ flex: 1 }}
                />
                <View style={{ flex: 1 }}>
                  <ChoiceField
                    label="Method"
                    value={payMethod}
                    options={PAYMENT_METHODS}
                    onSelect={setPayMethod}
                  />
                </View>
              </View>
              <Field
                label="Notes"
                value={payNotes}
                onChangeText={setPayNotes}
                placeholder="Optional reference"
              />
              <Button
                label="Save payment"
                icon="cash-outline"
                onPress={submitPayment}
                loading={payBusy}
                disabled={parseNumber(payAmount) <= 0}
              />
            </Card>

            <Card>
              <SectionTitle title="Ledger" right={<Badge label={`${ledger.length} entries`} />} />
              {ledger.length === 0 ? (
                <Text style={styles.emptyText}>No ledger entries yet.</Text>
              ) : (
                ledger.map((entry) => (
                  <View key={entry.id} style={styles.ledgerRow}>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={styles.ledgerType}>{entry.entry_type.replace(/_/g, " ")}</Text>
                      <Text style={styles.ledgerMeta} numberOfLines={1}>
                        {entry.reference} · {formatDateTime(entry.created_at)}
                      </Text>
                      <Text style={styles.ledgerMeta} numberOfLines={1}>
                        {entry.description}
                      </Text>
                    </View>
                    <View style={{ alignItems: "flex-end" }}>
                      {entry.debit > 0 ? (
                        <Text style={[styles.ledgerAmount, { color: colors.danger }]}>
                          +{money(entry.debit)}
                        </Text>
                      ) : null}
                      {entry.credit > 0 ? (
                        <Text style={[styles.ledgerAmount, { color: colors.primary }]}>
                          -{money(entry.credit)}
                        </Text>
                      ) : null}
                      <Text style={styles.ledgerMeta}>{money(entry.running_balance)} bal</Text>
                    </View>
                  </View>
                ))
              )}
            </Card>

            <Card>
              <SectionTitle title="Payments" right={<Badge label={`${payments.length}`} />} />
              {payments.length === 0 ? (
                <Text style={styles.emptyText}>No payments recorded yet.</Text>
              ) : (
                payments.map((payment) => (
                  <View key={payment.id} style={styles.ledgerRow}>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={styles.ledgerType}>{payment.reference}</Text>
                      <Text style={styles.ledgerMeta}>
                        {payment.payment_method} · {formatDateTime(payment.created_at)}
                      </Text>
                      {payment.notes ? (
                        <Text style={styles.ledgerMeta} numberOfLines={1}>
                          {payment.notes}
                        </Text>
                      ) : null}
                    </View>
                    <Text style={[styles.ledgerAmount, { color: colors.primary }]}>
                      {money(payment.amount)}
                    </Text>
                  </View>
                ))
              )}
            </Card>
            <Divider />
          </>
        ) : null}
      </ModalScreen>
    </View>
  );
}

const styles = StyleSheet.create({
  summaryRow: {
    flexDirection: "row",
    gap: spacing.sm,
    marginBottom: spacing.md,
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
    fontSize: font.heading,
    fontWeight: "900",
    marginTop: 2,
  },
  searchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
  twoColumn: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  customerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingVertical: spacing.md,
    marginBottom: spacing.sm,
  },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: radius.md,
    backgroundColor: "rgba(16, 185, 129, 0.14)",
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: {
    color: colors.primary,
    fontSize: font.heading,
    fontWeight: "900",
  },
  nameRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
  },
  customerName: {
    color: colors.text,
    fontSize: font.body,
    fontWeight: "700",
    flexShrink: 1,
  },
  customerMeta: {
    color: colors.faint,
    fontSize: font.tiny,
    marginTop: 2,
  },
  balance: {
    fontSize: font.small,
    fontWeight: "900",
  },
  rowActions: {
    flexDirection: "row",
    gap: spacing.sm,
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
  ledgerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.surfaceAlt,
  },
  ledgerType: {
    color: colors.text,
    fontSize: font.small,
    fontWeight: "700",
    textTransform: "capitalize",
  },
  ledgerMeta: {
    color: colors.faint,
    fontSize: font.tiny,
    marginTop: 1,
  },
  ledgerAmount: {
    fontSize: font.small,
    fontWeight: "900",
  },
  emptyText: {
    color: colors.faint,
    fontSize: font.small,
    paddingVertical: spacing.sm,
  },
});
