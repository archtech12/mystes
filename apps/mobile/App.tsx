import AsyncStorage from "@react-native-async-storage/async-storage";
import { CameraView, useCameraPermissions } from "expo-camera";
import { StatusBar } from "expo-status-bar";
import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  SafeAreaView,
  StyleSheet,
  Text,
  TextInput,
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

const STORAGE_SERVER_KEY = "stes_mobile_server_config";

type Tab = "dashboard" | "pos" | "stock";
type CartItem = { product: MobileProduct; qty: number; unitId?: number };

export default function App() {
  const [booting, setBooting] = useState(true);
  const [paired, setPaired] = useState(false);
  const [serverUrl, setServerUrl] = useState("http://192.168.1.10:8765");
  const [pairingToken, setPairingToken] = useState("");
  const [user, setUser] = useState<StaffUser | null>(null);
  const [username, setUsername] = useState("owner");
  const [pin, setPin] = useState("");
  const [tab, setTab] = useState<Tab>("dashboard");

  const [salesToday, setSalesToday] = useState("0");
  const [orderCount, setOrderCount] = useState(0);
  const [cashBalance, setCashBalance] = useState("0");
  const [products, setProducts] = useState<MobileProduct[]>([]);
  const [unitsMap, setUnitsMap] = useState<Record<number, MobileProductUnit[]>>({});
  const [search, setSearch] = useState("");
  const [cart, setCart] = useState<CartItem[]>([]);
  const [paymentMethod, setPaymentMethod] = useState<"CASH" | "TRANSFER" | "POS">("CASH");
  const [busy, setBusy] = useState(false);

  const [scannerOpen, setScannerOpen] = useState(false);
  const [scanLocked, setScanLocked] = useState(false);
  const [permission, requestPermission] = useCameraPermissions();

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_SERVER_KEY)
      .then((raw) => {
        if (raw) {
          const parsed = JSON.parse(raw) as { serverUrl: string; pairingToken: string };
          setServerUrl(parsed.serverUrl);
          setPairingToken(parsed.pairingToken);
          setServerConfig(parsed);
          setPaired(true);
        }
      })
      .finally(() => setBooting(false));
  }, []);

  const handlePairServer = async () => {
    setBusy(true);
    try {
      const cfg = { serverUrl: serverUrl.trim(), pairingToken: pairingToken.trim() };
      setServerConfig(cfg);
      await verifyServerPairing();
      await AsyncStorage.setItem(STORAGE_SERVER_KEY, JSON.stringify(cfg));
      setPaired(true);
    } catch (err) {
      Alert.alert("Connection Failed", (err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleLogin = async () => {
    setBusy(true);
    try {
      const res = await pinLogin(username.trim(), pin.trim());
      setUserToken(res.token);
      setUser(res.user);
      setPin("");
      refreshData();
    } catch (err) {
      Alert.alert("Sign In Failed", (err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const refreshData = async () => {
    try {
      const [s, c, p] = await Promise.all([getSalesToday(), getCashbookSummary(), getProducts(search)]);
      setSalesToday(s.total_revenue);
      setOrderCount(s.order_count);
      setCashBalance(c.net_cash_balance);
      setProducts(p);
    } catch {
      // keep previous values
    }
  };

  const addToCart = async (product: MobileProduct) => {
    if (product.total_quantity_on_hand <= 0) return;
    let unitId = product.default_sale_unit_id ?? undefined;
    try {
      const units = unitsMap[product.id] ?? (await getProductUnits(product.id));
      setUnitsMap((prev) => ({ ...prev, [product.id]: units }));
      const def =
        units.find((u) => u.id === unitId && u.is_active && u.is_sales_unit) ??
        units.find((u) => u.is_active && u.is_sales_unit);
      if (def) unitId = def.id;
    } catch {
      // fallback to base product price
    }
    setCart((prev) => {
      const found = prev.find((i) => i.product.id === product.id);
      if (found) {
        return prev.map((i) => (i.product.id === product.id ? { ...i, qty: i.qty + 1 } : i));
      }
      return [...prev, { product, qty: 1, unitId }];
    });
  };

  const updateCartQty = (productId: number, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) => (item.product.id === productId ? { ...item, qty: item.qty + delta } : item))
        .filter((item) => item.qty > 0),
    );
  };

  const cycleCartUnit = (productId: number) => {
    const activeUnits = (unitsMap[productId] ?? []).filter((u) => u.is_active && u.is_sales_unit);
    if (activeUnits.length <= 1) return;
    setCart((prev) =>
      prev.map((item) => {
        if (item.product.id !== productId) return item;
        const idx = activeUnits.findIndex((u) => u.id === item.unitId);
        const next = activeUnits[(idx + 1) % activeUnits.length];
        return { ...item, unitId: next.id };
      }),
    );
  };

  const getLineUnitLabel = (entry: CartItem) => {
    const unit = (unitsMap[entry.product.id] ?? []).find((u) => u.id === entry.unitId);
    return unit?.unit_code ?? entry.product.unit_of_measure;
  };

  const getLineUnitPrice = (entry: CartItem) => {
    const unit = (unitsMap[entry.product.id] ?? []).find((u) => u.id === entry.unitId);
    if (unit?.selling_price != null) return Number(unit.selling_price);
    const factor = Number(unit?.base_quantity_per_unit ?? 1);
    return Number(entry.product.selling_price) * factor;
  };

  const cartTotal = cart.reduce((sum, i) => sum + getLineUnitPrice(i) * i.qty, 0);

  const handleCheckout = async () => {
    if (cart.length === 0) return;
    setBusy(true);
    try {
      const receipt = await checkoutSale(
        cart.map((i) => ({ product_id: i.product.id, quantity: i.qty, product_unit_id: i.unitId })),
        paymentMethod,
        cartTotal,
      );
      setCart([]);
      Alert.alert("Sale Complete", `Receipt #${receipt.receipt_number} — ₦${Number(receipt.total_amount).toLocaleString()}`);
      refreshData();
    } catch (err) {
      Alert.alert("Checkout Error", (err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const openScanner = async () => {
    if (!permission?.granted) {
      const res = await requestPermission();
      if (!res.granted) {
        Alert.alert("Camera Permission Needed", "Allow camera access to scan product barcodes.");
        return;
      }
    }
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
        (p) => (p.barcode && p.barcode.toLowerCase() === code.toLowerCase()) || p.sku.toLowerCase() === code.toLowerCase(),
      );
      if (tab === "pos" && (exact || matches.length === 1)) {
        await addToCart(exact ?? matches[0]);
      } else if (matches.length === 0) {
        Alert.alert("Not Found", `No product matched barcode: ${code}`);
      }
    } catch (err) {
      Alert.alert("Scan Error", (err as Error).message);
    }
  };

  if (booting) {
    return (
      <SafeAreaView style={styles.center}>
        <ActivityIndicator size="large" color="#10b981" />
      </SafeAreaView>
    );
  }

  if (!paired) {
    return (
      <SafeAreaView style={styles.container}>
        <StatusBar style="light" />
        <Text style={styles.title}>STES Mobile</Text>
        <Text style={styles.subtitle}>Connect to your STES 2.0 Shop Server (Settings → LAN Server Control)</Text>
        <TextInput style={styles.input} value={serverUrl} onChangeText={setServerUrl} placeholder="http://192.168.1.10:8765" placeholderTextColor="#64748b" autoCapitalize="none" />
        <TextInput style={styles.input} value={pairingToken} onChangeText={setPairingToken} placeholder="Server Pairing Token" placeholderTextColor="#64748b" autoCapitalize="none" />
        <TouchableOpacity style={styles.btn} onPress={handlePairServer} disabled={busy}>
          <Text style={styles.btnText}>{busy ? "Connecting..." : "Pair with Shop Server"}</Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  if (!user) {
    return (
      <SafeAreaView style={styles.container}>
        <StatusBar style="light" />
        <Text style={styles.title}>Staff Sign In</Text>
        <Text style={styles.subtitle}>Enter your STES username and PIN</Text>
        <TextInput style={styles.input} value={username} onChangeText={setUsername} placeholder="Username" placeholderTextColor="#64748b" autoCapitalize="none" />
        <TextInput style={styles.input} value={pin} onChangeText={setPin} placeholder="PIN" placeholderTextColor="#64748b" secureTextEntry keyboardType="number-pad" />
        <TouchableOpacity style={styles.btn} onPress={handleLogin} disabled={busy}>
          <Text style={styles.btnText}>{busy ? "Signing In..." : "Sign In"}</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => setPaired(false)} style={{ marginTop: 14 }}>
          <Text style={{ color: "#94a3b8", textAlign: "center", fontSize: 12 }}>Change Shop Server</Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar style="light" />
      <View style={styles.header}>
        <View>
          <Text style={styles.headerTitle}>STES Mobile</Text>
          <Text style={styles.headerSub}>{user.full_name} ({user.role})</Text>
        </View>
        <TouchableOpacity onPress={() => { setUser(null); setUserToken(null); }}>
          <Text style={{ color: "#f87171", fontWeight: "700", fontSize: 12 }}>Lock</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.tabs}>
        {(["dashboard", "pos", "stock"] as Tab[]).map((t) => (
          <TouchableOpacity key={t} style={[styles.tabBtn, tab === t && styles.tabActive]} onPress={() => { setTab(t); refreshData(); }}>
            <Text style={styles.tabText}>{t.toUpperCase()}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {tab === "dashboard" && (
        <View style={{ gap: 12, marginTop: 12 }}>
          <View style={styles.card}>
            <Text style={styles.cardLabel}>Today's Sales ({orderCount} orders)</Text>
            <Text style={styles.cardValue}>₦{Number(salesToday).toLocaleString()}</Text>
          </View>
          <View style={styles.card}>
            <Text style={styles.cardLabel}>Net Cashbook Balance</Text>
            <Text style={styles.cardValue}>₦{Number(cashBalance).toLocaleString()}</Text>
          </View>
          <View style={styles.card}>
            <Text style={styles.cardLabel}>Low Stock Items</Text>
            <Text style={[styles.cardValue, { color: "#fbbf24" }]}>
              {products.filter((p) => p.total_quantity_on_hand <= p.reorder_level).length}
            </Text>
          </View>
        </View>
      )}

      {(tab === "pos" || tab === "stock") && (
        <View style={{ flex: 1, marginTop: 10 }}>
          <View style={{ flexDirection: "row", gap: 8, marginBottom: 8 }}>
            <TextInput
              style={[styles.input, { flex: 1, marginBottom: 0 }]}
              value={search}
              onChangeText={(txt) => { setSearch(txt); getProducts(txt).then(setProducts).catch(() => {}); }}
              placeholder="Search product or barcode..."
              placeholderTextColor="#64748b"
            />
            <TouchableOpacity style={styles.scanBtn} onPress={openScanner}>
              <Text style={{ color: "#fff", fontWeight: "800", fontSize: 12 }}>SCAN</Text>
            </TouchableOpacity>
          </View>

          <FlatList
            data={products}
            keyExtractor={(item) => String(item.id)}
            renderItem={({ item }) => (
              <TouchableOpacity style={styles.row} onPress={() => tab === "pos" && addToCart(item)}>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: "#f8fafc", fontWeight: "700" }}>{item.name}</Text>
                  <Text style={{ color: "#94a3b8", fontSize: 12 }}>
                    {item.total_quantity_on_hand} {item.unit_of_measure} · {item.sku}
                  </Text>
                </View>
                <Text style={{ color: "#34d399", fontWeight: "800" }}>₦{Number(item.selling_price).toLocaleString()}</Text>
              </TouchableOpacity>
            )}
          />

          {tab === "pos" && cart.length > 0 && (
            <View style={styles.cartPanel}>
              {cart.map((entry) => {
                const activeUnits = (unitsMap[entry.product.id] ?? []).filter((u) => u.is_active && u.is_sales_unit);
                return (
                  <View key={entry.product.id} style={styles.cartRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: "#f8fafc", fontWeight: "700", fontSize: 13 }} numberOfLines={1}>
                        {entry.product.name}
                      </Text>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginTop: 2 }}>
                        <TouchableOpacity
                          onPress={() => cycleCartUnit(entry.product.id)}
                          style={styles.unitPill}
                        >
                          <Text style={{ color: "#38bdf8", fontSize: 11, fontWeight: "700" }}>
                            {getLineUnitLabel(entry)}{activeUnits.length > 1 ? " ▾" : ""}
                          </Text>
                        </TouchableOpacity>
                        <Text style={{ color: "#94a3b8", fontSize: 11 }}>
                          ₦{getLineUnitPrice(entry).toLocaleString()}
                        </Text>
                      </View>
                    </View>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                      <TouchableOpacity style={styles.qtyBtn} onPress={() => updateCartQty(entry.product.id, -1)}>
                        <Text style={{ color: "#fff", fontWeight: "800" }}>-</Text>
                      </TouchableOpacity>
                      <Text style={{ color: "#fff", fontWeight: "800", minWidth: 20, textAlign: "center" }}>{entry.qty}</Text>
                      <TouchableOpacity style={styles.qtyBtn} onPress={() => updateCartQty(entry.product.id, 1)}>
                        <Text style={{ color: "#fff", fontWeight: "800" }}>+</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                );
              })}

              <View style={{ flexDirection: "row", gap: 6, marginTop: 8 }}>
                {(["CASH", "TRANSFER", "POS"] as const).map((m) => (
                  <TouchableOpacity
                    key={m}
                    onPress={() => setPaymentMethod(m)}
                    style={[
                      styles.tabBtn,
                      { paddingVertical: 6 },
                      paymentMethod === m && styles.tabActive,
                    ]}
                  >
                    <Text style={{ color: "#fff", fontSize: 11, fontWeight: "700" }}>{m}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              <TouchableOpacity style={styles.btn} onPress={handleCheckout} disabled={busy}>
                <Text style={styles.btnText}>
                  {busy ? "Processing..." : `Checkout (${cart.length} items) · ₦${cartTotal.toLocaleString()}`}
                </Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      )}

      <Modal visible={scannerOpen} animationType="slide">
        <SafeAreaView style={{ flex: 1, backgroundColor: "#000" }}>
          <CameraView
            style={{ flex: 1 }}
            facing="back"
            onBarcodeScanned={scanLocked ? undefined : handleBarcodeScanned}
          />
          <TouchableOpacity
            style={[styles.btn, { margin: 16, backgroundColor: "#dc2626" }]}
            onPress={() => setScannerOpen(false)}
          >
            <Text style={styles.btnText}>Close Scanner</Text>
          </TouchableOpacity>
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, backgroundColor: "#020617", justifyContent: "center", alignItems: "center" },
  container: { flex: 1, backgroundColor: "#020617", padding: 18 },
  title: { fontSize: 24, fontWeight: "900", color: "#fff", marginTop: 32 },
  subtitle: { fontSize: 13, color: "#94a3b8", marginBottom: 18, marginTop: 4 },
  input: { backgroundColor: "#0f172a", borderColor: "#1e293b", borderWidth: 1, borderRadius: 12, padding: 12, color: "#fff", marginBottom: 10 },
  scanBtn: { backgroundColor: "#0284c7", borderRadius: 12, paddingHorizontal: 16, justifyContent: "center", alignItems: "center" },
  btn: { backgroundColor: "#059669", padding: 14, borderRadius: 12, alignItems: "center", marginTop: 6 },
  btnText: { color: "#fff", fontWeight: "800", fontSize: 14 },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingBottom: 12 },
  headerTitle: { color: "#fff", fontSize: 18, fontWeight: "800" },
  headerSub: { color: "#94a3b8", fontSize: 12 },
  tabs: { flexDirection: "row", gap: 8 },
  tabBtn: { flex: 1, paddingVertical: 8, borderRadius: 10, backgroundColor: "#0f172a", alignItems: "center" },
  tabActive: { backgroundColor: "#059669" },
  tabText: { color: "#fff", fontWeight: "700", fontSize: 12 },
  card: { backgroundColor: "#0f172a", borderColor: "#1e293b", borderWidth: 1, borderRadius: 14, padding: 16 },
  cardLabel: { color: "#94a3b8", fontSize: 12 },
  cardValue: { color: "#34d399", fontSize: 24, fontWeight: "900", marginTop: 4 },
  row: { flexDirection: "row", alignItems: "center", paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: "#0f172a" },
  cartPanel: { backgroundColor: "#0f172a", borderColor: "#1e293b", borderWidth: 1, borderRadius: 14, padding: 12, marginTop: 8, maxHeight: 240 },
  cartRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: "#1e293b" },
  unitPill: { backgroundColor: "#082f49", borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2 },
  qtyBtn: { backgroundColor: "#1e293b", width: 26, height: 26, borderRadius: 6, alignItems: "center", justifyContent: "center" },
});
