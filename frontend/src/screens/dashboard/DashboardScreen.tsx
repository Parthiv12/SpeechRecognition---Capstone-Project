//dashboard when the user logs in, empty for now
//add character limit for passages, and show changes in character number live
import React, { useMemo } from "react";
import { View, Text, Pressable, FlatList, StyleSheet } from "react-native";

import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { AuthStackParams } from "../../navigation/types";

import { dashboardStyles } from "../../styles/dashboardStyles";

type DashboardScreenProps = NativeStackScreenProps<AuthStackParams, "Dashboard">;

/**
 * a "session" = one complete practice attempt:
 * Setup (pick passage + reference audio) -> user records -> we generate results.
 * So the dashboard should show previous sessions!! not previous passages
 */
type Session = {
  id: string;

  // What the user practiced (the passage title/name is still useful as a label)
  sessionTitle: string;
  languageTag: string; // e.g. "EN"

  // When this session happened
  dateLabel: string; // keep as a string for now; later we can store ISO date and format it

  // Results for THIS session
  scorePercent: number; // 0-100
  wordsMatched: number;
  wordsTotal: number;
  wrongCount: number;
  skippedCount: number;
};

export default function DashboardScreen({ navigation }: DashboardScreenProps) {
  /**
   * Placeholder/mock data for UI development.
   * Later: replace this with data fetched from the backend/DB.
   */
  const sessions: Session[] = useMemo(
    () => [
      {
        id: "s1",
        sessionTitle: "Spanish Practice - El Principito",
        languageTag: "ES",
        dateLabel: "January 27, 2026",
        scorePercent: 87,
        wordsMatched: 235,
        wordsTotal: 270,
        wrongCount: 12,
        skippedCount: 15,
      },
      {
        id: "s2",
        sessionTitle: "English Speech - The Raven",
        languageTag: "EN",
        dateLabel: "January 25, 2026",
        scorePercent: 92,
        wordsMatched: 184,
        wordsTotal: 200,
        wrongCount: 8,
        skippedCount: 4,
      },
      {
        id: "s3",
        sessionTitle: "French Article - La Vie en Rose",
        languageTag: "FR",
        dateLabel: "January 24, 2026",
        scorePercent: 78,
        wordsMatched: 87,
        wordsTotal: 112,
        wrongCount: 15,
        skippedCount: 3,
      },
      {
        id: "s4",
        sessionTitle: "Albanian Text - Nënë Tereza",
        languageTag: "AL",
        dateLabel: "January 23, 2026",
        scorePercent: 65,
        wordsMatched: 45,
        wordsTotal: 69,
        wrongCount: 18,
        skippedCount: 4,
      },
    ],
    []
  );

  /**
   * Small derived stats for the "Avg / Attempts / Best" cards.
   * useMemo avoids recomputing on every render.
   */
  const stats = useMemo(() => {
    if (sessions.length === 0) {
      return { avg: 0, best: 0, count: 0 };
    }

    const count = sessions.length;
    const best = Math.max(...sessions.map((s) => s.scorePercent));
    const avg = Math.round(sessions.reduce((sum, s) => sum + s.scorePercent, 0) / count);

    return { avg, best, count };
  }, [sessions]);

  /**
   * Renders one "Previous Sessions" card.
   */
  const renderSession = ({ item }: { item: Session }) => {
    return (
      <View style={[dashboardStyles.card, styles.sessionCard]}>
        <View style={styles.sessionTopRow}>
          {/* Left side: title/date/metrics */}
          <View style={{ flex: 1 }}>
            <View style={styles.titleRow}>
              <Text style={styles.sessionTitle} numberOfLines={1}>
                {item.sessionTitle}
              </Text>

              <View style={styles.langPill}>
                <Text style={styles.langPillText}>{item.languageTag}</Text>
              </View>
            </View>

            <Text style={styles.sessionDate}>{item.dateLabel}</Text>

            <View style={styles.metaRow}>
              <Text style={styles.metaText}>
                {item.wordsMatched}/{item.wordsTotal} words
              </Text>
              <Text style={[styles.metaText, styles.metaBad]}>
                {item.wrongCount} wrong
              </Text>
              <Text style={[styles.metaText, styles.metaBad]}>
                {item.skippedCount} skipped
              </Text>
            </View>
          </View>

          {/* Right side: big score */}
          <View style={styles.scoreWrap}>
            <Text style={[styles.score, scoreColor(item.scorePercent)]}>
              {item.scorePercent}%
            </Text>
            <Text style={styles.scoreLabel}>Score</Text>
          </View>
        </View>

        {/* repeat this session (later we'll use sessionId to start a new run) */}
        <Pressable
          style={styles.tryAgainBtn}
          onPress={() => {
            // TODO later:
            // - navigate to Setup, pre-fill passage/reference based on session
            // - or navigate to Results for this session
            // Example:
            // navigation.navigate("Results", { sessionId: item.id });
          }}
        >
          <Text style={styles.tryAgainText}>Try Again</Text>
        </Pressable>
      </View>
    );
  };

  return (
    <View style={dashboardStyles.container}>
      {/* Header */}
      <Text style={styles.headerTitle}>Dashboard</Text>
      <Text style={dashboardStyles.subtitle}>Track your progress and practice</Text>

      {/* Stat cards row */}
      <View style={[dashboardStyles.row, { marginTop: 18 }]}>
        <View style={[dashboardStyles.card, styles.statCard]}>
          <Text style={styles.statValue}>{stats.avg}%</Text>
          <Text style={styles.statLabel}>Avg Score</Text>
        </View>

        <View style={[dashboardStyles.card, styles.statCard]}>
          <Text style={styles.statValue}>{stats.count}</Text>
          <Text style={styles.statLabel}>Sessions</Text>
        </View>

        <View style={[dashboardStyles.card, styles.statCard]}>
          <Text style={styles.statValue}>{stats.best}%</Text>
          <Text style={styles.statLabel}>Best</Text>
        </View>
      </View>

      {/* Start new session */}
      <Pressable
        style={styles.startBtn}
        onPress={() => {
          // TODO: route to Setup screen once your navigation stack has it ready.
          // navigation.navigate("Setup");
        }}
      >
        <Text style={styles.startBtnText}>+  Start New Practice</Text>
      </Pressable>

      {/* List of previous sessions */}
      <Text style={dashboardStyles.sectionTitle}>Previous Sessions</Text>

      <FlatList
        data={sessions}
        keyExtractor={(item) => item.id}
        renderItem={renderSession}
        contentContainerStyle={{ paddingBottom: 24 }}
        ItemSeparatorComponent={() => <View style={{ height: 12 }} />}
        showsVerticalScrollIndicator={false}
      />
    </View>
  );
}

/**
 * Local styles: use dashboardStyles for shared/common stuff,
 * then keep screen-specific tweaks here.
 */
const styles = StyleSheet.create({
  headerTitle: {
    fontSize: 28,
    fontWeight: "800",
    color: "#111",
  },

  statCard: {
    flex: 1,
    alignItems: "center" as const,
    paddingVertical: 16,
  },

  statValue: {
    fontSize: 22,
    fontWeight: "800",
    color: "#111",
  },

  statLabel: {
    marginTop: 6,
    fontSize: 12,
    fontWeight: "600",
    color: "#666",
  },

  startBtn: {
    marginTop: 14,
    borderRadius: 16,
    paddingVertical: 14,
    alignItems: "center" as const,
    justifyContent: "center" as const,
    backgroundColor: "#1E66F5",
    shadowColor: "#000",
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 2,
  },

  startBtnText: {
    color: "#fff",
    fontSize: 14,
    fontWeight: "700",
  },

  sessionCard: {
    padding: 16,
  },

  sessionTopRow: {
    flexDirection: "row" as const,
    gap: 12,
  },

  titleRow: {
    flexDirection: "row" as const,
    alignItems: "center" as const,
    gap: 8,
  },

  sessionTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: "#111",
    flexShrink: 1 as const,
  },

  langPill: {
    backgroundColor: "#EEF3FF",
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },

  langPillText: {
    fontSize: 11,
    fontWeight: "800",
    color: "#1E66F5",
  },

  sessionDate: {
    marginTop: 6,
    fontSize: 12,
    color: "#666",
  },

  metaRow: {
    marginTop: 10,
    flexDirection: "row" as const,
    gap: 12,
    flexWrap: "wrap" as const,
  },

  metaText: {
    fontSize: 12,
    color: "#666",
    fontWeight: "600",
  },

  metaBad: {
    color: "#D64545",
  },

  scoreWrap: {
    width: 64,
    alignItems: "flex-end" as const,
    justifyContent: "center" as const,
  },

  score: {
    fontSize: 20,
    fontWeight: "900",
  },

  scoreLabel: {
    marginTop: 2,
    fontSize: 11,
    color: "#666",
    fontWeight: "700",
  },

  tryAgainBtn: {
    marginTop: 14,
    borderRadius: 14,
    paddingVertical: 12,
    alignItems: "center" as const,
    backgroundColor: "#F0F3FA",
  },

  tryAgainText: {
    fontSize: 13,
    fontWeight: "800",
    color: "#333",
  },
});

/**
 * pick a score color based on thresholds.
 */
function scoreColor(score: number) {
  if (score >= 90) return { color: "#1F8F4A" }; // green
  if (score >= 75) return { color: "#1E66F5" }; // blue
  return { color: "#D86B00" }; // orange
}
