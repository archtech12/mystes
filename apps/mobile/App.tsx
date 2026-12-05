import AsyncStorage from "@react-native-async-storage/async-storage";
import { Ionicons } from "@expo/vector-icons";
import { CameraView, useCameraPermissions } from "expo-camera";
import React, { ReactNode, useEffect, useMemo, useState } from "react";
import {
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import {
  checkoutSale,
  getCashbookSummary,
  getProducts,
  getProductUnits,
  getSalesToday,
  MobileProduct,
  MobileProductUnit,
  pinLogin,
  setServerConfig,
  setUserToken,
  StaffUser,
  verifyServerPairing,
} from "./src/api";
import {
  feedbackPop,
  feedbackSuccess,
  feedbackWarning,
  initFeedback,
  isSoundEnabled,
  setSoundEnabled,
} from "./src/feedback";
import { explainUnusablePairingScan, parsePairingQrPayload } from "./src/pairing-qr";
import { StandaloneApp } from "./src/standalone/StandaloneApp";
import {
  AppScreen,
  Badge,
  BottomTabItem,
  BottomTabs,
  Button,
  Card,
  EmptyState,
  Field,
  Header,
  IconButton,
  Pill,
  SaleSuccessModal,
  SectionTitle,
  StatCard,
} from "./src/ui/components";
import { colors, font, radius, spacing } from "./src/ui/theme";

const STORAGE_SERVER_KEY = "stes_mobile_server_config";
const STORAGE_MODE_KEY = "stes_mobile_work_mode";

type WorkMode = "client" | "standalone";
type Tab = "today" | "sell" | "stock";
type CartItem = { product: MobileProduct; qty: number; unitId?: number };
type PaymentMethod = "CASH" | "TRANSFER" | "POS";
type SaleResult = { receiptNumber: string; total: number };

const TABS: BottomTabItem<Tab>[] = [
  { id: "today", label: "Today", icon: "stats-chart" },
  { id: "sell", label: "Sell", icon: "cart" },
  { id: "stock", label: "Stock", icon: "cube" },
];

const PAYMENT_METHODS: PaymentMethod[] = ["CASH", "TRANSFER", "POS"];

function money(value: number | string): string {
  return `₦${Number(value || 0).toLocaleString("en-NG")}`;
}

export default function App() {
  const [booting, setBooting] = useState(true);
  const [workMode, setWorkMode] = useState<WorkMode | null>(null);
  const [paired, setPaired] = useState(false);
  const [serverUrl, setServerUrl] = useState("http://192.168.1.10:8765");
  const [pairingToken, setPairingToken] = useState("");
  const [user, setUser] = useState<StaffUser | null>(null);
  const [username, setUsername] = useState("owner");
  const [pin, setPin] = useState("");
  const [tab, setTab] = useState<Tab>("today");

  const [salesToday, setSalesToday] = useState("0");
  const [orderCount, setOrderCount] = useState(0);
  const [cashBalance, setCashBalance] = useState("0");
  const [products, setProducts] = useState<MobileProduct[]>([]);
  const [allProducts, setAllProducts] = useState<MobileProduct[]>([]);
  const [unitsMap, setUnitsMap] = useState<Record<number, MobileProductUnit[]>>({});
  const [search, setSearch] = useState("");
  const [cart, setCart] = useState<CartItem[]>([]);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("CASH");
  const [busy, setBusy] = useState(false);
  const [soundOn, setSoundOn] = useState(true);
  const [sale, setSale] = useState<SaleResult | null>(null);

  const [scannerOpen, setScannerOpen] = useState(false);
  const [pairScannerOpen, setPairScannerOpen] = useState(false);
  const [scanLocked, setScanLocked] = useState(false);
  const [permission, requestPermission] = useCameraPermissions();

  useEffect(() => {
    void initFeedback().then(() => setSoundOn(isSoundEnabled()));
    Promise.all([AsyncStorage.getItem(STORAGE_MODE_KEY), AsyncStorage.getItem(STORAGE_SERVER_KEY)])
      .then(([mode, raw]) => {
        if (mode === "standalone") {
          setWorkMode("standalone");
          return;
        }
        if (mode === "client" || raw) setWorkMode("client");
        if (raw) {
          const parsed = JSON.parse(raw) as { serverUrl: string; pairingToken: string };
          setServerUrl(parsed.serverUrl);
          setPairingToken(parsed.pairingToken);
          setServerConfig(parsed);
          setPaired(true);
        }
      })
      .catch(() => undefined)
      .finally(() => setBooting(false));
  }, []);

  useEffect(() => {
    if (!user) return;
    const timer = setTimeout(() => {
      getProducts(search)
        .then(setProducts)
        .catch(() => undefined);
    }, 250);
    return () => clearTimeout(timer);
  }, [search, user]);

  const chooseMode = async (mode: WorkMode) => {
    await AsyncStorage.setItem(STORAGE_MODE_KEY, mode);
    setWorkMode(mode);
  };

  const pairWith = async (cfg: { serverUrl: string; pairingToken: string }) => {
    setBusy(true);
    try {
      const next = { serverUrl: cfg.serverUrl.trim(), pairingToken: cfg.pairingToken.trim() };
      setServerUrl(next.serverUrl);
      setPairingToken(next.pairingToken);
      setServerConfig(next);
      await verifyServerPairing();
      await AsyncStorage.setItem(STORAGE_SERVER_KEY, JSON.stringify(next));
      setPaired(true);
      void feedbackSuccess();
    } catch (err) {
      void feedbackWarning();
      Alert.alert("Connection failed", (err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handlePairServer = () => pairWith({ serverUrl, pairingToken });

  const handleLogin = async () => {
    setBusy(true);
    try {
      const res = await pinLogin(username.trim(), pin.trim());
      setUserToken(res.token);
      setUser(res.user);
      setPin("");
      setSearch("");
      setTab("today");
      await refreshData();
      void feedbackSuccess();
    } catch (err) {
      void feedbackWarning();
      Alert.alert("Sign in failed", (err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const refreshData = async () => {
    try {
      const [sales, cash, all] = await Promise.all([
        getSalesToday(),
        getCashbookSummary(),
        getProducts(""),
      ]);
      setSalesToday(sales.total_revenue);
      setOrderCount(sales.order_count);
      setCashBalance(cash.net_cash_balance);
      setAllProducts(all);
      setProducts(search.trim() ? await getProducts(search) : all);
    } catch {
      // keep the last known values when the shop PC is briefly unreachable
    }
  };

  const addToCart = async (product: MobileProduct) => {
    if (product.total_quantity_on_hand <= 0) {
      void feedbackWarning();
      Alert.alert("Out of stock", `${product.name} has no stock left.`);
      return;
    }
    const existing = cart.find((item) => item.product.id === product.id);
    if (existing && existing.qty + 1 > product.total_quantity_on_hand) {
      void feedbackWarning();
      Alert.alert("Stock limit", `Only ${product.total_quantity_on_hand} left of ${product.name}.`);
      return;
    }

    let unitId = product.default_sale_unit_id ?? undefined;
    try {
      const units = unitsMap[product.id] ?? (await getProductUnits(product.id));
      setUnitsMap((prev) => ({ ...prev, [product.id]: units }));
      const preferred =
        units.find((unit) => unit.id === unitId && unit.is_active && unit.is_sales_unit) ??
        units.find((unit) => unit.is_active && unit.is_sales_unit);
      if (preferred) unitId = preferred.id;
    } catch {
      // fall back to the base product price
    }

    void feedbackPop();
    setCart((prev) => {
      const found = prev.find((item) => item.product.id === product.id);
      if (found) {
        return prev.map((item) =>
          item.product.id === product.id ? { ...item, qty: item.qty + 1 } : item,
        );
      }
      return [...prev, { product, qty: 1, unitId }];
    });
  };

  const updateCartQty = (productId: number, delta: number) => {
    const line = cart.find((item) => item.product.id === productId);
    if (!line) return;
    if (delta > 0 && line.qty + delta > line.product.total_quantity_on_hand) {
      void feedbackWarning();
      Alert.alert("Stock limit", `Only ${line.product.total_quantity_on_hand} available.`);
      return;
    }
    if (delta > 0) void feedbackPop();
    setCart((prev) =>
      prev
        .map((item) => (item.product.id === productId ? { ...item, qty: item.qty + delta } : item))
        .filter((item) => item.qty > 0),
    );
  };

  const cycleCartUnit = (productId: number) => {
    const activeUnits = (unitsMap[productId] ?? []).filter(
      (unit) => unit.is_active && unit.is_sales_unit,
    );
    if (activeUnits.length <= 1) return;
    void feedbackPop();
    setCart((prev) =>
      prev.map((item) => {
        if (item.product.id !== productId) return item;
        const index = activeUnits.findIndex((unit) => unit.id === item.unitId);
        const next = activeUnits[(index + 1) % activeUnits.length];
        return { ...item, unitId: next.id };
      }),
    );
  };

  const getLineUnitLabel = (entry: CartItem) => {
    const unit = (unitsMap[entry.product.id] ?? []).find((item) => item.id === entry.unitId);
    return unit?.unit_code ?? entry.product.unit_of_measure;
  };

  const getLineUnitPrice = (entry: CartItem) => {
    const unit = (unitsMap[entry.product.id] ?? []).find((item) => item.id === entry.unitId);
    if (unit?.selling_price != null) return Number(unit.selling_price);
    const factor = Number(unit?.base_quantity_per_unit ?? 1);
    return Number(entry.product.selling_price) * factor;
  };

  const cartTotal = cart.reduce((sum, item) => sum + getLineUnitPrice(item) * item.qty, 0);
  const cartCount = cart.reduce((sum, item) => sum + item.qty, 0);
  const lowStock = useMemo(
    () =>
      allProducts
        .filter((product) => product.total_quantity_on_hand <= product.reorder_level)
        .sort((a, b) => a.total_quantity_on_hand - b.total_quantity_on_hand),
    [allProducts],
  );
  const averageSale = orderCount > 0 ? Number(salesToday) / orderCount : 0;

  const handleCheckout = async () => {
    if (cart.length === 0) return;
    setBusy(true);
    try {
      const receipt = await checkoutSale(
        cart.map((item) => ({
          product_id: item.product.id,
          quantity: item.qty,
          product_unit_id: item.unitId,
        })),
        paymentMethod,
        cartTotal,
      );
      setCart([]);
      setSale({
        receiptNumber: receipt.receipt_number,
        total: Number(receipt.total_amount),
      });
      await refreshData();
      void feedbackSuccess();
    } catch (err) {
      void feedbackWarning();
      Alert.alert("Checkout failed", (err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const ensureCamera = async (purpose: string) => {
    if (permission?.granted) return true;
    const res = await requestPermission();
    if (!res.granted) {
      Alert.alert("Camera permission needed", purpose);
      return false;
    }
    return true;
  };

  const openPairingScanner = async () => {
    const ok = await ensureCamera("Allow camera access to scan the shop pairing QR code.");
    if (!ok) return;
    setScanLocked(false);
    setPairScannerOpen(true);
  };

  const handlePairingQr = ({ data }: { data: string }) => {
    if (scanLocked) return;
    setScanLocked(true);
    const parsed = parsePairingQrPayload(data);
    if (!parsed) {
      void feedbackWarning();
      Alert.alert("Not a pairing code", explainUnusablePairingScan(data), [
        { text: "Try again", onPress: () => setScanLocked(false) },
      ]);
      return;
    }
    setPairScannerOpen(false);
    void pairWith(parsed);
  };

  const openScanner = async () => {
    const ok = await ensureCamera("Allow camera access to scan product barcodes.");
    if (!ok) return;
    setScanLocked(false);
    setScannerOpen(true);
  };

  const handleBarcodeScanned = async ({ data }: { data: string }) => {
    if (scanLocked) return;
    setScanLocked(true);
    setScannerOpen(false);
    const code = data.trim();
    setSearch(code);
    try {
      const matches = await getProducts(code);
      setProducts(matches);
      const exact = matches.find(
        (product) =>
          (product.barcode && product.barcode.toLowerCase() === code.toLowerCase()) ||
          product.sku.toLowerCase() === code.toLowerCase(),
      );
      if (tab === "sell" && (exact || matches.length === 1)) {
        await addToCart(exact ?? matches[0]);
      } else if (matches.length === 0) {
        void feedbackWarning();
        Alert.alert("Product not found", `No product matched barcode ${code}.`);
      }
    } catch (err) {
      void feedbackWarning();
      Alert.alert("Scan failed", (err as Error).message);
    }
  };

  const toggleSound = async () => {
    const next = !soundOn;
    setSoundOn(next);
    await setSoundEnabled(next);
    if (next) void feedbackPop();
  };

  const lockApp = () => {
    setUser(null);
    setUserToken(null);
    setCart([]);
    setSale(null);
    setPin("");
  };

  if (booting) {
    return (
      <AppScreen>
        <View style={styles.center}>
          <Text style={styles.loadingMark}>S</Text>
          <Text style={styles.loadingText}>Opening STES…</Text>
        </View>
      </AppScreen>
    );
  }

  if (workMode === "standalone") {
    return (
      <StandaloneApp
        onUseShopPc={() => {
          void chooseMode("client");
        }}
      />
    );
  }

  if (!workMode) {
    return (
      <AuthLayout
        title="STES Mobile"
        subtitle="Use this phone with the shop computer, or run the whole shop on the phone when there is no laptop."
        icon="phone-portrait-outline"
      >
        <Card style={{ gap: spacing.sm }}>
          <Button
            label="Connect to shop PC"
            icon="desktop-outline"
            onPress={() => {
              void chooseMode("client");
            }}
          />
          <Button
            label="This phone is the shop"
            icon="storefront-outline"
            variant="secondary"
            onPress={() => {
              void chooseMode("standalone");
            }}
          />
          <Text style={styles.mutedNote}>
            Both modes keep working offline. The PC mode shares stock and sales with the shop
            computer over Wi-Fi.
          </Text>
        </Card>
      </AuthLayout>
    );
  }

  if (!paired) {
    return (
      <AuthLayout
        title="Connect to shop PC"
        subtitle="Scan the Pair STES Mobile code in STES Desktop → Settings → Deployment & LAN. The phone and PC must share the same Wi-Fi."
        icon="wifi-outline"
      >
        <Card style={{ gap: spacing.sm }}>
          <Button
            label="Scan pairing QR"
            icon="qr-code-outline"
            onPress={openPairingScanner}
            disabled={busy}
          />
          <Text style={styles.dividerLabel}>or enter the details</Text>
          <Field
            label="Shop PC address"
            icon="desktop-outline"
            value={serverUrl}
            onChangeText={setServerUrl}
            placeholder="http://192.168.1.10:8765"
            autoCapitalize="none"
            autoCorrect={false}
          />
          <Field
            label="Pairing token"
            icon="key-outline"
            value={pairingToken}
            onChangeText={setPairingToken}
            placeholder="Shown under the QR code"
            autoCapitalize="none"
            autoCorrect={false}
          />
          <Button
            label={busy ? "Connecting…" : "Pair with shop PC"}
            icon="link-outline"
            onPress={handlePairServer}
            loading={busy}
          />
          <Button
            label="Run the shop on this phone instead"
            variant="ghost"
            onPress={() => {
              void chooseMode("standalone");
            }}
          />
        </Card>
        <Scanner
          visible={pairScannerOpen}
          mode="qr"
          hint="Point the camera at the STES pairing QR"
          onClose={() => setPairScannerOpen(false)}
          onScanned={handlePairingQr}
        />
      </AuthLayout>
    );
  }

  if (!user) {
    return (
      <AuthLayout
        title="Staff sign in"
        subtitle="Enter your STES username and PIN to start selling on this phone."
        icon="person-outline"
      >
        <Card style={{ gap: spacing.sm }}>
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
            placeholder="Your 4–6 digit PIN"
            secureTextEntry
            keyboardType="number-pad"
          />
          <Button
            label={busy ? "Signing in…" : "Sign in"}
            icon="arrow-forward"
            onPress={handleLogin}
            loading={busy}
          />
          <View style={styles.linkRow}>
            <TouchableOpacity onPress={() => setPaired(false)}>
              <Text style={styles.linkText}>Change shop PC</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => {
                void chooseMode("standalone");
              }}
            >
              <Text style={styles.linkText}>Use this phone offline</Text>
            </TouchableOpacity>
          </View>
        </Card>
      </AuthLayout>
    );
  }

  const renderList = () => (
    <View style={{ flex: 1 }}>
      <View style={styles.searchRow}>
        <Field
          icon="search"
          placeholder="Search name, SKU, or barcode"
          value={search}
          onChangeText={setSearch}
          style={{ flex: 1, marginBottom: 0 }}
          autoCorrect={false}
        />
        <IconButton name="scan-outline" label="Scan barcode" onPress={openScanner} size={21} />
      </View>

      <FlatList
        data={products}
        keyExtractor={(item) => String(item.id)}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: spacing.md }}
        ListEmptyComponent={
          <EmptyState
            icon="cube-outline"
            title={search ? "No matching products" : "No products yet"}
            message={
              search
                ? "Try a different name, SKU, or barcode."
                : "Add products on the shop PC, then pull to refresh here."
            }
          />
        }
        renderItem={({ item }) => {
          const outOfStock = item.total_quantity_on_hand <= 0;
          const low = item.total_quantity_on_hand <= item.reorder_level;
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
                  {item.sku} · {item.total_quantity_on_hand} {item.unit_of_measure}
                </Text>
                <Text style={styles.productPrice}>{money(item.selling_price)}</Text>
              </View>

              {tab === "sell" ? (
                <TouchableOpacity
                  onPress={() => {
                    void addToCart(item);
                  }}
                  disabled={outOfStock}
                  accessibilityLabel={`Add ${item.name} to sale`}
                  style={[styles.addButton, outOfStock && { opacity: 0.35 }]}
                >
                  <Ionicons name="add" size={22} color={colors.white} />
                </TouchableOpacity>
              ) : (
                <Text style={styles.stockValue}>
                  {item.total_quantity_on_hand} {item.unit_of_measure}
                </Text>
              )}
            </View>
          );
        }}
      />
    </View>
  );

  const renderToday = () => (
    <ScrollView contentContainerStyle={styles.todayScroll} showsVerticalScrollIndicator={false}>
      <View style={styles.heroCard}>
        <View style={styles.heroTop}>
          <View>
            <Text style={styles.heroLabel}>Today's sales</Text>
            <Text style={styles.heroValue}>{money(salesToday)}</Text>
          </View>
          <View style={styles.heroIcon}>
            <Ionicons name="trending-up" size={22} color={colors.white} />
          </View>
        </View>
        <View style={styles.heroMetaRow}>
          <View style={styles.heroMeta}>
            <Text style={styles.heroMetaValue}>{orderCount}</Text>
            <Text style={styles.heroMetaLabel}>Orders</Text>
          </View>
          <View style={styles.heroDivider} />
          <View style={styles.heroMeta}>
            <Text style={styles.heroMetaValue}>{money(averageSale)}</Text>
            <Text style={styles.heroMetaLabel}>Average sale</Text>
          </View>
          <View style={styles.heroDivider} />
          <View style={styles.heroMeta}>
            <Text style={styles.heroMetaValue}>{allProducts.length}</Text>
            <Text style={styles.heroMetaLabel}>Products</Text>
          </View>
        </View>
      </View>

      <View style={styles.statRow}>
        <StatCard
          label="Cashbook"
          value={money(cashBalance)}
          icon="wallet-outline"
          tone="sky"
          hint="Net balance"
        />
        <StatCard
          label="Low stock"
          value={String(lowStock.length)}
          icon="alert-circle-outline"
          tone={lowStock.length > 0 ? "warning" : "primary"}
          hint={lowStock.length > 0 ? "Needs restocking" : "All healthy"}
        />
      </View>

      <View style={styles.actionRow}>
        <Button
          label="Start a sale"
          icon="cart-outline"
          onPress={() => setTab("sell")}
          style={{ flex: 1 }}
        />
        <Button
          label="Refresh"
          icon="refresh-outline"
          variant="secondary"
          onPress={() => {
            void refreshData();
          }}
          style={{ flex: 1 }}
        />
      </View>

      <View>
        <SectionTitle
          title="Low stock watchlist"
          right={
            <Badge
              label={String(lowStock.length)}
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
                  {product.sku} · reorder at {product.reorder_level} {product.unit_of_measure}
                </Text>
              </View>
              <Badge
                label={`${product.total_quantity_on_hand} ${product.unit_of_measure}`}
                tone={product.total_quantity_on_hand <= 0 ? "danger" : "warning"}
              />
            </Card>
          ))
        )}
      </View>
    </ScrollView>
  );

  const renderSale = () => (
    <View style={{ flex: 1 }}>
      {renderList()}

      {cart.length > 0 ? (
        <Card style={styles.cartPanel}>
          <View style={styles.cartHeader}>
            <View>
              <Text style={styles.cartTitle}>Current sale</Text>
              <Text style={styles.cartSubtitle}>
                {cartCount} item{cartCount === 1 ? "" : "s"}
              </Text>
            </View>
            <TouchableOpacity onPress={() => setCart([])}>
              <Text style={styles.clearText}>Clear</Text>
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.cartScroll} showsVerticalScrollIndicator={false}>
            {cart.map((entry) => {
              const activeUnits = (unitsMap[entry.product.id] ?? []).filter(
                (unit) => unit.is_active && unit.is_sales_unit,
              );
              return (
                <View key={entry.product.id} style={styles.cartRow}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.cartName} numberOfLines={1}>
                      {entry.product.name}
                    </Text>
                    <View style={styles.cartMetaRow}>
                      <TouchableOpacity
                        onPress={() => cycleCartUnit(entry.product.id)}
                        style={styles.unitPill}
                      >
                        <Text style={styles.unitPillText}>
                          {getLineUnitLabel(entry)}
                          {activeUnits.length > 1 ? " ▾" : ""}
                        </Text>
                      </TouchableOpacity>
                      <Text style={styles.cartLineTotal}>
                        {money(getLineUnitPrice(entry) * entry.qty)}
                      </Text>
                    </View>
                  </View>
                  <View style={styles.qtyControls}>
                    <TouchableOpacity
                      style={styles.qtyButton}
                      onPress={() => updateCartQty(entry.product.id, -1)}
                    >
                      <Ionicons name="remove" size={15} color={colors.text} />
                    </TouchableOpacity>
                    <Text style={styles.qtyValue}>{entry.qty}</Text>
                    <TouchableOpacity
                      style={styles.qtyButton}
                      onPress={() => updateCartQty(entry.product.id, 1)}
                    >
                      <Ionicons name="add" size={15} color={colors.text} />
                    </TouchableOpacity>
                  </View>
                </View>
              );
            })}
          </ScrollView>

          <View style={styles.paymentRow}>
            {PAYMENT_METHODS.map((method) => (
              <Pill
                key={method}
                label={method}
                active={paymentMethod === method}
                onPress={() => setPaymentMethod(method)}
              />
            ))}
          </View>

          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>Total</Text>
            <Text style={styles.totalValue}>{money(cartTotal)}</Text>
          </View>
          <Button
            label={busy ? "Completing sale…" : `Checkout · ${money(cartTotal)}`}
            icon="checkmark-circle-outline"
            onPress={handleCheckout}
            loading={busy}
          />
        </Card>
      ) : null}
    </View>
  );

  return (
    <AppScreen style={{ paddingHorizontal: 0 }}>
      <View style={styles.contentWrap}>
        <Header
          title="STES Mobile"
          subtitle={`${user.full_name} · ${user.role}`}
          right={
            <>
              <IconButton
                name={soundOn ? "volume-high" : "volume-mute"}
                label={soundOn ? "Mute sale sounds" : "Turn on sale sounds"}
                onPress={toggleSound}
              />
              <IconButton
                name="lock-closed-outline"
                label="Lock this phone"
                tone="danger"
                onPress={lockApp}
              />
            </>
          }
        />
        <View style={{ flex: 1 }}>
          {tab === "today" ? renderToday() : tab === "sell" ? renderSale() : renderList()}
        </View>
      </View>

      <BottomTabs
        items={TABS.map((item) => ({
          ...item,
          badge: item.id === "sell" ? cartCount : undefined,
        }))}
        active={tab}
        onSelect={(id) => {
          setTab(id);
          void refreshData();
        }}
      />

      <Scanner
        visible={scannerOpen}
        hint="Point the camera at a product barcode"
        onClose={() => setScannerOpen(false)}
        onScanned={handleBarcodeScanned}
      />

      <SaleSuccessModal
        visible={Boolean(sale)}
        receiptNumber={sale?.receiptNumber}
        total={sale?.total ?? 0}
        hint="The shop PC recorded the sale and updated stock."
        onNext={() => {
          setSale(null);
          setTab("sell");
        }}
        onDone={() => {
          setSale(null);
          setTab("today");
        }}
      />
    </AppScreen>
  );
}

function AuthLayout({
  title,
  subtitle,
  icon,
  children,
}: {
  title: string;
  subtitle: string;
  icon: keyof typeof Ionicons.glyphMap;
  children: ReactNode;
}) {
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
              <Ionicons name={icon} size={26} color={colors.white} />
            </View>
            <Text style={styles.authTitle}>{title}</Text>
            <Text style={styles.authSubtitle}>{subtitle}</Text>
          </View>
          {children}
        </ScrollView>
      </KeyboardAvoidingView>
    </AppScreen>
  );
}

function Scanner({
  visible,
  hint,
  mode,
  onClose,
  onScanned,
}: {
  visible: boolean;
  hint: string;
  mode?: "qr";
  onClose: () => void;
  onScanned: (event: { data: string }) => void;
}) {
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={styles.scannerScreen}>
        <SafeAreaView style={{ flex: 1 }}>
          <CameraView
            style={{ flex: 1 }}
            facing="back"
            barcodeScannerSettings={mode === "qr" ? { barcodeTypes: ["qr"] } : undefined}
            onBarcodeScanned={onScanned}
          />
          <View style={styles.scannerFooter}>
            <Text style={styles.scannerHint}>{hint}</Text>
            <Button label="Close scanner" icon="close" variant="danger" onPress={onClose} />
          </View>
        </SafeAreaView>
      </View>
    </Modal>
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
    maxWidth: 340,
  },
  mutedNote: {
    color: colors.faint,
    fontSize: font.small,
    lineHeight: 17,
    textAlign: "center",
  },
  dividerLabel: {
    color: colors.faint,
    fontSize: font.tiny,
    fontWeight: "700",
    textAlign: "center",
    textTransform: "uppercase",
    letterSpacing: 1,
    marginVertical: spacing.xs,
  },
  linkRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: spacing.md,
    marginTop: spacing.xs,
  },
  linkText: {
    color: colors.muted,
    fontSize: font.small,
    fontWeight: "600",
  },
  contentWrap: {
    flex: 1,
    paddingHorizontal: spacing.lg,
  },
  todayScroll: {
    paddingBottom: spacing.xl,
    gap: spacing.md,
  },
  heroCard: {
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
    fontSize: 32,
    fontWeight: "900",
    marginTop: 4,
    letterSpacing: -0.8,
  },
  heroIcon: {
    width: 44,
    height: 44,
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
    color: "rgba(255,255,255,0.65)",
    fontSize: font.tiny,
    marginTop: 1,
  },
  heroDivider: {
    width: 1,
    height: 26,
    backgroundColor: "rgba(255,255,255,0.18)",
    marginHorizontal: spacing.sm,
  },
  statRow: {
    flexDirection: "row",
    gap: spacing.md,
  },
  actionRow: {
    flexDirection: "row",
    gap: spacing.md,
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
  stockValue: {
    color: colors.muted,
    fontSize: font.small,
    fontWeight: "800",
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
    maxHeight: 148,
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
  cartMetaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    marginTop: 3,
  },
  cartLineTotal: {
    color: colors.muted,
    fontSize: font.tiny,
  },
  unitPill: {
    backgroundColor: "rgba(56, 189, 248, 0.14)",
    borderRadius: radius.sm,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  unitPillText: {
    color: colors.sky,
    fontSize: 10,
    fontWeight: "800",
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
    gap: spacing.sm,
    marginTop: spacing.md,
    marginBottom: spacing.sm,
  },
  totalRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: spacing.sm,
  },
  totalLabel: {
    color: colors.muted,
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
});
