// Authored by Angelo
// Defines the light and dark themes for the application, including colors, spacing, and border radius values
export type Theme = {
  colors: {
    bg: string;
    surface: string;
    surface2: string;
    border: string;

    text: string;
    textMuted: string;

    primary: string;
    primarySoft: string;

    success: string;
    warning: string;
    danger: string;
  };
  spacing: {
    screenX: number;
    screenTop: number;
    cardPad: number;
    gap: number;
  };
  radius: {
    card: number;
    pill: number;
    input: number;
  };
};

export const lightTheme: Theme = {
  colors: {
    bg: "#FFFFFF",
    surface: "#FFFFFF",
    surface2: "#F6F8FF",
    border: "#E3E7F5",

    text: "#111111",
    textMuted: "#666666",

    primary: "#1E66F5",
    primarySoft: "#EEF3FF",

    success: "#059669",
    warning: "#D97706",
    danger: "#D24B4B",
  },
  spacing: {
    screenX: 18,
    screenTop: 70,
    cardPad: 18,
    gap: 12,
  },
  radius: {
    card: 16,
    pill: 999,
    input: 12,
  },
};

export const darkTheme: Theme = {
  ...lightTheme,
  colors: {
    ...lightTheme.colors,
    bg: "#070A10",
    surface: "#0D1422",
    surface2: "#0B111D",
    border: "rgba(255,255,255,0.10)",
    text: "#FFFFFF",
    textMuted: "rgba(255,255,255,0.65)",
    primarySoft: "rgba(30,102,245,0.18)",
  },
};