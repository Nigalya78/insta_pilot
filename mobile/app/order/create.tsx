import React, { useState, useRef } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  TextInput,
  Alert,
  ActivityIndicator,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import {
  ArrowLeft,
  Check,
  Plus,
  Minus,
  Trash2,
} from "lucide-react-native";
import { Colors, Spacing, Typography, BorderRadius } from "../../src/theme";
import { PrimaryButton } from "../../src/components/PrimaryButton";
import { SearchBar } from "../../src/components/SearchBar";
import { useWorkspaceStore } from "../../src/stores/workspace-store";
import { useDebounce } from "../../src/hooks/use-debounce";
import {
  useInfiniteCustomers,
  useCustomerDetail,
  useCreateCustomer,
} from "../../src/features/customers/hooks/use-customers";
import { CustomerListItem } from "../../src/features/customers/types";
import { useInfiniteProducts } from "../../src/features/products/hooks/use-products";
import {
  OrderPricingPreviewResponse,
} from "../../src/features/orders/types";
import { ordersFeatureApi } from "../../src/features/orders/services/orders-api";
import { useCreateOrder } from "../../src/features/orders/hooks/use-orders";

interface DraftCartItem {
  productId: string;
  variantId: string;
  productName: string;
  variantName: string;
  sku: string;
  unitPrice: string;
  quantity: number;
}

export default function CreateManualOrderScreen() {
  const activeWorkspace = useWorkspaceStore((s) => s.activeWorkspace);
  const slug = activeWorkspace?.slug;

  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5>(1);

  // Step 1: Customer
  const [customerSearch, setCustomerSearch] = useState("");
  const debouncedCustomerSearch = useDebounce(customerSearch, 300);
  const [selectedCustomer, setSelectedCustomer] =
    useState<CustomerListItem | null>(null);
  const [showNewCustomer, setShowNewCustomer] = useState(false);
  const [newCustName, setNewCustName] = useState("");
  const [newCustPhone, setNewCustPhone] = useState("");
  const [newCustEmail, setNewCustEmail] = useState("");

  // Step 2: Products & Variants
  const [productSearch, setProductSearch] = useState("");
  const debouncedProductSearch = useDebounce(productSearch, 300);
  const [cartItems, setCartItems] = useState<DraftCartItem[]>([]);

  // Step 3: Delivery Address
  const [selectedAddressId, setSelectedAddressId] = useState<string | null>(null);
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [addressLine1, setAddressLine1] = useState("");
  const [city, setCity] = useState("");
  const [stateName, setStateName] = useState("");
  const [pincode, setPincode] = useState("");

  // Step 4: Authoritative Pricing Preview
  const [shippingFee, setShippingFee] = useState("0");
  const [discountAmt, setDiscountAmt] = useState("0");
  const [pricingPreview, setPricingPreview] =
    useState<OrderPricingPreviewResponse | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [customerNote, setCustomerNote] = useState("");

  const idempotencyKeyRef = useRef(
    `mob_ord_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
  );

  const { customers } = useInfiniteCustomers(slug, debouncedCustomerSearch);
  const { data: customerDetail } = useCustomerDetail(slug, selectedCustomer?.id);
  const createCustomerMutation = useCreateCustomer(slug);

  const { products } = useInfiniteProducts(slug, {
    search: debouncedProductSearch,
    status: "ACTIVE",
  });

  const createOrderMutation = useCreateOrder(slug);

  const handleSelectCustomer = (c: CustomerListItem) => {
    setSelectedCustomer(c);
    setFullName(c.name || "");
    setPhone(c.phone || "");
    setSelectedAddressId(null);
    setStep(2);
  };

  const handleCreateInlineCustomer = async () => {
    if (!newCustName.trim()) {
      Alert.alert("Name Required", "Please enter the customer's name.");
      return;
    }
    try {
      const res = await createCustomerMutation.mutateAsync({
        name: newCustName.trim(),
        phone: newCustPhone.trim() || null,
        email: newCustEmail.trim() || null,
      });
      setSelectedCustomer(res.customer);
      setFullName(res.customer.name);
      setPhone(res.customer.phone || "");
      setShowNewCustomer(false);
      setStep(2);
    } catch (err) {
      Alert.alert(
        "Failed to Create Customer",
        err instanceof Error ? err.message : "Could not create customer."
      );
    }
  };

  const addVariantToCart = (
    productId: string,
    productName: string,
    variantId: string,
    variantName: string,
    sku: string,
    unitPrice: string
  ) => {
    setCartItems((prev) => {
      const existing = prev.find((i) => i.variantId === variantId);
      if (existing) {
        return prev.map((i) =>
          i.variantId === variantId ? { ...i, quantity: i.quantity + 1 } : i
        );
      }
      return [
        ...prev,
        {
          productId,
          variantId,
          productName,
          variantName,
          sku,
          unitPrice,
          quantity: 1,
        },
      ];
    });
  };

  const updateCartQty = (variantId: string, delta: number) => {
    setCartItems((prev) =>
      prev
        .map((i) =>
          i.variantId === variantId ? { ...i, quantity: i.quantity + delta } : i
        )
        .filter((i) => i.quantity > 0)
    );
  };

  const fetchBackendPricingPreview = async () => {
    if (!slug || cartItems.length === 0) return;
    setLoadingPreview(true);
    try {
      const preview = await ordersFeatureApi.previewPricing(slug, {
        items: cartItems.map((i) => ({
          productId: i.productId,
          variantId: i.variantId,
          quantity: i.quantity,
        })),
        shippingAmount: shippingFee.trim() || "0",
        discountAmount: discountAmt.trim() || "0",
      });
      setPricingPreview(preview);
      setStep(4);
    } catch (err) {
      Alert.alert(
        "Pricing Preview Failed",
        err instanceof Error ? err.message : "Could not compute order pricing."
      );
    } finally {
      setLoadingPreview(false);
    }
  };

  const handleConfirmOrder = async () => {
    if (!selectedCustomer || cartItems.length === 0) return;

    try {
      const payload = {
        customerId: selectedCustomer.id,
        ...(selectedAddressId
          ? { customerAddressId: selectedAddressId }
          : {
              deliveryAddress: {
                fullName: fullName.trim(),
                phone: phone.trim(),
                addressLine1: addressLine1.trim(),
                city: city.trim(),
                state: stateName.trim(),
                pincode: pincode.trim(),
                country: "IN",
              },
            }),
        items: cartItems.map((i) => ({
          productId: i.productId,
          variantId: i.variantId,
          quantity: i.quantity,
        })),
        source: "MANUAL" as const,
        shippingAmount: shippingFee.trim() || "0",
        discountAmount: discountAmt.trim() || "0",
        customerNote: customerNote.trim() || null,
        idempotencyKey: idempotencyKeyRef.current,
        reserveStock: true,
      };

      const res = await createOrderMutation.mutateAsync(payload);
      Alert.alert(
        "Order Created",
        `Order ${res.order.orderNumber} created successfully.`
      );
      router.replace(`/order/${res.order.id}` as any);
    } catch (err) {
      Alert.alert(
        "Order Creation Failed",
        err instanceof Error ? err.message : "Could not create order."
      );
    }
  };

  const savedAddresses = customerDetail?.addresses || [];

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.header}>
        <Pressable
          onPress={() => (step > 1 ? setStep((step - 1) as 1 | 2 | 3 | 4) : router.back())}
          style={styles.backBtn}
        >
          <ArrowLeft size={22} color={Colors.slate[800]} />
        </Pressable>
        <Text style={styles.headerTitle}>New Manual Order (Step {step}/5)</Text>
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        {/* STEP 1: Customer */}
        {step === 1 && (
          <View>
            <Text style={styles.stepTitle}>Step 1: Select Customer</Text>
            <SearchBar
              value={customerSearch}
              onChangeText={setCustomerSearch}
              placeholder="Search customer by name, phone or email..."
            />

            <Pressable
              onPress={() => setShowNewCustomer(!showNewCustomer)}
              style={styles.inlineToggle}
            >
              <Plus size={14} color={Colors.primary[700]} />
              <Text style={styles.inlineToggleText}>
                {showNewCustomer ? "Hide New Customer Form" : "Create New Customer"}
              </Text>
            </Pressable>

            {showNewCustomer && (
              <View style={styles.card}>
                <TextInput
                  value={newCustName}
                  onChangeText={setNewCustName}
                  placeholder="Customer Name *"
                  placeholderTextColor={Colors.slate[400]}
                  style={styles.input}
                />
                <TextInput
                  value={newCustPhone}
                  onChangeText={setNewCustPhone}
                  keyboardType="phone-pad"
                  placeholder="Phone Number"
                  placeholderTextColor={Colors.slate[400]}
                  style={styles.input}
                />
                <TextInput
                  value={newCustEmail}
                  onChangeText={setNewCustEmail}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  placeholder="Email Address"
                  placeholderTextColor={Colors.slate[400]}
                  style={styles.input}
                />
                <PrimaryButton
                  title="Save & Select Customer"
                  onPress={handleCreateInlineCustomer}
                  loading={createCustomerMutation.isPending}
                />
              </View>
            )}

            {customers.map((c) => (
              <Pressable
                key={c.id}
                onPress={() => handleSelectCustomer(c)}
                style={styles.listCard}
              >
                <View style={styles.flexOne}>
                  <Text style={styles.boldText}>{c.name}</Text>
                  <Text style={styles.mutedText}>
                    {c.phone || c.email || "No contact details"}
                  </Text>
                </View>
                {selectedCustomer?.id === c.id && (
                  <Check size={18} color={Colors.primary[600]} />
                )}
              </Pressable>
            ))}
          </View>
        )}

        {/* STEP 2: Products & Variants */}
        {step === 2 && (
          <View>
            <Text style={styles.stepTitle}>Step 2: Select Products</Text>
            <SearchBar
              value={productSearch}
              onChangeText={setProductSearch}
              placeholder="Search products or SKUs..."
            />

            {cartItems.length > 0 && (
              <View style={styles.card}>
                <Text style={styles.subHeading}>
                  Selected Items ({cartItems.reduce((s, i) => s + i.quantity, 0)})
                </Text>
                {cartItems.map((item) => (
                  <View key={item.variantId} style={styles.cartRow}>
                    <View style={styles.flexOne}>
                      <Text style={styles.boldText}>{item.productName}</Text>
                      <Text style={styles.mutedText}>
                        {item.variantName} · ₹{item.unitPrice}
                      </Text>
                    </View>
                    <View style={styles.qtyControls}>
                      <Pressable
                        onPress={() => updateCartQty(item.variantId, -1)}
                        style={styles.qtyBtn}
                      >
                        {item.quantity === 1 ? (
                          <Trash2 size={13} color={Colors.rose[600]} />
                        ) : (
                          <Minus size={13} color={Colors.slate[700]} />
                        )}
                      </Pressable>
                      <Text style={styles.qtyText}>{item.quantity}</Text>
                      <Pressable
                        onPress={() => updateCartQty(item.variantId, 1)}
                        style={styles.qtyBtn}
                      >
                        <Plus size={13} color={Colors.slate[700]} />
                      </Pressable>
                    </View>
                  </View>
                ))}
                <PrimaryButton
                  title="Continue to Delivery Address"
                  onPress={() => setStep(3)}
                  style={styles.nextBtn}
                />
              </View>
            )}

            {products.map((p) => (
              <View key={p.id} style={styles.card}>
                <Text style={styles.boldText}>{p.name}</Text>
                <Text style={styles.mutedText}>{p.category}</Text>
                {(p.variants || []).map((v) => {
                  const inv = v.inventory;
                  const avail =
                    inv?.trackingMode === "TRACK_QUANTITY"
                      ? Math.max(0, inv.physicalQuantity - inv.reservedQuantity)
                      : null;
                  const outOfStock =
                    inv?.trackingMode === "TRACK_QUANTITY" && (avail ?? 0) <= 0;

                  return (
                    <View key={v.id} style={styles.variantPickRow}>
                      <View style={styles.flexOne}>
                        <Text style={styles.variantTitle}>{v.variantName}</Text>
                        <Text style={styles.mutedText}>
                          SKU: {v.sku} · ₹{v.price}
                          {avail !== null ? ` · ${avail} avail` : ""}
                        </Text>
                      </View>
                      <Pressable
                        disabled={outOfStock}
                        onPress={() =>
                          addVariantToCart(
                            p.id,
                            p.name,
                            v.id,
                            v.variantName,
                            v.sku,
                            v.price
                          )
                        }
                        style={[
                          styles.addSmallBtn,
                          outOfStock && styles.addSmallBtnDisabled,
                        ]}
                      >
                        <Text style={styles.addSmallText}>
                          {outOfStock ? "Out" : "+ Add"}
                        </Text>
                      </Pressable>
                    </View>
                  );
                })}
              </View>
            ))}
          </View>
        )}

        {/* STEP 3: Delivery Address */}
        {step === 3 && (
          <View>
            <Text style={styles.stepTitle}>Step 3: Delivery Address</Text>

            {savedAddresses.length > 0 && (
              <View style={styles.card}>
                <Text style={styles.subHeading}>Saved Addresses</Text>
                {savedAddresses.map((addr) => {
                  const active = selectedAddressId === addr.id;
                  return (
                    <Pressable
                      key={addr.id}
                      onPress={() => setSelectedAddressId(active ? null : addr.id)}
                      style={[
                        styles.addrOption,
                        active && styles.addrOptionActive,
                      ]}
                    >
                      <Text style={styles.boldText}>
                        {addr.fullName} ({addr.phone})
                      </Text>
                      <Text style={styles.mutedText}>
                        {addr.addressLine1}, {addr.city}, {addr.state} {addr.pincode}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            )}

            {!selectedAddressId && (
              <View style={styles.card}>
                <Text style={styles.subHeading}>Enter Delivery Address</Text>
                <TextInput
                  value={fullName}
                  onChangeText={setFullName}
                  placeholder="Recipient Full Name *"
                  placeholderTextColor={Colors.slate[400]}
                  style={styles.input}
                />
                <TextInput
                  value={phone}
                  onChangeText={setPhone}
                  keyboardType="phone-pad"
                  placeholder="Phone Number *"
                  placeholderTextColor={Colors.slate[400]}
                  style={styles.input}
                />
                <TextInput
                  value={addressLine1}
                  onChangeText={setAddressLine1}
                  placeholder="Address Line 1 *"
                  placeholderTextColor={Colors.slate[400]}
                  style={styles.input}
                />
                <TextInput
                  value={city}
                  onChangeText={setCity}
                  placeholder="City *"
                  placeholderTextColor={Colors.slate[400]}
                  style={styles.input}
                />
                <TextInput
                  value={stateName}
                  onChangeText={setStateName}
                  placeholder="State *"
                  placeholderTextColor={Colors.slate[400]}
                  style={styles.input}
                />
                <TextInput
                  value={pincode}
                  onChangeText={setPincode}
                  keyboardType="number-pad"
                  placeholder="Pincode *"
                  placeholderTextColor={Colors.slate[400]}
                  style={styles.input}
                />
              </View>
            )}

            <View style={styles.card}>
              <Text style={styles.subHeading}>Shipping & Discount (Optional)</Text>
              <TextInput
                value={shippingFee}
                onChangeText={setShippingFee}
                keyboardType="decimal-pad"
                placeholder="Shipping Fee (₹)"
                placeholderTextColor={Colors.slate[400]}
                style={styles.input}
              />
              <TextInput
                value={discountAmt}
                onChangeText={setDiscountAmt}
                keyboardType="decimal-pad"
                placeholder="Order Discount (₹)"
                placeholderTextColor={Colors.slate[400]}
                style={styles.input}
              />
            </View>

            <PrimaryButton
              title={loadingPreview ? "Calculating..." : "Preview Authoritative Pricing"}
              loading={loadingPreview}
              onPress={() => {
                if (
                  !selectedAddressId &&
                  (!fullName.trim() ||
                    !phone.trim() ||
                    !addressLine1.trim() ||
                    !city.trim() ||
                    !stateName.trim() ||
                    !pincode.trim())
                ) {
                  Alert.alert(
                    "Address Required",
                    "Select a saved address or complete all required address fields."
                  );
                  return;
                }
                fetchBackendPricingPreview();
              }}
            />
          </View>
        )}

        {/* STEP 4: Pricing Preview */}
        {step === 4 && (
          <View>
            <Text style={styles.stepTitle}>Step 4: Backend Pricing Preview</Text>
            {loadingPreview || !pricingPreview ? (
              <ActivityIndicator size="large" color={Colors.primary[600]} />
            ) : (
              <View style={styles.card}>
                <View style={styles.priceRow}>
                  <Text style={styles.mutedText}>Subtotal</Text>
                  <Text style={styles.boldText}>₹{pricingPreview.subtotal}</Text>
                </View>
                <View style={styles.priceRow}>
                  <Text style={styles.mutedText}>Discount</Text>
                  <Text style={styles.boldText}>-₹{pricingPreview.discountAmount}</Text>
                </View>
                <View style={styles.priceRow}>
                  <Text style={styles.mutedText}>Shipping</Text>
                  <Text style={styles.boldText}>₹{pricingPreview.shippingAmount}</Text>
                </View>
                <View style={styles.priceRow}>
                  <Text style={styles.mutedText}>Tax</Text>
                  <Text style={styles.boldText}>₹{pricingPreview.taxAmount}</Text>
                </View>
                <View style={[styles.priceRow, styles.totalRow]}>
                  <Text style={styles.totalLabel}>Final Total</Text>
                  <Text style={styles.totalValue}>₹{pricingPreview.totalAmount}</Text>
                </View>

                <TextInput
                  value={customerNote}
                  onChangeText={setCustomerNote}
                  placeholder="Optional customer / delivery note..."
                  placeholderTextColor={Colors.slate[400]}
                  style={[styles.input, { marginTop: Spacing.md }]}
                />

                <PrimaryButton
                  title="Review Order"
                  onPress={() => setStep(5)}
                  style={styles.nextBtn}
                />
              </View>
            )}
          </View>
        )}

        {/* STEP 5: Final Review & Confirm */}
        {step === 5 && pricingPreview && (
          <View>
            <Text style={styles.stepTitle}>Step 5: Review & Confirm Order</Text>
            <View style={styles.card}>
              <Text style={styles.subHeading}>Customer</Text>
              <Text style={styles.boldText}>{selectedCustomer?.name}</Text>

              <Text style={[styles.subHeading, { marginTop: Spacing.md }]}>
                Items ({cartItems.length})
              </Text>
              {cartItems.map((i) => (
                <Text key={i.variantId} style={styles.mutedText}>
                  {i.quantity}× {i.productName} ({i.variantName})
                </Text>
              ))}

              <Text style={[styles.subHeading, { marginTop: Spacing.md }]}>
                Authoritative Total
              </Text>
              <Text style={styles.totalValue}>₹{pricingPreview.totalAmount}</Text>

              <PrimaryButton
                title="Place Order"
                onPress={handleConfirmOrder}
                loading={createOrderMutation.isPending}
                style={styles.nextBtn}
              />
            </View>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: Colors.background },
  flexOne: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    backgroundColor: Colors.card,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  backBtn: { padding: Spacing.xs, marginRight: Spacing.sm },
  headerTitle: { ...Typography.h3, color: Colors.slate[900] },
  content: { padding: Spacing.lg, paddingBottom: Spacing.xxxl * 2 },
  stepTitle: {
    ...Typography.h3,
    color: Colors.slate[900],
    marginBottom: Spacing.md,
  },
  inlineToggle: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginVertical: Spacing.md,
  },
  inlineToggleText: { ...Typography.bodyBold, color: Colors.primary[700] },
  card: {
    backgroundColor: Colors.card,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: Spacing.md,
  },
  listCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: Colors.card,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.border,
    marginTop: Spacing.sm,
  },
  subHeading: {
    ...Typography.captionBold,
    color: Colors.slate[600],
    marginBottom: Spacing.xs,
    textTransform: "uppercase",
  },
  boldText: { ...Typography.bodyBold, color: Colors.slate[900] },
  mutedText: { ...Typography.caption, color: Colors.slate[500], marginTop: 2 },
  input: {
    height: 44,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.slate[50],
    paddingHorizontal: Spacing.md,
    marginBottom: Spacing.sm,
    ...Typography.body,
    color: Colors.slate[900],
  },
  cartRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: Spacing.xs + 2,
    borderTopWidth: 1,
    borderTopColor: Colors.slate[100],
  },
  qtyControls: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
  },
  qtyBtn: {
    width: 28,
    height: 28,
    borderRadius: BorderRadius.sm,
    backgroundColor: Colors.slate[100],
    alignItems: "center",
    justifyContent: "center",
  },
  qtyText: { ...Typography.bodyBold, color: Colors.slate[900], minWidth: 18, textAlign: "center" },
  variantPickRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingTop: Spacing.sm,
    marginTop: Spacing.sm,
    borderTopWidth: 1,
    borderTopColor: Colors.slate[100],
  },
  variantTitle: { ...Typography.captionBold, color: Colors.slate[800] },
  addSmallBtn: {
    backgroundColor: Colors.primary[50],
    borderWidth: 1,
    borderColor: Colors.primary[200],
    paddingHorizontal: Spacing.md,
    paddingVertical: 5,
    borderRadius: BorderRadius.full,
  },
  addSmallBtnDisabled: {
    backgroundColor: Colors.slate[100],
    borderColor: Colors.slate[200],
  },
  addSmallText: { ...Typography.captionBold, color: Colors.primary[700] },
  addrOption: {
    padding: Spacing.sm + 2,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    marginTop: Spacing.xs,
  },
  addrOptionActive: {
    borderColor: Colors.primary[500],
    backgroundColor: Colors.primary[50],
  },
  priceRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: Spacing.xs + 2,
  },
  totalRow: {
    marginTop: Spacing.sm,
    paddingTop: Spacing.sm,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  totalLabel: { ...Typography.h3, color: Colors.slate[900] },
  totalValue: { ...Typography.h2, color: Colors.primary[700] },
  nextBtn: { marginTop: Spacing.md },
});
