// DashboardScreen.tsx
// Dashboard screen by Angelo
// Purpose: show a quick summary of the user's practice history (mock data for now)

import React, { useMemo, useCallback, useEffect, useState } from "react";
import { View, Text, Pressable, FlatList, StyleSheet } from "react-native";

import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { AuthStackParams, PracticeSession } from "../../navigation/types";

import { useTheme } from "../../theme/useTheme";
import { makeDashboardStyles } from "../../styles/dashboardStyles";

//for the profile icon
import { Ionicons } from "@expo/vector-icons";
//for loading the user's name from the backend
import * as SecureStore from "expo-secure-store";
import { ACCESS_TOKEN } from "../../constants";
import { api } from "../../api";

type DashboardScreenProps = NativeStackScreenProps<AuthStackParams, "Dashboard">;

export default function DashboardScreen({ navigation }: DashboardScreenProps) {
  const t = useTheme();
  const dashboardStyles = useMemo(() => makeDashboardStyles(t), [t]);
  const styles = useMemo(() => makeStyles(t), [t]);
  // Start with empty string until we load the user's name from the backend. 
  // This way we can personalize the greeting (like "Hello, Angelo!") if the name is available, or just show "Welcome!" if not.
  const [firstName, setFirstName] = useState<string>("");
  // useEffect after component renders
  useEffect(() => {
  const loadUserName = async () => {
    try {
      //Read access token saved during login from SecureStore
      const token = await SecureStore.getItemAsync(ACCESS_TOKEN);
      // If there's no token, stop here (user is not logged in or token is missing)
      if (!token) return;

      // "/home" that returns { name: "Angelo" }
      const res = await api.get("/home", {
        headers: { Authorization: `Bearer ${token}` },
      });
      //Pull name out and support a few different possible fields just in case the backend sends it in a different way. 
      // If name isn't found, default to empty string.
      const name =
      res.data?.name || res.data?.first_name || res.data?.firstName || "";
      setFirstName(name);
    } catch (err) {
      // Prevent app from crashing and logs issue
      console.log("Failed to load user name:", err);
    }
  };

    loadUserName();
  }, []);
  // Mock session data so we can build the UI before the backend is connected.
 const sessions: PracticeSession[] = useMemo(
  () => [
    {
      id: 1, // Added by Angelo: PracticeSession.id is number
      dateLabel: "February 4, 2026",
      durationMin: 25,
      passagesCount: 2,
      avgScorePercent: 78,
      languageTags: ["EN"],
      passages: [
        {
          id: 1, // Added by Angelo: PassageAttempt.id is number
          title: "I Have a Dream (excerpt)",
          languageTag: "EN",
          scorePercent: 92,
          accuracyPercent: 92,
          wordsMatched: 184,
          wordsTotal: 200,
          mispronounced: 8,
          skipped: 4,
          added: 2,
          timing: 2,
          tokens: [
            { word: "I", status: "correct" },
            { word: "have", status: "correct" },
            { word: "a", status: "correct" },
            { word: "dream", status: "correct" },
            { word: "that", status: "correct" },
            { word: "one", status: "correct" },
            { word: "day", status: "mispronounced" },
            { word: "this", status: "correct" },
            { word: "nation", status: "timing" },
            { word: "will", status: "correct" },
            { word: "rise", status: "correct" },
            { word: "up", status: "correct" },
          ],
        },
        {
          id: 2, // Added by Angelo
          title: "The Road Not Taken (excerpt)",
          languageTag: "EN",
          scorePercent: 65,
          accuracyPercent: 65,
          wordsMatched: 130,
          wordsTotal: 200,
          mispronounced: 12,
          skipped: 6,
          added: 3,
          timing: 1,
          tokens: [
            { word: "Two", status: "correct" },
            { word: "roads", status: "correct" },
            { word: "diverged", status: "correct" },
            { word: "in", status: "correct" },
            { word: "a", status: "correct" },
            { word: "yellow", status: "correct" },
            { word: "wood", status: "timing" },
            { word: "and", status: "skipped" },
            { word: "I", status: "correct" },
            { word: "took", status: "correct" },
            { word: "the", status: "correct" },
            { word: "one", status: "mispronounced" },
          ],
        },
      ],
    },
    {
      id: 2, // Added by Angelo
      dateLabel: "February 2, 2026",
      durationMin: 38,
      passagesCount: 3,
      avgScorePercent: 67,
      languageTags: ["FR"],
      passages: [],
    },
    {
      id: 3, // Added by Angelo
      dateLabel: "January 29, 2026",
      durationMin: 12,
      passagesCount: 1,
      avgScorePercent: 81,
      languageTags: ["AR"],
      passages: [],
    },
    {
      id: 4, // Added by Angelo
      dateLabel: "January 27, 2026",
      durationMin: 22,
      passagesCount: 2,
      avgScorePercent: 91,
      languageTags: ["EN"],
      passages: [],
    },
  ],
  []
);

// Calculate total passages across all sessions for the Progress Analytics screen
const totalPassages = useMemo(() => {
  return sessions.reduce((sum, s) => sum + s.passagesCount, 0);
}, [sessions]);

  /**
   * These values are calculated from the sessions list for the top 3 stat cards.
   * - avg = average of all session average scores
   * - best = highest session average score
   * - count = how many sessions exist
   */
  const stats = useMemo(() => {
    if (sessions.length === 0) return { avg: 0, best: 0, count: 0 };

    const count = sessions.length;
    const best = Math.max(...sessions.map((s) => s.avgScorePercent));
    const avg = Math.round(
      sessions.reduce((sum, s) => sum + s.avgScorePercent, 0) / count
    );

    return { avg, best, count };
  }, [sessions]);

  /**
   * Renders one session "card" in the FlatList.
   * Pressing a card navigates to the SessionDetails screen and sends the session data.
   */
  const renderSession = useCallback(
    ({ item }: { item: PracticeSession }) => {
      return (
        <Pressable
          onPress={() => navigation.navigate("SessionDetails", { session: item })}
          style={({ pressed }) => [
            styles.sessionCard,
            pressed && { opacity: 0.92 },
          ]}
        >
          <View style={styles.sessionRow}>
            {/* Left side: title, date, tags, meta info */}
            <View style={{ flex: 1 }}>
              <View style={styles.sessionTitleRow}>
                <Text style={styles.sessionTitle}>Practice Session</Text>

                <View style={styles.langRow}>
                  {item.languageTags.map((tag) => (
                    <View key={tag} style={styles.langPill}>
                      <Text style={styles.langPillText}>{tag}</Text>
                    </View>
                  ))}
                </View>
              </View>

              <Text style={styles.sessionDate}>{item.dateLabel}</Text>

              <View style={styles.metaRow}>
              <View style={styles.metaItem}>
              <Ionicons name="time-outline" size={14} color={t.colors.textMuted} />
              <Text style={styles.metaText}>{item.durationMin} min</Text>
              </View>

            <View style={styles.metaItem}>
              <Ionicons name="book-outline" size={14} color={t.colors.textMuted} />
              <Text style={styles.metaText}>
              {item.passagesCount} {item.passagesCount === 1 ? "passage" : "passages"}
                </Text>
                </View>
              </View>
            </View>

            {/* Right side: score */}
            <View style={styles.scoreWrap}>
              <Text style={[styles.score, scoreColor(item.avgScorePercent, t)]}>
                {item.avgScorePercent}%
              </Text>
              <Text style={styles.scoreLabel}>Avg Score</Text>
            </View>
          </View>
        </Pressable>
      );
    },
    [navigation, styles, t]
  );

  return (
    <View style={dashboardStyles.container}>
      <View style={styles.headerRow}>
      <Text style={styles.headerTitle}>
        {firstName ? `Hello, ${firstName}!` : "Welcome!"}
      </Text>

      <Pressable
       onPress={() => navigation.navigate("ProfileSettings")}
        style={({ pressed }) => [
         styles.profileIcon,
         pressed && { opacity: 0.7 },
        ]}
      >
        <Ionicons
          name="settings-outline"
          size={28}
          color={t.colors.primary}
        />
      </Pressable>
    </View>
      <Text style={dashboardStyles.subtitle}>Track your progress and practice</Text>

      {/* Top stat cards row and pressable for the progress analytics*/}
      <View style={[dashboardStyles.row, { marginTop: 18 }]}>
        <Pressable
        onPress={() =>
          navigation.navigate("ProgressAnalytics", {
            overallAvgScore: stats.avg,
            totalPassages,
          })
        }
        style={({ pressed }) => [
          dashboardStyles.card,
          styles.statCard,
          pressed && { opacity: 0.92 },
        ]}
        >
          <Ionicons name="analytics-outline" size={18} color={t.colors.textMuted} style={styles.statIcon} />
          <Text style={styles.statValue}>{stats.avg}%</Text>
          <Text style={styles.statLabel}>Avg Score</Text>
          </Pressable>
          
          <View style={[dashboardStyles.card, styles.statCard]}>
            <Ionicons name="calendar-outline" size={18} color={t.colors.textMuted} style={styles.statIcon} />
            <Text style={styles.statValue}>{stats.count}</Text>
            <Text style={styles.statLabel}>Sessions</Text>
            </View>
            
            <View style={[dashboardStyles.card, styles.statCard]}>
              <Ionicons name="trophy-outline" size={18} color={t.colors.textMuted} style={styles.statIcon} />
              <Text style={styles.statValue}>{stats.best}%</Text>
              <Text style={styles.statLabel}>Best</Text>
              </View>
              </View>


      {/* Start new session button */}
      <Pressable
      style={styles.startBtn}
      onPress={() => navigation.navigate("NewSessionSetup")}
      >
    <Text style={styles.startBtnText}>+  Start New Session</Text>
    </Pressable>

      {/* Session history list */}
      <Text style={dashboardStyles.sectionTitle}>Previous Sessions</Text>

      <FlatList
        data={sessions}
        keyExtractor={(item) => String(item.id)}
        renderItem={renderSession}
        contentContainerStyle={{ paddingBottom: 24 }}
        ItemSeparatorComponent={() => <View style={{ height: 12 }} />}
        showsVerticalScrollIndicator={false}
      />
    </View>
  );
}

/**
 * Returns a color style depending on how good the score is.
 * This helps the user quickly recognize strong vs weaker sessions.
 */
function scoreColor(score: number, t: any) {
  if (score >= 90) return { color: t.colors.success };
  if (score >= 75) return { color: t.colors.primary };
  return { color: t.colors.warning };
}

function makeStyles(t: any) {
  return StyleSheet.create({
    headerTitle: { fontSize: 28, fontWeight: "800", color: t.colors.text },

    headerRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
    },

    profileIcon: { padding: 2 },

    statCard: { flex: 1, alignItems: "center", paddingVertical: 16 },
    statIcon: { marginBottom: 6 }, // Added by Angelo (used by Ionicons)
    statValue: { fontSize: 22, fontWeight: "800", color: t.colors.text },
    statLabel: { marginTop: 4, fontSize: 12, fontWeight: "600", color: t.colors.textMuted },

    startBtn: {
      marginTop: 14,
      borderRadius: 16,
      paddingVertical: 14,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: t.colors.primary,
      shadowColor: "#000",
      shadowOpacity: 0.08,
      shadowRadius: 10,
      elevation: 2,
    },
    startBtnText: { color: "#fff", fontSize: 14, fontWeight: "800" },

    sessionCard: {
      backgroundColor: t.colors.surface,
      borderRadius: 16,
      padding: 14,
      shadowColor: "#000",
      shadowOpacity: 0.06,
      shadowRadius: 12,
      elevation: 2,
      borderWidth: 1,
      borderColor: t.colors.border,
    },
    sessionRow: { flexDirection: "row", alignItems: "center", gap: 12 },

    sessionTitleRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
    },
    sessionTitle: { fontSize: 16, fontWeight: "800", color: t.colors.text },

    langRow: { flexDirection: "row", gap: 6, flexWrap: "wrap", marginLeft: 10 },
    langPill: {
      backgroundColor: t.colors.primarySoft,
      borderRadius: 8,
      paddingHorizontal: 8,
      paddingVertical: 3,
    },
    langPillText: { fontSize: 11, fontWeight: "800", color: t.colors.primary },

    sessionDate: { marginTop: 6, fontSize: 12, color: t.colors.textMuted, fontWeight: "600" },

    metaRow: { marginTop: 10, flexDirection: "row", gap: 14 },
    metaItem: { flexDirection: "row", alignItems: "center", gap: 6 }, // Added by Angelo
    metaText: { fontSize: 12, color: t.colors.textMuted, fontWeight: "700" },

    scoreWrap: { width: 82, alignItems: "flex-end", justifyContent: "center" },
    score: { fontSize: 22, fontWeight: "900" },
    scoreLabel: { marginTop: 2, fontSize: 11, color: t.colors.textMuted, fontWeight: "700" },
  });
}