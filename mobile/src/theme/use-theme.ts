import { useColorScheme } from "react-native";
import { Colors } from "./index";
import { usePreferencesStore } from "../stores/preferences-store";

export interface ThemePalette {
  isDark: boolean;
  background: string;
  card: string;
  surface: string;
  text: string;
  textMuted: string;
  border: string;
  primary: string;
  primarySoft: string;
}

export function useThemeColors(): ThemePalette {
  const systemScheme = useColorScheme();
  const themeMode = usePreferencesStore((s) => s.themeMode);

  const isDark =
    themeMode === "dark" || (themeMode === "system" && systemScheme === "dark");

  if (isDark) {
    return {
      isDark: true,
      background: "#111116",
      card: "#1B1A24",
      surface: "#242230",
      text: "#F4F2F7",
      textMuted: "#B4AEC0",
      border: "#2A2736",
      primary: "#A855F7",
      primarySoft: "rgba(131, 58, 180, 0.20)",
    };
  }

  return {
    isDark: false,
    background: Colors.background,
    card: Colors.card,
    surface: "#FAF8FC",
    text: Colors.text,
    textMuted: Colors.textMuted,
    border: Colors.border,
    primary: Colors.primary[600],
    primarySoft: Colors.primary[50],
  };
}
