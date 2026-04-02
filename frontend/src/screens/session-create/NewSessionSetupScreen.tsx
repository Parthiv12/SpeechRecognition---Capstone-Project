// NewSessionSetupScreen.tsx
//New Session Setup Screen by Sarah
//After creating the create new session button from the dashboard, it navigates to this screen.
//The user will name their passage and select the language from a modal.
//The selected language will filter available passages in the library. 
import React, { useMemo, useState } from "react";
import { View, Text, Pressable, TextInput, StyleSheet, Platform, Alert } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { MaterialIcons } from "@expo/vector-icons";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { AuthStackParams } from "../../navigation/types";

import * as SecureStore from "expo-secure-store";
import { ACCESS_TOKEN } from "../../constants";
import { api } from "../../api";
import { useTheme } from "../../theme/useTheme";

type Props = NativeStackScreenProps<AuthStackParams, "NewSessionSetup">;

//For the session date
function formatDateLabel(d: Date) {
  return d.toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}

//Language options- TODO: Implement for passage filtering later in library
//Also, note to add a scroll if the list of languages grow
const LANG_OPTIONS = [
  { label: "English", code: "EN" },
  { label: "Spanish", code: "ES" },
];

export default function NewSessionSetupScreen({ navigation }: Props) {
  const t = useTheme();
  const styles = useMemo(() => makeStyles(t), [t]);

  const insets = useSafeAreaInsets();
  const dateLabel = useMemo(() => formatDateLabel(new Date()), []);

  const [sessionName, setSessionName] = useState("");
  const [languageCode, setLanguageCode] = useState<string>("EN");
  const [langOpen, setLangOpen] = useState(false);
  const [saving, setSaving] = useState(false); //prevent double submit of new session
  const [showLangInfo, setShowLangInfo] = useState(false); //for i icon

  const selectedLangLabel =
    LANG_OPTIONS.find((l) => l.code === languageCode)?.label ?? languageCode;

  //Don't let the user continue if they never picked a name or language
  const canContinue = sessionName.trim().length > 0 && !!languageCode;

  //no longer immediately navigating to the library, reads access token and posts info to sessions table,
  //then navigates with returned session Id -sarah
  const onStart = async () => {
  if (!canContinue || saving) return;

  const trimmedName = sessionName.trim();
  if (!trimmedName) return;

  setSaving(true);
  try {
    const token = await SecureStore.getItemAsync(ACCESS_TOKEN);
    if (!token) {
      Alert.alert("Not logged in", "Please log in again.");
      return;
    }

    // Check existing sessions using the history endpoint
    const existingRes = await api.get("/sessions/history", {
      headers: { Authorization: `Bearer ${token}` },
    });

    const existingSessions = existingRes.data?.sessions ?? existingRes.data ?? [];
    const duplicateExists = existingSessions.some(
      (s: any) =>
        (s.name ?? "").trim().toLowerCase() === trimmedName.toLowerCase()
    );

    if (duplicateExists) {
      Alert.alert(
        "Session name already exists",
        "Please choose a different session name."
      );
      return;
    }

    const res = await api.post(
      "/sessions",
      {
        name: trimmedName,
        language_code: languageCode,
      },
      {
        headers: { Authorization: `Bearer ${token}` },
      }
    );

    const sessionId = res.data?.id;
    if (!sessionId) {
      Alert.alert("Error", "Session was created but no id was returned.");
      return;
    }

    navigation.navigate("Library", {
      sessionId,
      sessionDateLabel: dateLabel,
      sessionName: trimmedName,
      languageCode,
      durationMs: 0,
      passageCount: 0,
      avgScorePercent: 0,
      score: [],
      passages: [],
    });
  } catch (err: any) {
    const status = err?.response?.status;
    const detail = err?.response?.data?.detail;

    if (
      status === 409 ||
      status === 400 ||
      String(detail).toLowerCase().includes("already exists") ||
      String(detail).toLowerCase().includes("duplicate") ||
      String(detail).toLowerCase().includes("unique")
    ) {
      Alert.alert(
        "Session name already exists",
        "Please choose a different session name."
      );
      return;
    }

    console.log("Create session failed:", err?.response?.data ?? err);
    Alert.alert("Could not start session", "Please try again.");
  } finally {
    setSaving(false);
  }
};

  return (
    <View style={styles.screen}>
      <View style={styles.content}>
        <View style={styles.card}>
          <Text style={styles.label}>Session date</Text>
          <Text style={styles.value}>{dateLabel}</Text>

          <Text style={[styles.label, { marginTop: 16 }]}>Session name</Text>
          <TextInput
            value={sessionName}
            onChangeText={setSessionName}
            placeholder="e.g. First Weekly Practice (English)"
            placeholderTextColor={t.colors.textMuted}
            style={styles.input}
            returnKeyType="done"
            maxLength={40}
          />

          <View style={{ flexDirection: "row", alignItems: "center", marginTop: 16 }}>
            <Text style={styles.label}>Language</Text>

            <Pressable onPress={() => setShowLangInfo((v) => !v)} hitSlop={10}>
              <MaterialIcons
                name="info-outline"
                size={16}
                color={t.colors.textMuted}
                style={{ marginLeft: 6, marginTop: -5 }}
              />
            </Pressable>
          </View>

          <Pressable
            style={({ pressed }) => [styles.selectRow, pressed && { opacity: 0.85 }]}
            onPress={() => setLangOpen(true)}
          >
            <Text style={styles.selectText}>{selectedLangLabel}</Text>
            <View style={styles.selectRight}>
              <Text style={styles.langPill}>{languageCode}</Text>
              <MaterialIcons name="keyboard-arrow-down" size={22} color={t.colors.textMuted} />
            </View>
          </Pressable>
          {showLangInfo && (
            <Pressable
              onPress={() => setShowLangInfo(false)}
              style={{
                backgroundColor: t.colors.surface2,
                borderWidth: 1,
                borderColor: t.colors.border,
                borderRadius: 10,
                padding: 10,
                marginTop: 8,
                borderLeftWidth: 3,
                borderLeftColor: t.colors.textMuted,
              }}
            >
              <Text style={{ fontSize: 12, color: t.colors.text, lineHeight: 18 }}>
                Available passages in the library will match the language of your new session.
              </Text>
            </Pressable>
          )}
        </View>
      </View>

      {/* Footer action bar to match app layout */}
      <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
        <Pressable
          onPress={onStart}
          disabled={!canContinue || saving}
          style={({ pressed }) => [
            styles.primaryBtn,
            pressed && canContinue && !saving && { opacity: 0.9 },
            !canContinue && { opacity: 0.45 },
          ]}
        >
          <Text style={styles.primaryBtnText}>{saving ? "Starting..." : "Start Session"}</Text>
        </Pressable>
      </View>

      {/* Modal language picker */}
      {langOpen && (
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalSheet, { paddingBottom: insets.bottom + 18 }]}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Select language</Text>
              <Pressable onPress={() => setLangOpen(false)} hitSlop={10}>
                <MaterialIcons name="close" size={22} color={t.colors.text} />
              </Pressable>
            </View>

            {LANG_OPTIONS.map((l) => {
              const active = l.code === languageCode;
              return (
                <Pressable
                  key={l.code}
                  style={({ pressed }) => [styles.modalRow, pressed && { opacity: 0.85 }]}
                  onPress={() => {
                    setLanguageCode(l.code);
                    setLangOpen(false);
                  }}
                >
                  <Text style={[styles.modalRowText, active && styles.modalActive]}>
                    {l.label}
                  </Text>
                  <Text style={[styles.modalCode, active && styles.modalActive]}>
                    {l.code}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      )}
    </View>
  );
}

function makeStyles(t: any) {
  return StyleSheet.create({
    screen: { flex: 1, backgroundColor: t.colors.surface2 },

    content: { flex: 1, paddingHorizontal: 18, paddingTop: 18 },

    card: {
      backgroundColor: t.colors.surface,
      borderRadius: 18,
      padding: 16,
      borderWidth: 1,
      borderColor: t.colors.border,
    },

    label: { fontSize: 13, color: t.colors.textMuted, marginBottom: 6, fontWeight: "600" },
    value: { fontSize: 16, fontWeight: "700", color: t.colors.text },

    input: {
      backgroundColor: t.colors.surface,
      borderWidth: 1,
      borderColor: t.colors.border,
      borderRadius: 12,
      paddingHorizontal: 12,
      paddingVertical: Platform.OS === "ios" ? 12 : 10,
      fontSize: 16,
      color: t.colors.text,
    },

    selectRow: {
      borderWidth: 1,
      borderColor: t.colors.border,
      borderRadius: 12,
      paddingHorizontal: 12,
      paddingVertical: 14,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      backgroundColor: t.colors.surface,
    },
    selectText: { fontSize: 16, fontWeight: "700", color: t.colors.text },
    selectRight: { flexDirection: "row", alignItems: "center", gap: 10 },

    langPill: {
      fontSize: 13,
      fontWeight: "800",
      color: t.colors.textMuted,
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 10,
      backgroundColor: t.colors.primarySoft,
    },

    helperText: { marginTop: 10, fontSize: 12, color: t.colors.textMuted },

    footer: {
      backgroundColor: t.colors.surface,
      borderTopWidth: 1,
      borderTopColor: t.colors.border,
      paddingHorizontal: 18,
      paddingTop: 12,
    },
    primaryBtn: {
      height: 54,
      borderRadius: 14,
      backgroundColor: t.colors.primary,
      alignItems: "center",
      justifyContent: "center",
    },
    primaryBtnText: { color: "#fff", fontWeight: "800", fontSize: 16 },

    modalBackdrop: {
      position: "absolute",
      left: 0,
      right: 0,
      top: 0,
      bottom: 0,
      backgroundColor: "rgba(0,0,0,0.35)",
      justifyContent: "flex-end",
    },
    modalSheet: {
      backgroundColor: t.colors.surface,
      paddingHorizontal: 16,
      paddingTop: 12,
      borderTopLeftRadius: 18,
      borderTopRightRadius: 18,
      borderWidth: 1,
      borderColor: t.colors.border,
    },
    modalHeader: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      marginBottom: 10,
    },
    modalTitle: { fontSize: 16, fontWeight: "800", color: t.colors.text },

    modalRow: {
      paddingVertical: 14,
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      borderTopWidth: 1,
      borderTopColor: t.colors.border,
    },
    modalRowText: { fontSize: 16, fontWeight: "600", color: t.colors.text },
    modalCode: { fontSize: 13, fontWeight: "800", color: t.colors.textMuted },
    modalActive: { color: t.colors.primary },
  });
}