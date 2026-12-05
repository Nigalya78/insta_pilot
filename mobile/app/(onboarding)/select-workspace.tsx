import React, { useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  Pressable,
  TextInput,
  Modal,
  Alert,
  ActivityIndicator,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import { Check, ChevronRight, Store, Plus, LogOut, X } from "lucide-react-native";
import { Colors, Spacing, Typography, BorderRadius } from "../../src/theme";
import { useAuthStore } from "../../src/stores/auth-store";
import { useWorkspaceStore } from "../../src/stores/workspace-store";
import { workspacesApi } from "../../src/services/api/workspaces";
import { PrimaryButton } from "../../src/components/PrimaryButton";
import { WorkspaceSummary } from "../../src/types";

const CATEGORIES: Array<"CLOTHING" | "JEWELLERY" | "FOOD" | "BEAUTY" | "OTHER"> = [
  "CLOTHING",
  "JEWELLERY",
  "FOOD",
  "BEAUTY",
  "OTHER",
];

export default function SelectWorkspaceScreen() {
  const workspaces = useAuthStore((s) => s.workspaces);
  const restoreSession = useAuthStore((s) => s.restoreSession);
  const logout = useAuthStore((s) => s.logout);

  const activeWorkspace = useWorkspaceStore((s) => s.activeWorkspace);
  const setActiveWorkspace = useWorkspaceStore((s) => s.setActiveWorkspace);
  const queryClient = useQueryClient();

  const [createModalVisible, setCreateModalVisible] = useState(false);
  const [storeName, setStoreName] = useState("");
  const [category, setCategory] = useState<"CLOTHING" | "JEWELLERY" | "FOOD" | "BEAUTY" | "OTHER">("CLOTHING");
  const [creating, setCreating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSelectWorkspace = async (w: WorkspaceSummary) => {
    if (activeWorkspace?.slug !== w.slug) {
      queryClient.clear();
    }
    await setActiveWorkspace(w);
    router.replace("/(tabs)/home");
  };

  const handleCreateStore = async () => {
    if (!storeName.trim() || storeName.trim().length < 2) {
      setErrorMsg("Store name must be at least 2 characters");
      return;
    }

    setCreating(true);
    setErrorMsg(null);

    try {
      const res = await workspacesApi.create({
        name: storeName.trim(),
        category,
      });

      // Refresh workspaces in store
      await restoreSession();

      const createdSummary: WorkspaceSummary = {
        id: res.workspace.id,
        slug: res.workspace.slug,
        name: res.workspace.name,
        category: res.workspace.category,
        role: res.membership.role,
        onboardingCompleted: res.workspace.onboardingCompleted,
        instagramConnected: false,
        instagramUsername: null,
      };

      await setActiveWorkspace(createdSummary);
      setCreateModalVisible(false);
      setStoreName("");
      router.replace("/(tabs)/home");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to create store workspace");
    } finally {
      setCreating(false);
    }
  };

  const handleLogout = async () => {
    Alert.alert("Sign Out", "Are you sure you want to sign out?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Sign Out",
        style: "destructive",
        onPress: async () => {
          await logout();
          router.replace("/(auth)/login");
        },
      },
    ]);
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.container}>
        <View style={styles.headerRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>Select Workspace</Text>
            <Text style={styles.subtitle}>
              Choose a business store to manage in this mobile session.
            </Text>
          </View>
          <Pressable onPress={handleLogout} style={styles.logoutBtn} hitSlop={10}>
            <LogOut size={20} color={Colors.slate[500]} />
          </Pressable>
        </View>

        {workspaces.length === 0 ? (
          <View style={styles.emptyContainer}>
            <View style={styles.emptyIcon}>
              <Store size={36} color={Colors.primary[600]} />
            </View>
            <Text style={styles.emptyTitle}>Welcome! Let's Create Your Store</Text>
            <Text style={styles.emptySubtitle}>
              Give your Instagram shop or brand a name to get started.
            </Text>
            <PrimaryButton
              title="Create My Store"
              onPress={() => setCreateModalVisible(true)}
              style={styles.emptyButton}
            />
          </View>
        ) : (
          <>
            <FlatList
              data={workspaces}
              keyExtractor={(item) => item.id}
              contentContainerStyle={styles.listContent}
              renderItem={({ item }) => {
                const isSelected = activeWorkspace?.id === item.id;
                return (
                  <Pressable
                    onPress={() => handleSelectWorkspace(item)}
                    style={({ pressed }) => [
                      styles.card,
                      isSelected && styles.cardSelected,
                      pressed && styles.cardPressed,
                    ]}
                  >
                    <View style={styles.cardLeft}>
                      <View style={styles.iconCircle}>
                        <Store size={20} color={Colors.primary[600]} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.workspaceName} numberOfLines={1}>
                          {item.name}
                        </Text>
                        <Text style={styles.workspaceSlug}>
                          /{item.slug} • {item.category.replace("_", " ")}
                        </Text>
                        <View style={styles.metaRow}>
                          <View style={styles.roleBadge}>
                            <Text style={styles.roleText}>{item.role}</Text>
                          </View>
                          {item.instagramConnected ? (
                            <Text style={styles.igConnected}>@{item.instagramUsername}</Text>
                          ) : (
                            <Text style={styles.igDisconnected}>No IG connected</Text>
                          )}
                        </View>
                      </View>
                    </View>

                    {isSelected ? (
                      <Check size={20} color={Colors.primary[600]} />
                    ) : (
                      <ChevronRight size={20} color={Colors.slate[400]} />
                    )}
                  </Pressable>
                );
              }}
            />

            <Pressable
              onPress={() => setCreateModalVisible(true)}
              style={styles.addStoreButton}
            >
              <Plus size={18} color={Colors.primary[600]} />
              <Text style={styles.addStoreText}>Create Another Store</Text>
            </Pressable>
          </>
        )}
      </View>

      {/* Create Store Modal */}
      <Modal
        visible={createModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setCreateModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Create New Store</Text>
              <Pressable
                onPress={() => setCreateModalVisible(false)}
                hitSlop={10}
              >
                <X size={20} color={Colors.slate[400]} />
              </Pressable>
            </View>

            {errorMsg && (
              <View style={styles.modalError}>
                <Text style={styles.modalErrorText}>{errorMsg}</Text>
              </View>
            )}

            <Text style={styles.inputLabel}>Store / Brand Name</Text>
            <TextInput
              value={storeName}
              onChangeText={(t) => {
                setStoreName(t);
                setErrorMsg(null);
              }}
              placeholder="e.g. Priya Handlooms, Urban Chic"
              placeholderTextColor={Colors.slate[400]}
              style={styles.modalInput}
              autoFocus
            />

            <Text style={styles.inputLabel}>Business Category</Text>
            <View style={styles.categoryRow}>
              {CATEGORIES.map((cat) => (
                <Pressable
                  key={cat}
                  onPress={() => setCategory(cat)}
                  style={[
                    styles.categoryChip,
                    category === cat && styles.categoryChipActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.categoryChipText,
                      category === cat && styles.categoryChipTextActive,
                    ]}
                  >
                    {cat}
                  </Text>
                </Pressable>
              ))}
            </View>

            <PrimaryButton
              title="Create Store"
              onPress={handleCreateStore}
              loading={creating}
              style={{ marginTop: Spacing.lg }}
            />
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  container: {
    flex: 1,
    padding: Spacing.lg,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    marginBottom: Spacing.xl,
  },
  logoutBtn: {
    padding: Spacing.xs,
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.slate[100],
    marginLeft: Spacing.sm,
  },
  title: {
    ...Typography.h1,
    color: Colors.slate[900],
  },
  subtitle: {
    ...Typography.caption,
    color: Colors.slate[500],
    marginTop: Spacing.xs,
  },
  listContent: {
    gap: Spacing.md,
    paddingBottom: Spacing.lg,
  },
  card: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: Colors.card,
    padding: Spacing.md,
    borderRadius: BorderRadius.xl,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  cardSelected: {
    borderColor: Colors.primary[600],
    backgroundColor: Colors.primary[50],
  },
  cardPressed: {
    opacity: 0.8,
  },
  cardLeft: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
  },
  iconCircle: {
    width: 44,
    height: 44,
    borderRadius: BorderRadius.lg,
    backgroundColor: Colors.primary[100],
    alignItems: "center",
    justifyContent: "center",
    marginRight: Spacing.md,
  },
  workspaceName: {
    ...Typography.bodyBold,
    color: Colors.slate[900],
  },
  workspaceSlug: {
    ...Typography.caption,
    color: Colors.slate[500],
    marginTop: 1,
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    marginTop: Spacing.xs,
  },
  roleBadge: {
    backgroundColor: Colors.slate[100],
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: BorderRadius.sm,
  },
  roleText: {
    ...Typography.micro,
    color: Colors.slate[700],
    fontWeight: "600",
  },
  igConnected: {
    ...Typography.micro,
    color: Colors.emerald[600],
    fontWeight: "600",
  },
  igDisconnected: {
    ...Typography.micro,
    color: Colors.amber[600],
    fontWeight: "500",
  },
  emptyContainer: {
    alignItems: "center",
    justifyContent: "center",
    padding: Spacing.xxl,
    marginTop: Spacing.xxl,
  },
  emptyIcon: {
    width: 72,
    height: 72,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.primary[50],
    alignItems: "center",
    justifyContent: "center",
    marginBottom: Spacing.lg,
  },
  emptyTitle: {
    ...Typography.h2,
    color: Colors.slate[800],
    textAlign: "center",
  },
  emptySubtitle: {
    ...Typography.body,
    color: Colors.slate[500],
    textAlign: "center",
    marginTop: Spacing.xs,
    maxWidth: 280,
  },
  emptyButton: {
    marginTop: Spacing.xl,
    minWidth: 200,
  },
  addStoreButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    padding: Spacing.md,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    borderColor: Colors.primary[200],
    backgroundColor: Colors.primary[50],
    gap: Spacing.xs,
    marginTop: Spacing.sm,
  },
  addStoreText: {
    ...Typography.captionBold,
    color: Colors.primary[700],
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "flex-end",
  },
  modalCard: {
    backgroundColor: Colors.card,
    borderTopLeftRadius: BorderRadius.xl,
    borderTopRightRadius: BorderRadius.xl,
    padding: Spacing.xl,
    paddingBottom: Spacing.xxl,
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: Spacing.lg,
  },
  modalTitle: {
    ...Typography.h2,
    color: Colors.slate[900],
  },
  modalError: {
    backgroundColor: Colors.rose[50],
    borderColor: Colors.rose[200],
    borderWidth: 1,
    borderRadius: BorderRadius.md,
    padding: Spacing.sm,
    marginBottom: Spacing.md,
  },
  modalErrorText: {
    ...Typography.captionBold,
    color: Colors.rose[600],
  },
  inputLabel: {
    ...Typography.captionBold,
    color: Colors.slate[700],
    marginBottom: Spacing.xs,
    marginTop: Spacing.sm,
  },
  modalInput: {
    height: 48,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: Spacing.md,
    ...Typography.body,
    color: Colors.slate[900],
    backgroundColor: Colors.slate[50],
  },
  categoryRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.xs,
    marginTop: Spacing.xs,
  },
  categoryChip: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    borderRadius: BorderRadius.full,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.slate[50],
  },
  categoryChipActive: {
    backgroundColor: Colors.primary[600],
    borderColor: Colors.primary[600],
  },
  categoryChipText: {
    ...Typography.captionBold,
    color: Colors.slate[600],
  },
  categoryChipTextActive: {
    color: "#fff",
  },
});
