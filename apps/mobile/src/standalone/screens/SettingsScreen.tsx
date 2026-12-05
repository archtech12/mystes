import { Ionicons } from "@expo/vector-icons";
import React, { useEffect, useState } from "react";
import { Alert, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Badge, Button, Card, Field, SectionTitle } from "../../ui/components";
import { colors, font, radius, spacing } from "../../ui/theme";
import {
  changeShopPin,
  deleteStaff,
  listStaff,
  LocalShop,
  LocalStaff,
  saveStaff,
  updateShopProfile,
} from "../db";
import { feedbackPop, feedbackSuccess, feedbackWarning } from "../../feedback";
import { ChoiceField, Divider, ModalScreen, ToggleRow } from "../kit";

type Props = {
  shop: LocalShop;
  version: number;
  soundOn: boolean;
  onToggleSound: () => void;
  onLock: () => void;
  onShopUpdated: (shop: LocalShop) => void;
  onChanged: () => void;
};

const ROLES = [
  { label: "Owner", value: "OWNER" },
  { label: "Manager", value: "MANAGER" },
  { label: "Cashier", value: "CASHIER" },
  { label: "Storekeeper", value: "STOREKEEPER" },
  { label: "Purchasing officer", value: "PURCHASING_OFFICER" },
  { label: "Accountant", value: "ACCOUNTANT" },
  { label: "Auditor", value: "AUDITOR" },
];

export function SettingsScreen({
  shop,
  version,
  soundOn,
  onToggleSound,
  onLock,
  onShopUpdated,
  onChanged,
}: Props) {
  const [name, setName] = useState(shop.name);
  const [username, setUsername] = useState(shop.username);
  const [phone, setPhone] = useState(shop.phone ?? "");
  const [address, setAddress] = useState(shop.address ?? "");
  const [pin, setPin] = useState("");
  const [pinConfirm, setPinConfirm] = useState("");

  const [staff, setStaff] = useState<LocalStaff[]>([]);
  const [staffModal, setStaffModal] = useState(false);
  const [editingStaff, setEditingStaff] = useState<LocalStaff | null>(null);
  const [staffName, setStaffName] = useState("");
  const [staffUsername, setStaffUsername] = useState("");
  const [staffRole, setStaffRole] = useState("CASHIER");
  const [staffPhone, setStaffPhone] = useState("");
  const [staffActive, setStaffActive] = useState(true);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setName(shop.name);
    setUsername(shop.username);
    setPhone(shop.phone ?? "");
    setAddress(shop.address ?? "");
  }, [shop.name, shop.username, shop.phone, shop.address]);

  useEffect(() => {
    void listStaff().then(setStaff);
  }, [version]);

  const saveProfile = async () => {
    if (!name.trim() || !username.trim()) {
      Alert.alert("Shop profile", "Shop name and username are required.");
      return;
    }
    setBusy(true);
    try {
      await updateShopProfile({ name, username, phone, address });
      onShopUpdated({
        ...shop,
        name: name.trim(),
        username: username.trim().toLowerCase(),
        phone: phone.trim() || null,
        address: address.trim() || null,
      });
      feedbackSuccess();
    } catch (error) {
      feedbackWarning();
      Alert.alert("Shop profile", (error as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const savePin = async () => {
    if (pin.trim().length < 4) {
      Alert.alert("PIN", "Use at least 4 digits.");
      return;
    }
    if (pin !== pinConfirm) {
      Alert.alert("PIN", "The two PINs do not match.");
      return;
    }
    setBusy(true);
    try {
      await changeShopPin(pin);
      setPin("");
      setPinConfirm("");
      feedbackSuccess();
      Alert.alert("PIN updated", "Use this PIN the next time you sign in.");
    } catch (error) {
      feedbackWarning();
      Alert.alert("PIN", (error as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const openStaff = (row: LocalStaff | null) => {
    setEditingStaff(row);
    setStaffName(row?.name ?? "");
    setStaffUsername(row?.username ?? "");
    setStaffRole(row?.role ?? "CASHIER");
    setStaffPhone(row?.phone ?? "");
    setStaffActive(row?.is_active ?? true);
    setStaffModal(true);
  };

  const submitStaff = async () => {
    try {
      await saveStaff({
        id: editingStaff?.id,
        name: staffName,
        username: staffUsername,
        role: staffRole,
        phone: staffPhone,
        isActive: staffActive,
      });
      setStaffModal(false);
      setStaff(await listStaff());
      onChanged();
      feedbackSuccess();
    } catch (error) {
      feedbackWarning();
      Alert.alert("Staff", (error as Error).message);
    }
  };

  const removeStaff = (row: LocalStaff) => {
    Alert.alert("Delete staff", `Delete ${row.name}?`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          await deleteStaff(row.id);
          setStaff(await listStaff());
          onChanged();
        },
      },
    ]);
  };

  return (
    <>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
      <Card>
        <SectionTitle title="Shop profile" right={<Badge label="This phone only" tone="info" />} />
        <Field label="Shop name" value={name} onChangeText={setName} autoCapitalize="words" />
        <Field
          label="Owner username"
          value={username}
          onChangeText={setUsername}
          autoCapitalize="none"
          autoCorrect={false}
        />
        <View style={styles.twoColumn}>
          <Field
            label="Phone"
            value={phone}
            onChangeText={setPhone}
            keyboardType="phone-pad"
            placeholder="Optional"
            style={{ flex: 1 }}
          />
          <Field
            label="Address"
            value={address}
            onChangeText={setAddress}
            placeholder="Optional"
            style={{ flex: 1.4 }}
          />
        </View>
        <Button label="Save profile" icon="checkmark" onPress={saveProfile} loading={busy} />
      </Card>

      <Card>
        <SectionTitle title="Security" />
        <Text style={styles.helper}>
          The PIN protects this phone. Sales, stock, and customers stay on this device.
        </Text>
        <Field
          label="New PIN"
          value={pin}
          onChangeText={setPin}
          secureTextEntry
          keyboardType="number-pad"
          placeholder="At least 4 digits"
        />
        <Field
          label="Confirm new PIN"
          value={pinConfirm}
          onChangeText={setPinConfirm}
          secureTextEntry
          keyboardType="number-pad"
          placeholder="Repeat PIN"
        />
        <Button
          label="Update PIN"
          icon="key-outline"
          variant="secondary"
          onPress={savePin}
          loading={busy}
          disabled={!pin || !pinConfirm}
        />
        <Divider />
        <Button label="Lock this shop" icon="lock-closed-outline" variant="danger" onPress={onLock} />
      </Card>

      <Card>
        <SectionTitle title="Sound & feedback" />
        <TouchableOpacity style={styles.toggleRow} onPress={onToggleSound}>
          <View style={[styles.checkbox, soundOn && styles.checkboxOn]}>
            {soundOn ? <Ionicons name="checkmark" size={14} color={colors.white} /> : null}
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.toggleLabel}>Sale sounds and haptics</Text>
            <Text style={styles.helper}>Play a tone when items are added, removed, or paid.</Text>
          </View>
          <Badge label={soundOn ? "On" : "Off"} tone={soundOn ? "success" : "neutral"} />
        </TouchableOpacity>
      </Card>

      <Card>
        <SectionTitle
          title="Staff"
          right={
            <TouchableOpacity onPress={() => openStaff(null)}>
              <Text style={styles.linkText}>Add staff</Text>
            </TouchableOpacity>
          }
        />
        {staff.length === 0 ? (
          <Text style={styles.helper}>
            Add cashiers and other staff who use this phone. The shop owner PIN still controls
            settings.
          </Text>
        ) : (
          staff.map((row) => (
            <View key={row.id} style={styles.staffRow}>
              <View style={styles.avatar}>
                <Text style={styles.avatarText}>{row.name.slice(0, 1).toUpperCase()}</Text>
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <View style={styles.staffNameRow}>
                  <Text style={styles.staffName} numberOfLines={1}>
                    {row.name}
                  </Text>
                  {!row.is_active ? <Badge label="Inactive" tone="danger" /> : null}
                </View>
                <Text style={styles.staffMeta}>
                  {row.role.replace(/_/g, " ")} · @{row.username}
                </Text>
              </View>
              <TouchableOpacity style={styles.smallIcon} onPress={() => openStaff(row)}>
                <Ionicons name="create-outline" size={17} color={colors.muted} />
              </TouchableOpacity>
              <TouchableOpacity style={styles.smallIcon} onPress={() => removeStaff(row)}>
                <Ionicons name="trash-outline" size={17} color={colors.danger} />
              </TouchableOpacity>
            </View>
          ))
        )}
      </Card>

      <Card style={styles.aboutCard}>
        <View style={styles.aboutIcon}>
          <Ionicons name="storefront" size={22} color={colors.primary} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.aboutTitle}>{shop.name}</Text>
          <Text style={styles.helper}>
            STES standalone runs fully offline on this phone. Back up your device to protect your
            records.
          </Text>
        </View>
      </Card>
      </ScrollView>

      <ModalScreen
        visible={staffModal}
        title={editingStaff ? "Edit staff" : "Add staff"}
        subtitle={shop.name}
        onClose={() => setStaffModal(false)}
        footer={
          <Button
            label={editingStaff ? "Save changes" : "Add staff"}
            icon="checkmark"
            onPress={() => void submitStaff()}
          />
        }
      >
        <Field
          label="Full name"
          value={staffName}
          onChangeText={setStaffName}
          placeholder="e.g. Ada Obi"
          autoCapitalize="words"
        />
        <Field
          label="Username"
          value={staffUsername}
          onChangeText={setStaffUsername}
          placeholder="e.g. ada"
          autoCapitalize="none"
          autoCorrect={false}
        />
        <Field
          label="Phone"
          value={staffPhone}
          onChangeText={setStaffPhone}
          placeholder="Optional"
          keyboardType="phone-pad"
        />
        <ChoiceField
          label="Role"
          value={staffRole}
          options={ROLES}
          onSelect={setStaffRole}
        />
        <ToggleRow
          label="Active"
          hint="Inactive staff cannot sign in."
          value={staffActive}
          onChange={setStaffActive}
        />
      </ModalScreen>
    </>
  );
}

const styles = StyleSheet.create({
  scroll: {
    paddingBottom: spacing.xxl,
    gap: spacing.md,
  },
  twoColumn: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  helper: {
    color: colors.faint,
    fontSize: font.tiny,
    lineHeight: 16,
    marginBottom: spacing.sm,
  },
  toggleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.surfaceAlt,
    alignItems: "center",
    justifyContent: "center",
  },
  checkboxOn: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  toggleLabel: {
    color: colors.text,
    fontSize: font.body,
    fontWeight: "700",
    marginBottom: 2,
  },
  linkText: {
    color: colors.primary,
    fontSize: font.small,
    fontWeight: "700",
  },
  staffRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.surfaceAlt,
  },
  avatar: {
    width: 38,
    height: 38,
    borderRadius: radius.md,
    backgroundColor: "rgba(16, 185, 129, 0.14)",
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: {
    color: colors.primary,
    fontSize: font.body,
    fontWeight: "900",
  },
  staffNameRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
  },
  staffName: {
    color: colors.text,
    fontSize: font.small,
    fontWeight: "700",
    flexShrink: 1,
  },
  staffMeta: {
    color: colors.faint,
    fontSize: font.tiny,
    marginTop: 2,
    textTransform: "capitalize",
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
  aboutCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  aboutIcon: {
    width: 44,
    height: 44,
    borderRadius: radius.md,
    backgroundColor: "rgba(16, 185, 129, 0.12)",
    alignItems: "center",
    justifyContent: "center",
  },
  aboutTitle: {
    color: colors.text,
    fontSize: font.body,
    fontWeight: "800",
    marginBottom: 2,
  },
  modalFooter: {},
});
