import { Ionicons } from "@expo/vector-icons";
import React, { useEffect, useState } from "react";
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import {
  feedbackPop,
  feedbackSuccess,
  feedbackWarning,
  initFeedback,
  isSoundEnabled,
  setSoundEnabled,
} from "../feedback";
import {
  AppScreen,
  BottomTabItem,
  BottomTabs,
  Button,
  Card,
  Field,
  Header,
  IconButton,
  SectionTitle,
} from "../ui/components";
import { colors, font, radius, spacing } from "../ui/theme";
import { getShop, LocalShop, saveShop, verifyShopPin } from "./db";
import { Divider, MenuRow, SubHeader } from "./kit";
import { CustomersScreen } from "./screens/CustomersScreen";
import { FinanceScreen } from "./screens/FinanceScreen";
import { InventoryScreen } from "./screens/InventoryScreen";
import { ReportsScreen } from "./screens/ReportsScreen";
import { SellScreen } from "./screens/SellScreen";
import { SettingsScreen } from "./screens/SettingsScreen";
import { TodayScreen } from "./screens/TodayScreen";

type Tab = "today" | "sell" | "inventory" | "more";
type Route = "customers" | "finance" | "reports" | "settings";

const TABS: BottomTabItem<Tab>[] = [
  { id: "today", label: "Today", icon: "stats-chart" },
  { id: "sell", label: "Sell", icon: "cart" },
  { id: "inventory", label: "Stock", icon: "cube" },
  { id: "more", label: "More", icon: "grid" },
];

const TAB_SUBTITLE: Record<Tab, string> = {
  today: "Today at a glance · this phone",
  sell: "Point of sale · this phone",
  inventory: "Products, units & stock",
  more: "Customers, finance & settings",
};

const ROUTE_TITLE: Record<Route, string> = {
  customers: "Customers",
  finance: "Finance",
  reports: "Reports",
  settings: "Settings",
};

export function StandaloneApp({ onUseShopPc }: { onUseShopPc: () => void }) {
  const [ready, setReady] = useState(false);
  const [shop, setShop] = useState<LocalShop | null>(null);
  const [signedIn, setSignedIn] = useState(false);
  const [shopName, setShopName] = useState("");
  const [username, setUsername] = useState("owner");
  const [pin, setPin] = useState("");
  const [tab, setTab] = useState<Tab>("today");
  const [route, setRoute] = useState<Route | null>(null);
  const [version, setVersion] = useState(0);
  const [busy, setBusy] = useState(false);
  const [soundOn, setSoundOn] = useState(true);

  const bump = () => setVersion((value) => value + 1);

  useEffect(() => {
    void initFeedback().then(() => setSoundOn(isSoundEnabled()));
    getShop()
      .then((saved) => {
        setShop(saved);
        if (saved) {
          setShopName(saved.name);
          setUsername(saved.username);
        }
      })
      .finally(() => setReady(true));
  }, []);

  const handleSetup = async () => {
    if (!shopName.trim() || pin.trim().length < 4) {
      Alert.alert("Shop setup", "Enter the shop name and a PIN of at least 4 digits.");
      void feedbackWarning();
      return;
    }
    setBusy(true);
    try {
      const next = {
        name: shopName.trim(),
        username: username.trim() || "owner",
        phone: null,
        address: null,
        pin: pin.trim(),
      };
      await saveShop(next);
      setShop({ name: next.name, username: next.username, phone: null, address: null });
      setSignedIn(true);
      setPin("");
      setTab("today");
      setRoute(null);
      bump();
      void feedbackSuccess();
    } catch (err) {
      void feedbackWarning();
      Alert.alert("Shop setup", (err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleLogin = async () => {
    if (!shop) return;
    const result = await verifyShopPin(username, pin);
    if (!result.ok) {
      void feedbackWarning();
      Alert.alert(
        "Sign in failed",
        result.retryAfterSeconds
          ? `Too many wrong PINs. Try again in ${result.retryAfterSeconds} seconds.`
          : "Username or PIN does not match this phone.",
      );
      return;
    }
    setSignedIn(true);
    setPin("");
    setTab("today");
    setRoute(null);
    bump();
    void feedbackSuccess();
  };

  const toggleSound = async () => {
    const next = !soundOn;
    setSoundOn(next);
    await setSoundEnabled(next);
    if (next) void feedbackPop();
  };

  const lock = () => {
    setSignedIn(false);
    setPin("");
    setRoute(null);
    setTab("today");
  };

  const headerActions = (
    <>
      <IconButton
        name={soundOn ? "volume-high" : "volume-mute"}
        label={soundOn ? "Mute sale sounds" : "Turn on sale sounds"}
        onPress={() => void toggleSound()}
      />
      <IconButton name="lock-closed-outline" label="Lock this shop" tone="danger" onPress={lock} />
    </>
  );

  if (!ready) {
    return (
      <AppScreen>
        <View style={styles.center}>
          <Text style={styles.loadingMark}>S</Text>
          <Text style={styles.loadingText}>Opening your shop…</Text>
        </View>
      </AppScreen>
    );
  }

  if (!shop || !signedIn) {
    return (
      <AppScreen>
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : undefined}
          style={{ flex: 1 }}
        >
          <ScrollView
            contentContainerStyle={styles.authScroll}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.authBrand}>
              <View style={styles.brandMark}>
                <Ionicons name="storefront" size={26} color={colors.white} />
              </View>
              <Text style={styles.authTitle}>{shop ? shop.name : "Set up this phone"}</Text>
              <Text style={styles.authSubtitle}>
                {shop
                  ? "Sign in with the PIN saved on this phone. Your sales stay on this phone."
                  : "Run the whole shop from this phone. No laptop or internet needed."}
              </Text>
            </View>

            <Card>
              <SectionTitle title={shop ? "Shop sign in" : "Create your shop"} />
              {!shop ? (
                <Field
                  label="Shop name"
                  icon="storefront-outline"
                  value={shopName}
                  onChangeText={setShopName}
                  placeholder="e.g. Amina Provisions"
                  autoCapitalize="words"
                />
              ) : null}
              <Field
                label="Username"
                icon="person-outline"
                value={username}
                onChangeText={setUsername}
                placeholder="owner"
                autoCapitalize="none"
                autoCorrect={false}
              />
              <Field
                label="PIN"
                icon="key-outline"
                value={pin}
                onChangeText={setPin}
                placeholder="At least 4 digits"
                secureTextEntry
                keyboardType="number-pad"
              />
              <Button
                label={shop ? "Sign in" : "Create shop on this phone"}
                onPress={() => void (shop ? handleLogin() : handleSetup())}
                loading={busy}
                icon="arrow-forward"
              />
            </Card>

            <TouchableOpacity onPress={onUseShopPc} style={styles.authLink}>
              <Ionicons name="desktop-outline" size={14} color={colors.muted} />
              <Text style={styles.authLinkText}>Connect to a shop PC instead</Text>
            </TouchableOpacity>
          </ScrollView>
        </KeyboardAvoidingView>
      </AppScreen>
    );
  }

  const openRoute = (next: Route) => setRoute(next);

  const renderRoute = () => {
    if (route === "customers") {
      return <CustomersScreen version={version} onChanged={bump} />;
    }
    if (route === "finance") {
      return <FinanceScreen version={version} onChanged={bump} />;
    }
    if (route === "reports") {
      return <ReportsScreen version={version} />;
    }
    if (route === "settings") {
      return (
        <SettingsScreen
          shop={shop}
          version={version}
          soundOn={soundOn}
          onToggleSound={() => void toggleSound()}
          onLock={lock}
          onShopUpdated={(next) => {
            setShop(next);
            setShopName(next.name);
            setUsername(next.username);
          }}
          onChanged={bump}
        />
      );
    }
    return null;
  };

  const moreHub = (
    <ScrollView contentContainerStyle={styles.moreScroll} showsVerticalScrollIndicator={false}>
      <Card>
        <View style={styles.moreBrandRow}>
          <View style={styles.moreBrandMark}>
            <Ionicons name="storefront" size={20} color={colors.white} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.moreShopName} numberOfLines={1}>
              {shop.name}
            </Text>
            <Text style={styles.moreShopMeta}>{shop.username} · offline-first · this phone</Text>
          </View>
        </View>
        <Divider />
        <MenuRow
          icon="people-outline"
          title="Customers"
          subtitle="Profiles, credit limits, ledger and payments"
          onPress={() => openRoute("customers")}
        />
        <MenuRow
          icon="cash-outline"
          title="Finance"
          subtitle="Purchases, suppliers and cashbook entries"
          onPress={() => openRoute("finance")}
        />
        <MenuRow
          icon="stats-chart-outline"
          title="Reports"
          subtitle="Sales, inventory value and cashbook summaries"
          onPress={() => openRoute("reports")}
        />
        <MenuRow
          icon="settings-outline"
          title="Settings"
          subtitle="Shop profile, PIN, staff and device preferences"
          onPress={() => openRoute("settings")}
        />
      </Card>

      <Card>
        <MenuRow
          icon={soundOn ? "volume-high-outline" : "volume-mute-outline"}
          title="Sale sounds"
          subtitle="Play a tone when items are added, removed or paid"
          badge={soundOn ? "On" : "Off"}
          onPress={() => void toggleSound()}
        />
        <MenuRow
          icon="lock-closed-outline"
          title="Lock this shop"
          subtitle="Ask for the PIN again before anyone can continue"
          tone="danger"
          onPress={lock}
        />
      </Card>

      <TouchableOpacity onPress={onUseShopPc} style={styles.authLink}>
        <Ionicons name="desktop-outline" size={14} color={colors.muted} />
        <Text style={styles.authLinkText}>Connect this phone to a shop PC</Text>
      </TouchableOpacity>
    </ScrollView>
  );

  return (
    <AppScreen style={{ paddingHorizontal: 0 }}>
      <View style={styles.contentWrap}>
        {route ? (
          <SubHeader
            title={ROUTE_TITLE[route]}
            subtitle={shop.name}
            onBack={() => setRoute(null)}
            right={<View style={styles.headerActions}>{headerActions}</View>}
          />
        ) : (
          <Header title={shop.name} subtitle={TAB_SUBTITLE[tab]} right={headerActions} />
        )}
        <View style={{ flex: 1 }}>
          <View style={[styles.pane, route !== null && styles.hidden]}>
            <View style={[styles.pane, tab !== "today" && styles.hidden]}>
              <TodayScreen
                shop={shop}
                version={version}
                onStartSale={() => setTab("sell")}
                onOpenInventory={() => setTab("inventory")}
                onOpenCustomers={() => openRoute("customers")}
                onOpenReports={() => openRoute("reports")}
                onOpenFinance={() => openRoute("finance")}
              />
            </View>
            <View style={[styles.pane, tab !== "sell" && styles.hidden]}>
              <SellScreen
                version={version}
                onCommitted={bump}
                onOpenCustomers={() => openRoute("customers")}
              />
            </View>
            <View style={[styles.pane, tab !== "inventory" && styles.hidden]}>
              <InventoryScreen version={version} onChanged={bump} />
            </View>
            <View style={[styles.pane, tab !== "more" && styles.hidden]}>{moreHub}</View>
          </View>
          {route !== null ? <View style={styles.pane}>{renderRoute()}</View> : null}
        </View>
      </View>

      {route ? null : (
        <BottomTabs
          items={TABS}
          active={tab}
          onSelect={(id) => {
            setTab(id);
          }}
        />
      )}
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.md,
  },
  loadingMark: {
    width: 58,
    height: 58,
    borderRadius: radius.lg,
    backgroundColor: colors.primary,
    color: colors.white,
    fontSize: 28,
    fontWeight: "900",
    textAlign: "center",
    lineHeight: 58,
    overflow: "hidden",
  },
  loadingText: {
    color: colors.muted,
    fontSize: font.small,
  },
  authScroll: {
    flexGrow: 1,
    justifyContent: "center",
    paddingVertical: spacing.xxl,
  },
  authBrand: {
    alignItems: "center",
    marginBottom: spacing.xl,
  },
  brandMark: {
    width: 62,
    height: 62,
    borderRadius: radius.xl,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: spacing.md,
    shadowColor: colors.primary,
    shadowOpacity: 0.4,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
  },
  authTitle: {
    color: colors.text,
    fontSize: font.title,
    fontWeight: "900",
    letterSpacing: -0.4,
    textAlign: "center",
  },
  authSubtitle: {
    color: colors.muted,
    fontSize: font.small,
    lineHeight: 19,
    textAlign: "center",
    marginTop: spacing.sm,
    maxWidth: 320,
  },
  authLink: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    marginTop: spacing.xl,
    padding: spacing.sm,
  },
  authLinkText: {
    color: colors.muted,
    fontSize: font.small,
    fontWeight: "600",
  },
  contentWrap: {
    flex: 1,
    paddingHorizontal: spacing.lg,
  },
  pane: {
    flex: 1,
  },
  hidden: {
    display: "none",
  },
  headerActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  moreScroll: {
    paddingBottom: spacing.xl,
    gap: spacing.md,
  },
  moreBrandRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  moreBrandMark: {
    width: 44,
    height: 44,
    borderRadius: radius.md,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  moreShopName: {
    color: colors.text,
    fontSize: font.body,
    fontWeight: "800",
  },
  moreShopMeta: {
    color: colors.muted,
    fontSize: font.tiny,
    marginTop: 2,
  },
});
