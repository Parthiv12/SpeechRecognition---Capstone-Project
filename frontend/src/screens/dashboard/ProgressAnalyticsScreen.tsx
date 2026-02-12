import React from "react";
import { View, Text, StyleSheet } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { AuthStackParams } from "../../navigation/types";
import { dashboardStyles } from "../../styles/dashboardStyles"; //using some shared styles from the dashboard for consistency

type Props = NativeStackScreenProps<AuthStackParams, "ProgressAnalytics">;

export default function ProgressAnalyticsScreen({ route }: Props) {
  const { overallAvgScore, totalPassages } = route.params;

  return (
    <SafeAreaView style={dashboardStyles.container} edges={["left", "right", "bottom"]}>
      {/* Placeholder for future analytics components, such as charts or detailed breakdowns */}
      <View style={[dashboardStyles.row, { marginTop: -10 }]}>
        <View style={[dashboardStyles.card, styles.statCard]}>
          <View style={[styles.iconBubble, { backgroundColor: "#E9FBEF" }]}>
            <Text style={styles.icon}>📈</Text>
          </View>

          <View style={{ flex: 1 }}>
            <Text style={styles.value}>{overallAvgScore}%</Text>
            <Text style={dashboardStyles.helperText}>Overall Avg Score</Text>
          </View>
        </View>

        <View style={[dashboardStyles.card, styles.statCard]}>
          <View style={[styles.iconBubble, { backgroundColor: "#EEF3FF" }]}>
            <Text style={styles.icon}>📖</Text>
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
const styles = StyleSheet.create({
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
  icon: { fontSize: 16 },
  value: { fontSize: 22, fontWeight: "900", color: "#111" },
});
