//styles for dashboard based on authStyles.ts
//This file was coded by Angelo
import { StyleSheet } from "react-native";
import type { Theme } from "../theme/theme";

export const makeDashboardStyles = (t: Theme) =>
  StyleSheet.create({
    container: {
      flex: 1,
      paddingHorizontal: t.spacing.screenX,
      paddingTop: t.spacing.screenTop,
      backgroundColor: t.colors.surface2,
    },

    title: {
      fontSize: 24,
      fontWeight: "700",
      color: t.colors.text,
    },

    subtitle: {
      marginTop: 6,
      color: t.colors.textMuted,
    },

    sectionTitle: {
      marginTop: 18,
      marginBottom: 10,
      fontSize: 16,
      fontWeight: "700",
      color: t.colors.text,
    },

    card: {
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

    row: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: t.spacing.gap,
    },

    label: {
      fontSize: 14,
      fontWeight: "600",
      color: t.colors.text,
    },

    helperText: {
      marginTop: 6,
      fontSize: 12,
      color: t.colors.textMuted,
    },

    link: {
      color: t.colors.primary,
      fontWeight: "600",
    },

    input: {
      marginTop: 10,
      borderWidth: 1,
      borderColor: t.colors.border,
      borderRadius: t.radius.input,
      backgroundColor: t.colors.surface,
      paddingHorizontal: 12,
      paddingVertical: 10,
      fontSize: 14,
      color: t.colors.text,
    },

    counterPill: {
      marginTop: 10,
      alignSelf: "flex-start",
      backgroundColor: t.colors.primarySoft,
      borderRadius: t.radius.pill,
      paddingHorizontal: 10,
      paddingVertical: 6,
    },

    counterText: {
      fontSize: 12,
      fontWeight: "600",
      color: t.colors.primary,
    },
  });