import React, { useMemo } from "react";
import { View, Text, StyleSheet } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { AuthStackParams } from "../../navigation/types";
import type { Theme } from "../../theme/theme";
import { useTheme } from "../../theme/useTheme";
import { makeDashboardStyles } from "../../styles/dashboardStyles"; //using some shared styles from the dashboard for consistency
import { Ionicons } from "@expo/vector-icons"; // Added by Angelo

type Props = NativeStackScreenProps<AuthStackParams, "ProgressAnalytics">;

export default function ProgressAnalyticsScreen({ route }: Props) {
  const t = useTheme();
  const dashboardStyles = useMemo(() => makeDashboardStyles(t), [t]);
  const styles = useMemo(() => makeStyles(t), [t]);

  const { overallAvgScore, totalPassages } = route.params;

  return (
    <SafeAreaView style={dashboardStyles.container} edges={["left", "right", "bottom"]}>
      {/* Placeholder for future analytics components, such as charts or detailed breakdowns */}
      <View style={[dashboardStyles.row, { marginTop: -10 }]}>
        <View style={[dashboardStyles.card, styles.statCard]}>
          <View style={[styles.iconBubble, styles.iconBubbleSuccess]}>
            <Ionicons name="analytics-outline" size={18} color={t.colors.textMuted} style={styles.statIcon} />
          </View>

          <View style={{ flex: 1 }}>
            <Text style={styles.value}>{overallAvgScore}%</Text>
            <Text style={dashboardStyles.helperText}>Overall Avg Score</Text>
          </View>
        </View>

        <View style={[dashboardStyles.card, styles.statCard]}>
          <View style={[styles.iconBubble, styles.iconBubblePrimary]}>
            <Ionicons name="book-outline" size={18} color={t.colors.textMuted} style={styles.statIcon} />
          </View>

          <View style={{ flex: 1 }}>
            <Text style={styles.value}>{totalPassages}</Text>
            <Text style={dashboardStyles.helperText}>Total Passages</Text>
          </View>
        </View>
      </View>
    </SafeAreaView>
  );
}
// Note: the overallAvgScore and totalPassages are just placeholders for now until we connect to the backend and get real data.
// Progress Analytics unique styles
function makeStyles(t: Theme) {
  return StyleSheet.create({
    statCard: {
      flex: 1,
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      padding: 16,
    },
    iconBubble: {
      width: 40,
      height: 40,
      borderRadius: 20,
      alignItems: "center",
      justifyContent: "center",
    },
    iconBubbleSuccess: {
      backgroundColor: "rgba(46,125,50,0.12)",
    },
    iconBubblePrimary: {
      backgroundColor: t.colors.primarySoft,
    },
    icon: { fontSize: 16 },
    value: { fontSize: 22, fontWeight: "900", color: t.colors.text },
    statIcon: { marginBottom: 0 }, // Added by Angelo (used by Ionicons)
  });
}