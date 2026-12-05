/**
 * InstaPilot Mobile Design System Theme
 * Modern, minimal SaaS aesthetic with light/dark readiness.
 */

export const Colors = {
  brand: {
    purple: "#833AB4",
    pink: "#C13584",
    magenta: "#E1306C",
    orange: "#F77737",
    lavender: "#F5EEFA",
  },
  primary: {
    50: "#F5EEFA",
    100: "#EBDCF6",
    200: "#D8B4FE",
    300: "#C084FC",
    500: "#9B4DCA",
    600: "#833AB4", // Primary Instagram-inspired brand purple
    700: "#712F9D",
    800: "#5B2480",
    900: "#461B63",
  },
  indigo: {
    50: "#eef2ff",
    100: "#e0e7ff",
    200: "#c7d2fe",
    500: "#6366f1",
    600: "#4f46e5",
    700: "#4338ca",
  },
  emerald: {
    50: "#ecfdf5",
    100: "#d1fae5",
    300: "#6ee7b7",
    500: "#10b981",
    600: "#059669",
    700: "#047857",
    800: "#065f46",
  },
  amber: {
    50: "#fffbeb",
    100: "#fef3c7",
    200: "#fde68a",
    500: "#f59e0b",
    600: "#d97706",
    700: "#b45309",
    800: "#92400e",
  },
  rose: {
    50: "#fff1f2",
    100: "#ffe4e6",
    200: "#fecdd3",
    500: "#f43f5e",
    600: "#e11d48",
    700: "#be123c",
    800: "#9f1239",
  },
  slate: {
    50: "#f8fafc",
    100: "#f1f5f9",
    200: "#e2e8f0",
    300: "#cbd5e1",
    400: "#94a3b8",
    500: "#64748b",
    600: "#475569",
    700: "#334155",
    800: "#1e293b",
    900: "#0f172a",
    950: "#020617",
  },
  background: "#FAF8FC",
  card: "#FFFFFF",
  text: "#20212A",
  textMuted: "#77717F",
  border: "#EEEAF1",
};

export const Spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
};

export const BorderRadius = {
  sm: 6,
  md: 10,
  lg: 14,
  xl: 20,
  full: 9999,
};

export const Typography = {
  h1: { fontSize: 24, fontWeight: "700" as const, letterSpacing: -0.5 },
  h2: { fontSize: 20, fontWeight: "700" as const, letterSpacing: -0.3 },
  h3: { fontSize: 16, fontWeight: "600" as const },
  subheading: { fontSize: 16, fontWeight: "600" as const },
  body: { fontSize: 14, fontWeight: "400" as const },
  bodyBold: { fontSize: 14, fontWeight: "600" as const },
  caption: { fontSize: 12, fontWeight: "400" as const },
  captionBold: { fontSize: 12, fontWeight: "600" as const },
  micro: { fontSize: 10, fontWeight: "500" as const },
};
