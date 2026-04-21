// DashboardScreen.tsx
// Dashboard screen by Angelo
// Small parts edited by Sarah for a modified look at the top of the page

import React, { useMemo, useCallback, useEffect, useState } from "react";
import { Alert, TextInput, Modal, View, Text, Pressable, FlatList, StyleSheet } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect } from "@react-navigation/native"; // Added by Angelo: reload sessions when returning to dashboard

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
  // Added by Angelo: state for real session history from backend
  const [sessions, setSessions] = useState<PracticeSession[]>([]);
  // Added by Angelo: loading state so dashboard can show feedback while fetching sessions
  const [isLoadingSessions, setIsLoadingSessions] = useState(false);
  // Added by Angelo: rename modal state
  const [editModalVisible, setEditModalVisible] = useState(false);
  const [editingSessionId, setEditingSessionId] = useState<number | null>(null);
  const [editingSessionName, setEditingSessionName] = useState("");
  const [isSavingEdit, setIsSavingEdit] = useState(false);

  // Added by Angelo: load session history from backend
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

      // Added by Angelo: keep it safe in case backend sends something unexpected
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

  // Added by Angelo: refresh sessions each time dashboard comes back into focus
  useFocusEffect(
    React.useCallback(() => {
      loadSessions();
    }, [loadSessions])
  );

  const stats = useMemo(() => {
    if (sessions.length === 0) {
      return {
        count: 0,
        bestLanguageAvg: 0,
        bestLanguageName: "--",
      };
    }

    const count = sessions.length;
    const languageStats = new Map<string, { totalScore: number; count: number }>();

    sessions.forEach((session) => {
      const languageCode =
        session.languageTags?.[0] ?? session.passages?.[0]?.languageTag ?? "Unknown";
      const entry = languageStats.get(languageCode) ?? { totalScore: 0, count: 0 };
      entry.totalScore += session.avgScorePercent ?? 0;
      entry.count += 1;
      languageStats.set(languageCode, entry);
    });

    const averages = Array.from(languageStats.entries()).map(([languageCode, entry]) => ({
      languageName: getLanguageName(languageCode),
      avgScore: entry.count > 0 ? Math.round(entry.totalScore / entry.count) : 0,
    }));

    const bestLanguage =
      [...averages].sort((a, b) => b.avgScore - a.avgScore)[0] ?? null;

    return {
      count,
      bestLanguageAvg: bestLanguage?.avgScore ?? 0,
      bestLanguageName: bestLanguage?.languageName ?? "--",
    };
  }, [sessions]);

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

  // Added by Angelo: open edit modal with current session name
  const openEditModal = useCallback((session: PracticeSession) => {
    setEditingSessionId(session.id);
    setEditingSessionName(getSessionName(session));
    setEditModalVisible(true);
  }, [getSessionName]);

  // Added by Angelo: close edit modal + reset state
  const closeEditModal = useCallback(() => {
    setEditModalVisible(false);
    setEditingSessionId(null);
    setEditingSessionName("");
  }, []);

  // Added by Angelo: rename session from dashboard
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

      // Added by Angelo: update local session list so the UI changes right away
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

      // Added by Angelo: remove deleted session from local state immediately
      setSessions((prev) => prev.filter((s) => s.id !== sessionId));
    } catch (err) {
      console.log("Failed to delete session:", err);
      Alert.alert("Error", "Could not delete session.");
    }
  }, []);

  /**
   * Renders one session "card" in the FlatList.
   * Pressing a card navigates to the SessionDetails screen and sends the session data.
   */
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

              {/* Right side: score */}
              <View style={styles.scoreWrap}>
                <Text style={[styles.score, scoreColor(item.avgScorePercent, t)]}>
                  {item.avgScorePercent}%
                </Text>
                <Text style={styles.scoreLabel}>Avg Score</Text>
              </View>
            </View>
          </Pressable>

          {/* Added by Angelo: edit/delete actions for real session history */}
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

          {/* Top stat cards row and pressable for the progress analytics */}
          <View style={[dashboardStyles.row, styles.statsRow]}>
            <Pressable
              onPress={() =>
                navigation.navigate("ProgressAnalytics", {
                  sessions,
                })
              }
              style={({ pressed }) => [
                dashboardStyles.card,
                styles.statCard,
                pressed && { opacity: 0.92 },
              ]}
            >
              <Ionicons
                name="podium-outline"
                size={18}
                color={t.colors.textMuted}
                style={styles.statIcon}
              />
              <Text style={styles.statValue}>Stats</Text>
              <Text style={styles.statLabel}>Click to View</Text>
            </Pressable>

            <View style={[dashboardStyles.card, styles.statCard]}>
              <Ionicons
                name="calendar-outline"
                size={18}
                color={t.colors.textMuted}
                style={styles.statIcon}
              />
              <Text style={styles.statValue}>{stats.count}</Text>
              <Text style={styles.statLabel}>Sessions</Text>
            </View>

            <View style={[dashboardStyles.card, styles.statCard]}>
              <Ionicons
                name="medal-outline"
                size={18}
                color={t.colors.textMuted}
                style={styles.statIcon}
              />
              <Text style={styles.statValue}>{stats.bestLanguageAvg}%</Text>
              <Text
                style={styles.statLabel}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.8}
              >
                {`${stats.bestLanguageName}`}
              </Text>
            </View>
          </View>
        </View>

        <View style={styles.content}>
          {/* Start new session button */}
          <Pressable
            style={styles.startBtn}
            onPress={() => navigation.navigate("NewSessionSetup")}
          >
            <Text style={styles.startBtnText}>+  Start New Session</Text>
          </Pressable>

          {/* Session history list */}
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

        {/* Added by Angelo: modal for renaming session */}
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
/**
 * Returns a color style depending on how good the score is.
 * This helps the user quickly recognize strong vs weaker sessions.
 */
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

    // Added by Angelo: actions row for edit/delete on each real session card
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

    // Added by Angelo: helper text for loading state
    helperText: {
      marginTop: 6,
      marginBottom: 10,
      color: t.colors.textMuted,
      fontSize: 13,
      fontWeight: "600",
    },

    // Added by Angelo: empty state for when user has no saved sessions yet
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
