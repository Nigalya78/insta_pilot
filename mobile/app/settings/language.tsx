import React from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  Alert,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Check, Bot, Smartphone } from "lucide-react-native";
import { Colors, Spacing, Typography, BorderRadius } from "../../src/theme";
import { useThemeColors } from "../../src/theme/use-theme";
import { AppHeader } from "../../src/components/AppHeader";
import {
  APP_LANGUAGE_OPTIONS,
} from "../../src/i18n/translations";
import {
  AppLanguageCode,
  usePreferencesStore,
} from "../../src/stores/preferences-store";
import { useWorkspaceStore } from "../../src/stores/workspace-store";
import {
  useWorkspaceAISettings,
  useUpdateWorkspaceAISettings,
} from "../../src/features/settings/hooks/use-settings";
import { canManageCatalogue } from "../../src/utils/rbac";

export default function LanguageSettingsScreen() {
  const theme = useThemeColors();
  const appLanguage = usePreferencesStore((s) => s.appLanguage);
  const setAppLanguage = usePreferencesStore((s) => s.setAppLanguage);
  const activeWorkspace = useWorkspaceStore((s) => s.activeWorkspace);
  const canEditWorkspace = canManageCatalogue(activeWorkspace?.role);

  const { data: aiSettingsRes } = useWorkspaceAISettings();
  const updateAISettings = useUpdateWorkspaceAISettings();

  const businessLang = aiSettingsRes?.settings?.language || "en";

  const handleSelectAppLanguage = async (code: AppLanguageCode) => {
    await setAppLanguage(code);
    if (canEditWorkspace && activeWorkspace?.slug) {
      updateAISettings.mutate({ appLanguage: code });
    }
  };

  const handleSelectBusinessLanguage = async (code: AppLanguageCode) => {
    if (!canEditWorkspace) {
      Alert.alert(
        "Permission Required",
        "Only workspace OWNER or ADMIN can change the Primary Business Language."
      );
      return;
    }
    try {
      await updateAISettings.mutateAsync({ language: code });
      Alert.alert(
        "Business Language Updated",
        "Primary business language saved. Customer enquiries will continue to be auto-detected in all supported languages."
      );
    } catch (err) {
      Alert.alert(
        "Update Failed",
        err instanceof Error ? err.message : "Could not update business language."
      );
    }
  };

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.background }]}>
      <AppHeader title="Language Settings" showBack />

      <ScrollView contentContainerStyle={styles.content}>
        {/* 1. App Language (Mobile UI) */}
        <View style={styles.sectionHeader}>
          <Smartphone size={16} color={theme.primary} />
          <Text style={[styles.sectionTitle, { color: theme.text }]}>
            App Interface Language
          </Text>
        </View>
        <Text style={[styles.sectionDesc, { color: theme.textMuted }]}>
          Controls mobile navigation and dashboard labels. Verified UI translations
          are available for English, Hindi, and Tamil; other languages fall back
          to English UI strings.
        </Text>

        <View
          style={[
            styles.card,
            { backgroundColor: theme.card, borderColor: theme.border, padding: 0 },
          ]}
        >
          {APP_LANGUAGE_OPTIONS.map((lang, idx) => {
            const selected = appLanguage === lang.code;
            return (
              <Pressable
                key={`app-${lang.code}`}
                onPress={() => handleSelectAppLanguage(lang.code)}
                style={[
                  styles.langRow,
                  idx < APP_LANGUAGE_OPTIONS.length - 1 && {
                    borderBottomWidth: 1,
                    borderBottomColor: theme.border,
                  },
                ]}
              >
                <View style={{ flex: 1 }}>
                  <View style={styles.nameRow}>
                    <Text style={[styles.langName, { color: theme.text }]}>
                      {lang.name} ({lang.nativeName})
                    </Text>
                    <View
                      style={[
                        styles.tierBadge,
                        {
                          backgroundColor: lang.uiVerified
                            ? Colors.emerald[50]
                            : theme.surface,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.tierText,
                          {
                            color: lang.uiVerified
                              ? Colors.emerald[700]
                              : theme.textMuted,
                          },
                        ]}
                      >
                        {lang.uiVerified ? "UI Verified" : "EN UI Fallback"}
                      </Text>
                    </View>
                  </View>
                </View>
                {selected && <Check size={18} color={theme.primary} />}
              </Pressable>
            );
          })}
        </View>

        {/* 2. Primary Business Language */}
        <View style={[styles.sectionHeader, { marginTop: Spacing.xxl }]}>
          <Bot size={16} color={Colors.emerald[600]} />
          <Text style={[styles.sectionTitle, { color: theme.text }]}>
            Primary Business Language
          </Text>
        </View>
        <Text style={[styles.sectionDesc, { color: theme.textMuted }]}>
          Sets your workspace&apos;s preferred language for seller translations and
          business operations. The AI engine continues to auto-detect customer
          enquiries across all 22 Indian Scheduled Languages + English.
        </Text>

        <View
          style={[
            styles.card,
            { backgroundColor: theme.card, borderColor: theme.border, padding: 0 },
          ]}
        >
          {APP_LANGUAGE_OPTIONS.map((lang, idx) => {
            const selected = businessLang === lang.code;
            return (
              <Pressable
                key={`biz-${lang.code}`}
                onPress={() => handleSelectBusinessLanguage(lang.code)}
                style={[
                  styles.langRow,
                  idx < APP_LANGUAGE_OPTIONS.length - 1 && {
                    borderBottomWidth: 1,
                    borderBottomColor: theme.border,
                  },
                ]}
              >
                <View style={{ flex: 1 }}>
                  <Text style={[styles.langName, { color: theme.text }]}>
                    {lang.name} ({lang.nativeName})
                  </Text>
                  <Text style={[styles.langSub, { color: theme.textMuted }]}>
                    AI detection & seller translation supported
                  </Text>
                </View>
                {selected && <Check size={18} color={Colors.emerald[600]} />}
              </Pressable>
            );
          })}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  content: { padding: Spacing.lg, paddingBottom: 36 },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 4,
  },
  sectionTitle: { ...Typography.h3 },
  sectionDesc: {
    ...Typography.caption,
    lineHeight: 18,
    marginBottom: Spacing.md,
  },
  card: {
    borderRadius: BorderRadius.xl,
    borderWidth: 1,
    overflow: "hidden",
  },
  langRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
  },
  nameRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flexWrap: "wrap",
  },
  langName: { ...Typography.bodyBold },
  langSub: { ...Typography.caption, marginTop: 2 },
  tierBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: BorderRadius.full,
  },
  tierText: { ...Typography.micro, fontWeight: "700" },
});
