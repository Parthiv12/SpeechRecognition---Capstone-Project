// authStyles.ts
// Shared, theme-based styles for authentication screens (Login, Signup, Forgot Password).
// By Sarah
// Modified by Angelo to factor in dark mode
import { StyleSheet } from "react-native";
import type { Theme } from "../theme/theme";

export const makeAuthStyles = (t: Theme) =>
  StyleSheet.create({
    container: {
      flex: 1,
      paddingHorizontal: t.spacing.screenX,
      paddingTop: t.spacing.screenTop,
      backgroundColor: t.colors.surface2,
    },

    logoContainer: {
      alignItems: "center",
      marginBottom: 16,
    },

    logo: {
      width: 200,
      height: 200,
      marginBottom: -10,
    },

    tagLine: {
      marginTop: 4,
      fontSize: 14,
      color: t.colors.textMuted,
      marginBottom: 10,
    },

    appTitle: {
      fontSize: 24,
      fontWeight: "700",
      textAlign: "center",
      marginTop: -30,
      color: t.colors.text,
    },

    card: {
      marginTop: 26,
      backgroundColor: t.colors.surface,
      borderRadius: t.radius.card,
      padding: t.spacing.cardPad,
      shadowColor: "#000",
      shadowOpacity: 0.06,
      shadowRadius: 10,
      elevation: 2,
      borderWidth: 1,
      borderColor: t.colors.border,
    },

    header: {
      fontSize: 20,
      fontWeight: "700",
      marginBottom: 14,
      color: t.colors.text,
    },

    link: {
      color: t.colors.primary,
      fontWeight: "600",
    },

    footerRow: {
      flexDirection: "row",
      justifyContent: "center",
      marginTop: 14,
    },

    footerText: {
      color: t.colors.textMuted,
    },

    scrollContent: {
      flexGrow: 1,
    },
  });