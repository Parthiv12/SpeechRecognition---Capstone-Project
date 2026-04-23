// This file renders the main dashboard screen for SpeechMatch.
//
// It is responsible for:
// - Loading the signed-in user's first name for the dashboard greeting
// - Fetching and displaying saved practice sessions from the backend
// - Showing top-level dashboard summary cards for sessions, passages, and trophies
// - Linking to Progress Analytics and supporting trophy-language swapping on the dashboard
// - Letting the user rename or delete previous sessions
// - Providing the main entry point for starting a new practice session
//
// Angelo implemented the dashboard logic and session management flow.
// Sarah contributed parts of the top-section layout and visual presentation.

import React, { useMemo, useCallback, useEffect, useState } from "react";
import { Alert, TextInput, Modal, View, Text, Pressable, FlatList, StyleSheet } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect } from "@react-navigation/native";

import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { AuthStackParams, PracticeSession } from "../../navigation/types";

import { useTheme } from "../../theme/useTheme";
import { makeDashboardStyles } from "../../styles/dashboardStyles";
import { Ionicons } from "@expo/vector-icons";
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
  const [sessions, setSessions] = useState<PracticeSession[]>([]);
  const [isLoadingSessions, setIsLoadingSessions] = useState(false);
  const [editModalVisible, setEditModalVisible] = useState(false);
  const [editingSessionId, setEditingSessionId] = useState<number | null>(null);
  const [editingSessionName, setEditingSessionName] = useState("");
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [trophyLanguageIndex, setTrophyLanguageIndex] = useState(0);

  const loadSessions = useCallback(async () => {
    try {
      setIsLoadingSessions(true);
      const token = await SecureStore.getItemAsync(ACCESS_TOKEN);
      // If there's no token, stop here
      if (!token) {
        setSessions([]);
        return;
      }

      const res = await api.get("/sessions/history", {
        headers: { Authorization: `Bearer ${token}` },
      });

      const sessionData = Array.isArray(res.data) ? res.data : [];
      setSessions(sessionData);
    } catch (err) {
      console.log("Failed to load sessions:", err);
    } finally {
      setIsLoadingSessions(false);
    }
  }, []);

  // useEffect after component renders
  const loadUserName = useCallback(async () => {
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
  }, []);

  useEffect(() => {
    loadUserName();
  }, [loadUserName]);

  useFocusEffect(
    React.useCallback(() => {
      loadSessions();
    }, [loadSessions])
  );

  const stats = useMemo(() => {
    const trophyLanguages = getTrophyLanguages(sessions);
    const activeTrophyLanguage =
      trophyLanguages.length > 0
        ? trophyLanguages[trophyLanguageIndex % trophyLanguages.length]
        : null;

    // Keep the trophy card derived from the same session snapshot as the
    // other summary cards so the dashboard header stays  consistent
    return {
      totalSessions: sessions.length,
      totalPassages: getTotalPassages(sessions),
      trophyLanguages,
      trophyLanguage: activeTrophyLanguage,
    };
  }, [sessions, trophyLanguageIndex]);

  const trophyTier = useMemo(() => {
    return stats.trophyLanguage ? getTrophyTier(stats.trophyLanguage.avgScore) : null;
  }, [stats.trophyLanguage]);

  const formatSessionDuration = useCallback((durationMin: number) => {
    const safeDuration = Number.isFinite(durationMin) ? Math.max(0, durationMin) : 0;
    let minWhole = Math.floor(safeDuration);
    const secWhole = Math.round((safeDuration - minWhole) * 60);

    if (minWhole >= 60) {
      const hrWhole = Math.floor(minWhole / 60);
      minWhole = minWhole % 60;
      return minWhole > 0 ? `${hrWhole} hr ${minWhole} min` : `${hrWhole} min`;
    } else if (minWhole > 0) {
      return secWhole > 0 ? `${minWhole} min ${secWhole} sec` : `${minWhole} min`;
    }

    return `${secWhole} sec`;
  }, []);

  const getSessionName = useCallback((session: PracticeSession) => {
    return (session as any).name || "Practice Session";
  }, []);

  const openEditModal = useCallback((session: PracticeSession) => {
    setEditingSessionId(session.id);
    setEditingSessionName(getSessionName(session));
    setEditModalVisible(true);
  }, [getSessionName]);

  const closeEditModal = useCallback(() => {
    setEditModalVisible(false);
    setEditingSessionId(null);
    setEditingSessionName("");
  }, []);

  const handleRenameSession = useCallback(async () => {
    const trimmedName = editingSessionName.trim();

    if (!editingSessionId) return;

    if (!trimmedName) {
      Alert.alert("Missing Name", "Please enter a session name.");
      return;
    }

    try {
      setIsSavingEdit(true);
      const token = await SecureStore.getItemAsync(ACCESS_TOKEN);
      if (!token) return;

      await api.patch(
        `/sessions/${editingSessionId}`,
        { name: trimmedName },
        { headers: { Authorization: `Bearer ${token}` } }
      );

      setSessions((prev) =>
        prev.map((s) =>
          s.id === editingSessionId ? ({ ...s, name: trimmedName } as PracticeSession) : s
        )
      );

      closeEditModal();
    } catch (err) {
      console.log("Failed to rename session:", err);
      Alert.alert("Error", "Could not update session.");
    } finally {
      setIsSavingEdit(false);
    }
  }, [editingSessionId, editingSessionName, closeEditModal]);

  // Added by Angelo: delete session from dashboard
  const handleDeleteSession = useCallback(async (sessionId: number) => {
    try {
      const token = await SecureStore.getItemAsync(ACCESS_TOKEN);
      if (!token) return;

      await api.delete(`/sessions/${sessionId}`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      setSessions((prev) => prev.filter((s) => s.id !== sessionId));
    } catch (err) {
      console.log("Failed to delete session:", err);
      Alert.alert("Error", "Could not delete session.");
    }
  }, []);


  const renderSession = useCallback(
    ({ item }: { item: PracticeSession }) => {
      return (
        <View style={styles.sessionCard}>
          <Pressable
            onPress={() => navigation.navigate("SessionDetails", { session: item })}
            style={({ pressed }) => [
              pressed && { opacity: 0.92 },
            ]}
          >
            <View style={styles.sessionRow}>
              {/* Left side: title, date, tags, meta info */}
              <View style={{ flex: 1 }}>
                <View style={styles.sessionTitleRow}>
                  <Text style={styles.sessionTitle}>{getSessionName(item)}</Text>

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
                    <Text style={styles.metaText}>{formatSessionDuration(item.durationMin)}</Text>
                  </View>

                  <View style={styles.metaItem}>
                    <Ionicons name="book-outline" size={14} color={t.colors.textMuted} />
                    <Text style={styles.metaText}>
                      {item.passagesCount} {item.passagesCount === 1 ? "passage" : "passages"}
                    </Text>
                  </View>
                </View>
              </View>

              <View style={styles.scoreWrap}>
                <Text style={[styles.score, scoreColor(item.avgScorePercent, t)]}>
                  {item.avgScorePercent}%
                </Text>
                <Text style={styles.scoreLabel}>Avg Score</Text>
              </View>
            </View>
          </Pressable>

          <View style={styles.sessionActionsRow}>
            <Pressable
              onPress={() => openEditModal(item)}
              style={({ pressed }) => [
                styles.actionButton,
                pressed && { opacity: 0.75 },
              ]}
            >
              <Ionicons name="create-outline" size={14} color={t.colors.primary} />
              <Text style={[styles.actionText, { color: t.colors.primary }]}>Edit Title</Text>
            </Pressable>

            <Pressable
              onPress={() =>
                Alert.alert(
                  "Delete Session",
                  "Are you sure you want to delete this session?",
                  [
                    { text: "Cancel", style: "cancel" },
                    {
                      text: "Delete",
                      style: "destructive",
                      onPress: () => handleDeleteSession(item.id),
                    },
                  ]
                )
              }
              style={({ pressed }) => [
                styles.actionButton,
                pressed && { opacity: 0.75 },
              ]}
            >
              <Ionicons name="trash-outline" size={14} color={t.colors.danger} />
              <Text style={[styles.actionText, { color: t.colors.danger }]}>Delete</Text>
            </Pressable>
          </View>
        </View>
      );
    },
    [navigation, styles, t, getSessionName, formatSessionDuration, openEditModal, handleDeleteSession]
  );

  return (
    //Refactored the layout Angelo had by replacing the dashboardStyles.container structure with 
    //a custom topSection header and content layout and improved spacing/structure to try out a new style -Sarah
    <View style={styles.screen}>
      <SafeAreaView style={styles.safeTop} />

      <View style={styles.body}>
        <View style={styles.topSection}>
          <View style={styles.headerInner}>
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
                  color="#fff"
                />
              </Pressable>
            </View>

            <Text style={styles.headerSubtitle}>Track your progress and practice</Text>
          </View>

          <View style={[dashboardStyles.row, styles.statsRow]}>
            <Pressable
              onPress={() =>
                navigation.navigate("ProgressAnalytics", {
                  sessions,
                })
              }
              style={() => [
                dashboardStyles.card,
                styles.statCard,
              ]}
            >
              <Ionicons
                name="calendar-outline"
                size={18}
                color={t.colors.textMuted}
                style={styles.statIcon}
              />
              <Text style={styles.statValue}>{stats.totalSessions}</Text>
              <Text style={styles.statLabel}>Sessions</Text>
              <View style={styles.statCornerBadge}>
                <Ionicons name="open-outline" size={12} color={t.colors.primary} />
              </View>
            </Pressable>

            <View style={[dashboardStyles.card, styles.statCard]}>
              <Ionicons
                name="book-outline"
                size={18}
                color={t.colors.textMuted}
                style={styles.statIcon}
              />
              <Text style={styles.statValue}>{stats.totalPassages}</Text>
              <Text style={styles.statLabel}>Passages</Text>
            </View>

            <Pressable
              onPress={
                stats.trophyLanguages.length > 1
                  ? () =>
                      setTrophyLanguageIndex(
                        (currentIndex) => (currentIndex + 1) % stats.trophyLanguages.length
                      )
                  : undefined
              }
              style={() => [
                dashboardStyles.card,
                styles.statCard,
              ]}
            >
              <Ionicons
                name="trophy-outline"
                size={18}
                color={trophyTier?.color ?? t.colors.textMuted}
                style={styles.statIcon}
              />
              <Text style={[styles.statValue, trophyTier ? { color: trophyTier.color } : null]}>
                {trophyTier?.label ?? "--"}
              </Text>
              <Text
                style={styles.statLabel}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.8}
              >
                {stats.trophyLanguage
                  ? `${stats.trophyLanguage.language} Trophy`
                  : "Trophy"}
              </Text>
              {stats.trophyLanguages.length > 1 ? (
                <View style={styles.statCornerBadge}>
                  <Ionicons name="swap-horizontal-outline" size={12} color={t.colors.primary} />
                </View>
              ) : null}
            </Pressable>
          </View>
        </View>

        <View style={styles.content}>
          <Pressable
            style={styles.startBtn}
            onPress={() => navigation.navigate("NewSessionSetup")}
          >
            <Text style={styles.startBtnText}>+  Start New Session</Text>
          </Pressable>

          <Text style={dashboardStyles.sectionTitle}>Previous Sessions</Text>

          {isLoadingSessions ? (
            <Text style={styles.helperText}>Loading sessions...</Text>
          ) : null}

          <FlatList
            data={sessions}
            keyExtractor={(item) => String(item.id)}
            renderItem={renderSession}
            contentContainerStyle={{ paddingBottom: 24, flexGrow: sessions.length === 0 ? 1 : 0 }}
            ItemSeparatorComponent={() => <View style={{ height: 12 }} />}
            showsVerticalScrollIndicator={false}
            ListEmptyComponent={
              !isLoadingSessions ? (
                <View style={styles.emptyWrap}>
                  <Ionicons name="document-text-outline" size={34} color={t.colors.textMuted} />
                  <Text style={styles.emptyTitle}>No sessions yet</Text>
                  <Text style={styles.emptyText}>
                    Start a new session and your practice history will show up here.
                  </Text>
                </View>
              ) : null
            }
          />
        </View>

        <Modal
          visible={editModalVisible}
          transparent
          animationType="fade"
          onRequestClose={closeEditModal}
        >
          <View style={styles.modalOverlay}>
            <View style={styles.modalCard}>
              <Text style={styles.modalTitle}>Edit Session Name</Text>
              <Text style={styles.modalText}>Give this session a custom name.</Text>

              <TextInput
                value={editingSessionName}
                onChangeText={setEditingSessionName}
                placeholder="Enter session name"
                placeholderTextColor={t.colors.textMuted}
                style={styles.modalInput}
                autoFocus
              />

              <View style={styles.modalActionsRow}>
                <Pressable
                  onPress={closeEditModal}
                  style={({ pressed }) => [
                    styles.modalButton,
                    styles.modalButtonSecondary,
                    pressed && { opacity: 0.8 },
                  ]}
                >
                  <Text style={styles.modalButtonSecondaryText}>Cancel</Text>
                </Pressable>

                <Pressable
                  onPress={handleRenameSession}
                  disabled={isSavingEdit}
                  style={({ pressed }) => [
                    styles.modalButton,
                    styles.modalButtonPrimary,
                    (pressed || isSavingEdit) && { opacity: 0.85 },
                  ]}
                >
                  <Text style={styles.modalButtonPrimaryText}>
                    {isSavingEdit ? "Saving..." : "Save"}
                  </Text>
                </Pressable>
              </View>
            </View>
          </View>
        </Modal>
      </View>
    </View>
  );
}

function scoreColor(score: number, t: any) {
  if (score >= 80) return { color: t.colors.success };
  if (score >= 70) return { color: t.colors.warning };
  return { color: t.colors.danger };
}

function getLanguageName(code: string) {
  switch ((code || "").toUpperCase()) {
    case "EN":
      return "English";
    case "ES":
      return "Spanish";
    default:
      return code || "Unknown";
  }
}

type TrophyTier = {
  tier: "gold" | "silver" | "bronze";
  label: string;
  color: string;
};

type LanguageStats = {
  language: string;
  totalPassages: number;
  totalScore: number;
};

function getTotalPassages(sessions: PracticeSession[]) {
  const allPassages = sessions.flatMap((session) => session.passages ?? []);
  if (allPassages.length > 0) {
    return allPassages.length;
  }

  return sessions.reduce((sum, session) => sum + (session.passagesCount ?? 0), 0);
}

function getTrophyLanguages(sessions: PracticeSession[]) {
  const languageStats = buildLanguageStats(sessions);
  return [...languageStats].sort((a, b) =>
    a.language.localeCompare(b.language)
  );
}

function getTrophyTier(score: number): TrophyTier {
  if (score >= 90) {
    return {
      tier: "gold",
      label: "Gold",
      color: "#B7791F",
    };
  }

  if (score >= 75) {
    return {
      tier: "silver",
      label: "Silver",
      color: "#64748B",
    };
  }

  return {
    tier: "bronze",
    label: "Bronze",
    color: "#9A5B2E",
  };
}

function buildLanguageStats(sessions: PracticeSession[]) {
  const languageMap = new Map<string, LanguageStats>();

  sessions.forEach((session) => {
    const fallbackLanguage =
      session.languageTags?.[0] ?? session.passages?.[0]?.languageTag ?? "Unknown";
    const passages = Array.isArray(session.passages) ? session.passages : [];

    if (passages.length > 0) {
      passages.forEach((passage) => {
        const language = passage.languageTag || fallbackLanguage;
        if (language === "__ARCHIVED__") return;

        // Count passage-level scores when we have them so mixed-language
        // sessions still contribute to the correct trophy 
        const entry = languageMap.get(language) ?? {
          language,
          totalPassages: 0,
          totalScore: 0,
        };

        entry.totalPassages += 1;
        entry.totalScore += passage.scorePercent ?? 0;
        languageMap.set(language, entry);
      });

      return;
    }

    if (fallbackLanguage === "__ARCHIVED__") return;

    const fallbackPassageCount = session.passagesCount || 1;
    const entry = languageMap.get(fallbackLanguage) ?? {
      language: fallbackLanguage,
      totalPassages: 0,
      totalScore: 0,
    };

    entry.totalPassages += fallbackPassageCount;
    // Older session payloads can only expose a session average, so use the same 
    // logic average across the passage count to keep trophy math comparable
    entry.totalScore += (session.avgScorePercent ?? 0) * fallbackPassageCount;
    languageMap.set(fallbackLanguage, entry);
  });

  return Array.from(languageMap.values()).map((entry) => ({
    language: getLanguageName(entry.language),
    totalPassages: entry.totalPassages,
    avgScore:
      entry.totalPassages > 0
        ? Math.round(entry.totalScore / entry.totalPassages)
        : 0,
  }));
}

function makeStyles(t: any) {
  return StyleSheet.create({
    screen: {
      flex: 1,
      backgroundColor: t.colors.background,
    },

    safeTop: {
      backgroundColor: t.colors.primary,
    },

    body: {
      flex: 1,
      backgroundColor: t.colors.background,
    },

    headerInner: {
      paddingHorizontal: 16,
    },

    content: {
      flex: 1,
      paddingHorizontal: 16,
      paddingTop: 20,
      backgroundColor: t.colors.background,
    },

    statsRow: {
      marginTop: 18,
      marginBottom: -92,
      paddingHorizontal: 16,
    },

    topSection: {
      backgroundColor: t.colors.primary,
      paddingTop: 0,
      paddingBottom: 44,
    }, 

    headerSubtitle: {
      marginTop: 2,
      fontSize: 14,
      fontWeight: "500",
      color: "rgba(255,255,255,0.85)",
    },

    headerTitle: { fontSize: 28, fontWeight: "800", color: "#fff"},

    headerRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
    },

    profileIcon: { padding: 2 },

    statCard: {
      flex: 1,
      minHeight: 108,
      alignItems: "center",
      justifyContent: "center",
      paddingVertical: 16,
      paddingHorizontal: 10,
    },
    statIcon: { marginBottom: 8 },
    statValue: {
      fontSize: 22,
      fontWeight: "800",
      color: t.colors.text,
      textAlign: "center",
    },
    statLabel: {
      marginTop: 4,
      fontSize: 12,
      fontWeight: "700",
      color: t.colors.textMuted,
      textAlign: "center",
    },
    statCornerBadge: {
      position: "absolute",
      top: 8,
      right: 8,
      minWidth: 24,
      height: 24,
      borderRadius: 12,
      backgroundColor: t.colors.primarySoft,
      alignItems: "center",
      justifyContent: "center",
    },
    startBtn: {
      marginTop: 44,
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
    sessionTitle: { fontSize: 16, fontWeight: "800", color: t.colors.text, flex: 1, marginRight: 8 },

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

    sessionActionsRow: {
      marginTop: 12,
      paddingTop: 10,
      borderTopWidth: 1,
      borderTopColor: t.colors.border,
      flexDirection: "row",
      justifyContent: "flex-end",
      gap: 14,
    },
    actionButton: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      paddingVertical: 4,
    },
    actionText: {
      fontSize: 13,
      fontWeight: "700",
    },

    helperText: {
      marginTop: 6,
      marginBottom: 10,
      color: t.colors.textMuted,
      fontSize: 13,
      fontWeight: "600",
    },

    emptyWrap: {
      flex: 1,
      minHeight: 220,
      alignItems: "center",
      justifyContent: "center",
      paddingHorizontal: 24,
    },
    emptyTitle: {
      marginTop: 10,
      fontSize: 18,
      fontWeight: "800",
      color: t.colors.text,
    },
    emptyText: {
      marginTop: 6,
      fontSize: 13,
      fontWeight: "600",
      color: t.colors.textMuted,
      textAlign: "center",
      lineHeight: 20,
    },

    // Added by Angelo: rename modal styling
    modalOverlay: {
      flex: 1,
      backgroundColor: "rgba(0,0,0,0.35)",
      justifyContent: "center",
      paddingHorizontal: 20,
    },
    modalCard: {
      backgroundColor: t.colors.surface,
      borderRadius: 18,
      padding: 18,
      borderWidth: 1,
      borderColor: t.colors.border,
    },
    modalTitle: {
      fontSize: 18,
      fontWeight: "800",
      color: t.colors.text,
    },
    modalText: {
      marginTop: 6,
      fontSize: 13,
      fontWeight: "600",
      color: t.colors.textMuted,
    },
    modalInput: {
      marginTop: 14,
      borderWidth: 1,
      borderColor: t.colors.border,
      backgroundColor: t.colors.surface2,
      color: t.colors.text,
      borderRadius: 12,
      paddingHorizontal: 12,
      paddingVertical: 10,
      fontSize: 14,
      fontWeight: "600",
    },
    modalActionsRow: {
      marginTop: 16,
      flexDirection: "row",
      justifyContent: "flex-end",
      gap: 10,
    },
    modalButton: {
      minWidth: 88,
      borderRadius: 12,
      paddingVertical: 10,
      paddingHorizontal: 14,
      alignItems: "center",
      justifyContent: "center",
    },
    modalButtonSecondary: {
      backgroundColor: t.colors.surface2,
      borderWidth: 1,
      borderColor: t.colors.border,
    },
    modalButtonPrimary: {
      backgroundColor: t.colors.primary,
    },
    modalButtonSecondaryText: {
      color: t.colors.text,
      fontSize: 13,
      fontWeight: "800",
    },
    modalButtonPrimaryText: {
      color: "#fff",
      fontSize: 13,
      fontWeight: "800",
    },
  });
}
