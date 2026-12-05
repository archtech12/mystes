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
  feedbackPop,
  feedbackSuccess,
  feedbackWarning,
  initFeedback,
  isSoundEnabled,
  setSoundEnabled,
} from "../feedback";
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
} from "../ui/components";
import { colors, font, radius, spacing } from "../ui/theme";
import {
  addProduct,
  adjustStock,
  checkout,
  findByBarcode,
  getShop,
  listProducts,
  LocalProduct,
  LocalShop,
  saveShop,
  todaySummary,
  verifyShopPin,
} from "./db";

type Tab = "today" | "sell" | "products";
type CartItem = { product: LocalProduct; qty: number };
type PaymentMethod = "CASH" | "TRANSFER" | "POS";
type SaleResult = { receiptNumber: string; total: number };

const TABS: BottomTabItem<Tab>[] = [
  { id: "today", label: "Today", icon: "stats-chart" },
  { id: "sell", label: "Sell", icon: "cart" },
  { id: "products", label: "Products", icon: "cube" },
];

const PAYMENT_METHODS: PaymentMethod[] = ["CASH", "TRANSFER", "POS"];

function money(value: number): string {
  return `₦${Number(value || 0).toLocaleString("en-NG")}`;
}

export function StandaloneApp({ onUseShopPc }: { onUseShopPc: () => void }) {
  const [ready, setReady] = useState(false);
  const [shop, setShop] = useState<LocalShop | null>(null);
  const [signedIn, setSignedIn] = useState(false);
  const [shopName, setShopName] = useState("");
  const [username, setUsername] = useState("owner");
  const [pin, setPin] = useState("");
  const [tab, setTab] = useState<Tab>("today");
  const [products, setProducts] = useState<LocalProduct[]>([]);
  const [allProducts, setAllProducts] = useState<LocalProduct[]>([]);
  const [search, setSearch] = useState("");
  const [cart, setCart] = useState<CartItem[]>([]);
  const [payment, setPayment] = useState<PaymentMethod>("CASH");
  const [summary, setSummary] = useState({ total: 0, orders: 0, lowStock: 0 });
  const [newName, setNewName] = useState("");
  const [newPrice, setNewPrice] = useState("");
  const [newQty, setNewQty] = useState("");
  const [newBarcode, setNewBarcode] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [soundOn, setSoundOn] = useState(true);
  const [sale, setSale] = useState<SaleResult | null>(null);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [scanLocked, setScanLocked] = useState(false);
  const [permission, requestPermission] = useCameraPermissions();

  const refresh = async (term = search) => {
    const [all, today] = await Promise.all([listProducts(""), todaySummary()]);
    setAllProducts(all);
    setSummary(today);
    setProducts(term.trim() ? await listProducts(term) : all);
  };

  useEffect(() => {
    void initFeedback().then(() => setSoundOn(isSoundEnabled()));
    getShop()
      .then((saved) => {
        setShop(saved);
        if (saved) setShopName(saved.name);
      })
      .finally(() => setReady(true));
  }, []);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 3500);
    return () => clearTimeout(timer);
  }, [notice]);

  const handleSetup = async () => {
    if (!shopName.trim() || pin.trim().length < 4) {
      Alert.alert("Shop setup", "Enter the shop name and a PIN of at least 4 digits.");
      return;
    }
    setBusy(true);
    try {
      const next = { name: shopName.trim(), username: username.trim() || "owner", pin: pin.trim() };
      await saveShop(next);
      setShop({ name: next.name, username: next.username });
      setSignedIn(true);
      setPin("");
      await refresh("");
      void feedbackSuccess();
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
    await refresh("");
    void feedbackSuccess();
  };

  const handleAddProduct = async () => {
    const price = Number(newPrice);
    const quantity = Number(newQty || "0");
    if (
      !newName.trim() ||
      !Number.isFinite(price) ||
      price < 0 ||
      !Number.isFinite(quantity) ||
      quantity < 0
    ) {
      Alert.alert("Product", "Enter a name, a price, and a stock quantity.");
      return;
    }
    setBusy(true);
    try {
      await addProduct({ name: newName, sellingPrice: price, quantity, barcode: newBarcode });
      setNewName("");
      setNewPrice("");
      setNewQty("");
      setNewBarcode("");
      setFormOpen(false);
      setNotice("Product added to this phone.");
      await refresh();
      void feedbackPop();
    } catch (err) {
      void feedbackWarning();
      Alert.alert("Product", (err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const addToCart = (product: LocalProduct) => {
    if (product.quantity <= 0) {
      void feedbackWarning();
      Alert.alert("Out of stock", `${product.name} has no stock left on this phone.`);
      return;
    }
    const existing = cart.find((item) => item.product.id === product.id);
    if (existing && existing.qty + 1 > product.quantity) {
      void feedbackWarning();
      Alert.alert("Stock limit", `Only ${product.quantity} ${product.unit} of ${product.name} available.`);
      return;
    }
    void feedbackPop();
    setCart((prev) => {
      const found = prev.find((item) => item.product.id === product.id);
      if (found) {
        return prev.map((item) =>
          item.product.id === product.id ? { ...item, qty: item.qty + 1 } : item,
        );
      }
      return [...prev, { product, qty: 1 }];
    });
  };

  const changeQty = (productId: number, delta: number) => {
    const line = cart.find((item) => item.product.id === productId);
    if (!line) return;
    if (delta > 0 && line.qty + delta > line.product.quantity) {
      void feedbackWarning();
      Alert.alert("Stock limit", `Only ${line.product.quantity} ${line.product.unit} available.`);
      return;
    }
    if (delta > 0) void feedbackPop();
    setCart((prev) =>
      prev
        .map((item) => (item.product.id === productId ? { ...item, qty: item.qty + delta } : item))
        .filter((item) => item.qty > 0),
    );
  };

  const clearCart = () => setCart([]);

  const handleCheckout = async () => {
    if (cart.length === 0) return;
    setBusy(true);
    try {
      const receipt = await checkout(cart, payment);
      setCart([]);
      setSale(receipt);
      await refresh("");
      void feedbackSuccess();
    } catch (err) {
      void feedbackWarning();
      Alert.alert("Checkout", (err as Error).message);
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
    const code = data.trim();
    const product = await findByBarcode(code);
    if (!product) {
      setNewBarcode(code);
      setTab("products");
      setFormOpen(true);
      Alert.alert("New barcode", "No product uses that code yet. Add it below.");
      return;
    }
    if (tab === "sell") addToCart(product);
    else {
      setSearch(code);
      await refresh(code);
    }
  };

  const toggleSound = async () => {
    const next = !soundOn;
    setSoundOn(next);
    await setSoundEnabled(next);
    if (next) void feedbackPop();
  };

  const cartTotal = cart.reduce((sum, item) => sum + item.product.selling_price * item.qty, 0);
  const cartCount = cart.reduce((sum, item) => sum + item.qty, 0);
  const lowStock = useMemo(
    () =>
      allProducts
        .filter((product) => product.quantity <= product.reorder_level)
        .sort((a, b) => a.quantity - b.quantity),
    [allProducts],
  );
  const averageSale = summary.orders > 0 ? summary.total / summary.orders : 0;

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
                  : "Run the shop from this phone. No laptop or internet needed."}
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
                onPress={shop ? handleLogin : handleSetup}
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

  const renderTab = () => {
    if (tab === "today") {
      return (
        <ScrollView
          contentContainerStyle={styles.todayScroll}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.heroCard}>
            <View style={styles.heroTop}>
              <View>
                <Text style={styles.heroLabel}>Today's sales</Text>
                <Text style={styles.heroValue}>{money(summary.total)}</Text>
              </View>
              <View style={styles.heroIcon}>
                <Ionicons name="trending-up" size={22} color={colors.white} />
              </View>
            </View>
            <View style={styles.heroMetaRow}>
              <View style={styles.heroMeta}>
                <Text style={styles.heroMetaValue}>{summary.orders}</Text>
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
              label="Orders"
              value={String(summary.orders)}
              icon="receipt-outline"
              tone="sky"
              hint="Completed today"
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
              label="Add product"
              icon="add"
              variant="secondary"
              onPress={() => {
                setFormOpen(true);
                setTab("products");
              }}
              style={{ flex: 1 }}
            />
          </View>

          <View>
            <SectionTitle
              title="Low stock watchlist"
              right={<Badge label={`${lowStock.length}`} tone={lowStock.length > 0 ? "warning" : "success"} />}
            />
            {lowStock.length === 0 ? (
              <Card style={styles.quietCard}>
                <Ionicons name="checkmark-circle" size={18} color={colors.primary} />
                <Text style={styles.quietText}>Every product is above its reorder level.</Text>
              </Card>
            ) : (
              lowStock.slice(0, 5).map((product) => (
                <Card key={product.id} style={styles.watchRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.watchName} numberOfLines={1}>
                      {product.name}
                    </Text>
                    <Text style={styles.watchMeta}>
                      {product.sku} · reorder at {product.reorder_level} {product.unit}
                    </Text>
                  </View>
                  <Badge
                    label={`${product.quantity} ${product.unit}`}
                    tone={product.quantity <= 0 ? "danger" : "warning"}
                  />
                </Card>
              ))
            )}
          </View>
        </ScrollView>
      );
    }

    return (
      <View style={{ flex: 1 }}>
        <View style={styles.searchRow}>
          <Field
            icon="search"
            placeholder="Search name, SKU, or barcode"
            value={search}
            onChangeText={(text) => {
              setSearch(text);
              void refresh(text);
            }}
            style={{ flex: 1, marginBottom: 0 }}
            autoCorrect={false}
          />
          <IconButton name="scan-outline" label="Scan barcode" onPress={openScanner} size={21} />
        </View>

        {notice ? (
          <View style={styles.notice}>
            <Ionicons name="checkmark-circle" size={15} color={colors.primary} />
            <Text style={styles.noticeText}>{notice}</Text>
          </View>
        ) : null}

        {tab === "products" ? (
          <View style={{ marginBottom: spacing.sm }}>
            {formOpen ? (
              <Card style={styles.formCard}>
                <SectionTitle
                  title="New product"
                  right={
                    <TouchableOpacity onPress={() => setFormOpen(false)}>
                      <Text style={styles.cancelText}>Cancel</Text>
                    </TouchableOpacity>
                  }
                />
                <Field
                  placeholder="Product name"
                  value={newName}
                  onChangeText={setNewName}
                  autoCapitalize="words"
                />
                <View style={styles.twoColumn}>
                  <Field
                    placeholder="Selling price"
                    value={newPrice}
                    onChangeText={setNewPrice}
                    keyboardType="decimal-pad"
                    style={{ flex: 1 }}
                  />
                  <Field
                    placeholder="Opening stock"
                    value={newQty}
                    onChangeText={setNewQty}
                    keyboardType="decimal-pad"
                    style={{ flex: 1 }}
                  />
                </View>
                <Field
                  placeholder="Barcode (optional)"
                  value={newBarcode}
                  onChangeText={setNewBarcode}
                  autoCapitalize="none"
                  autoCorrect={false}
                />
                <Button label="Add product" icon="add" onPress={handleAddProduct} loading={busy} />
              </Card>
            ) : (
              <Button
                label="Add a product"
                icon="add"
                variant="secondary"
                onPress={() => setFormOpen(true)}
              />
            )}
          </View>
        ) : null}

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
                  : "Add your first product to start selling from this phone."
              }
              actionLabel={search ? undefined : "Add a product"}
              onAction={search ? undefined : () => setFormOpen(true)}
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
                    {item.sku} · {item.quantity} {item.unit}
                  </Text>
                  <Text style={styles.productPrice}>{money(item.selling_price)}</Text>
                </View>

                {tab === "sell" ? (
                  <TouchableOpacity
                    onPress={() => addToCart(item)}
                    disabled={outOfStock}
                    accessibilityLabel={`Add ${item.name} to sale`}
                    style={[styles.addButton, outOfStock && { opacity: 0.35 }]}
                  >
                    <Ionicons name="add" size={22} color={colors.white} />
                  </TouchableOpacity>
                ) : (
                  <View style={styles.stockControls}>
                    <TouchableOpacity
                      style={styles.stockButton}
                      onPress={() =>
                        adjustStock(item.id, -1)
                          .then(() => refresh())
                          .catch((err) => Alert.alert("Stock", (err as Error).message))
                      }
                    >
                      <Ionicons name="remove" size={16} color={colors.text} />
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.stockButton}
                      onPress={() => {
                        adjustStock(item.id, 1)
                          .then(() => {
                            void feedbackPop();
                            return refresh();
                          })
                          .catch((err) => Alert.alert("Stock", (err as Error).message));
                      }}
                    >
                      <Ionicons name="add" size={16} color={colors.text} />
                    </TouchableOpacity>
                  </View>
                )}
              </View>
            );
          }}
        />

        {tab === "sell" && cart.length > 0 ? (
          <Card style={styles.cartPanel}>
            <View style={styles.cartHeader}>
              <View>
                <Text style={styles.cartTitle}>Current sale</Text>
                <Text style={styles.cartSubtitle}>
                  {cartCount} item{cartCount === 1 ? "" : "s"}
                </Text>
              </View>
              <TouchableOpacity onPress={clearCart}>
                <Text style={styles.clearText}>Clear</Text>
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.cartScroll} showsVerticalScrollIndicator={false}>
              {cart.map((item) => (
                <View key={item.product.id} style={styles.cartRow}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.cartName} numberOfLines={1}>
                      {item.product.name}
                    </Text>
                    <Text style={styles.cartLineTotal}>
                      {money(item.product.selling_price * item.qty)}
                    </Text>
                  </View>
                  <View style={styles.qtyControls}>
                    <TouchableOpacity
                      style={styles.qtyButton}
                      onPress={() => changeQty(item.product.id, -1)}
                    >
                      <Ionicons name="remove" size={15} color={colors.text} />
                    </TouchableOpacity>
                    <Text style={styles.qtyValue}>{item.qty}</Text>
                    <TouchableOpacity
                      style={styles.qtyButton}
                      onPress={() => changeQty(item.product.id, 1)}
                    >
                      <Ionicons name="add" size={15} color={colors.text} />
                    </TouchableOpacity>
                  </View>
                </View>
              ))}
            </ScrollView>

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
  };

  return (
    <AppScreen style={{ paddingHorizontal: 0 }}>
      <View style={styles.contentWrap}>
        <Header
          title={shop.name}
          subtitle="Offline POS · this phone"
          right={
            <>
              <IconButton
                name={soundOn ? "volume-high" : "volume-mute"}
                label={soundOn ? "Mute sale sounds" : "Turn on sale sounds"}
                onPress={toggleSound}
              />
              <IconButton
                name="lock-closed-outline"
                label="Lock this shop"
                tone="danger"
                onPress={() => {
                  setSignedIn(false);
                  setCart([]);
                }}
              />
            </>
          }
        />
        <View style={{ flex: 1 }}>{renderTab()}</View>
      </View>

      <BottomTabs
        items={TABS.map((item) => ({
          ...item,
          badge: item.id === "sell" ? cartCount : undefined,
        }))}
        active={tab}
        onSelect={(id) => {
          setTab(id);
          void refresh();
        }}
      />

      <Modal visible={scannerOpen} animationType="slide" onRequestClose={() => setScannerOpen(false)}>
        <View style={styles.scannerScreen}>
          <CameraView
            style={{ flex: 1 }}
            facing="back"
            onBarcodeScanned={scanLocked ? undefined : handleScan}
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
        hint="Stock and today's totals have been updated on this phone."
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
  notice: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    backgroundColor: "rgba(16, 185, 129, 0.12)",
    borderWidth: 1,
    borderColor: "rgba(16, 185, 129, 0.3)",
    borderRadius: radius.md,
    padding: spacing.sm + 2,
    marginBottom: spacing.sm,
  },
  noticeText: {
    color: colors.primary,
    fontSize: font.small,
    fontWeight: "600",
    flex: 1,
  },
  formCard: {
    marginBottom: spacing.sm,
  },
  cancelText: {
    color: colors.danger,
    fontSize: font.small,
    fontWeight: "700",
  },
  twoColumn: {
    flexDirection: "row",
    gap: spacing.sm,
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
  stockControls: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  stockButton: {
    width: 34,
    height: 34,
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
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
    maxHeight: 132,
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
  cartLineTotal: {
    color: colors.muted,
    fontSize: font.tiny,
    marginTop: 2,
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
