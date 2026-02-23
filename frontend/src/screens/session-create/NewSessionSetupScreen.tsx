//New Session Setup Screen by Sarah
//After creating the create new session button from the dashboard, it navigates to this screen.
//The user will name their passage and select the language from a modal.
//The selected language will filter available passages in the library. 
import React, { useMemo, useState } from "react";
import { View, Text, Pressable, TextInput, StyleSheet, Platform, } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { MaterialIcons } from "@expo/vector-icons";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { AuthStackParams } from "../../navigation/types";

import * as SecureStore from "expo-secure-store";  
import { ACCESS_TOKEN } from "../../constants";
import { api } from "../../api";
import { Alert } from "react-native";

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
  { label: "Arabic", code: "AR" },
  { label: "Chinese", code: "ZH" },
  { label: "French", code: "FR" },
  { label: "German", code: "DE" },
  { label: "Japanese", code: "JA" },
];

export default function NewSessionSetupScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();

  const dateLabel = useMemo(() => formatDateLabel(new Date()), []);

  const [sessionName, setSessionName] = useState("");

  const [languageCode, setLanguageCode] = useState<string>("EN");
  const [langOpen, setLangOpen] = useState(false);

  const [saving, setSaving] = useState(false); //prevent double submit of new session

  const selectedLangLabel =
    LANG_OPTIONS.find((l) => l.code === languageCode)?.label ?? languageCode;

  //Don't let the user continue if they never picked a name or language
  const canContinue = sessionName.trim().length > 0 && !!languageCode;

//  const onStart = () => {
//    navigation.navigate("Library", {
//      sessionDateLabel: dateLabel,
//      sessionName: sessionName.trim(),
//      languageCode,
//    });
//  };

//no longer immediately navigating to the library, reads access token and posts info to sessions table,
//then navigates with returned session Id -sarah
    const onStart = async () => {
      if (!canContinue || saving) return;

      setSaving(true);
      try {
        const token = await SecureStore.getItemAsync(ACCESS_TOKEN);
        if (!token) {
          Alert.alert("Not logged in", "Please log in again.");
          return;
        }

        const res = await api.post(
          "/sessions",
          {
            name: sessionName.trim(),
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
      sessionName: sessionName.trim(),
      languageCode,
    });
   } catch (err: any) {
      console.log("Create session failed:", err?.response?.data ?? err);
      Alert.alert("Could not start session", "Please try again.");
      } finally {
        setSaving(false);
       }
    };
         
  return (
    <View style={styles.screen}>
      <View style={[styles.header, { paddingTop: insets.top }]}>
        <Pressable
          style={styles.backButton}
          onPress={() => navigation.goBack()}
          hitSlop={10}
        >
          <Text style={styles.backButtonText}>←</Text>
        </Pressable>
        <Text style={styles.headerTitle}>New Session</Text> 
        <View style={styles.rightSpacer} />
      </View>

      <View style={styles.content}>
        <View style={styles.card}>
          <Text style={styles.label}>Session date</Text>
          <Text style={styles.value}>{dateLabel}</Text>

          <Text style={[styles.label, { marginTop: 16 }]}>Session name</Text>
          <TextInput
            value={sessionName}
            onChangeText={setSessionName}
            placeholder="e.g. First Weekly Practice (English)"
            placeholderTextColor="#999"
            style={styles.input}
            returnKeyType="done"
            maxLength={40}
          />

          <Text style={[styles.label, { marginTop: 16 }]}>Language</Text>

          <Pressable
            style={({ pressed }) => [styles.selectRow, pressed && { opacity: 0.85 }]}
            onPress={() => setLangOpen(true)}
          >
            <Text style={styles.selectText}>{selectedLangLabel}</Text>
            <View style={styles.selectRight}>
              <Text style={styles.langPill}>{languageCode}</Text>
              <MaterialIcons name="keyboard-arrow-down" size={22} color="#666" />
            </View>
          </Pressable>

          <Text style={styles.helperText}>
            Available passages in the library will match the language of your new session.
          </Text>
        </View>
      </View>

      {/* Footer action bar to match app layout */}
      <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
        <Pressable
          onPress={onStart}
          //disabled={!canContinue}
          disabled={!canContinue || saving}
          style={({ pressed }) => [
            styles.primaryBtn,
            pressed && canContinue && !saving && { opacity: 0.9 },
            !canContinue && { opacity: 0.45 },
          ]}
        >
          <Text style={styles.primaryBtnText}>
            {saving ? "Starting..." : "Start Session"}
            </Text>
        </Pressable>
      </View>

      {/* Modal language picker */}
      {langOpen && (
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalSheet, { paddingBottom: insets.bottom + 18 }]}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Select language</Text>
              <Pressable onPress={() => setLangOpen(false)} hitSlop={10}>
                <MaterialIcons name="close" size={22} color="#111" />
              </Pressable>
            </View>

            {LANG_OPTIONS.map((l) => {
              const active = l.code === languageCode;
              return (
                <Pressable
                  key={l.code}
                  style={({ pressed }) => [
                    styles.modalRow,
                    pressed && { opacity: 0.85 },
                  ]}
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

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: "#F6F8FF",
  },

  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: "#fff",
    borderBottomWidth: 1,
    borderBottomColor: "#eee",
  },
  headerTitle: {
    flex: 1,
    textAlign: "center",
    fontSize: 16,
    fontWeight: "600",
    paddingHorizontal: 18,
    color: "#111",
  },
  backButton: {
    paddingVertical: 8,
  },
  backButtonText: {
    fontSize: 16,
    color: "#585858",
    fontWeight: "600",
  },
  rightSpacer: {
    width: 24,
  },

  content: {
    flex: 1,
    paddingHorizontal: 18,
    paddingTop: 18,
  },
  card: {
    backgroundColor: "#fff",
    borderRadius: 18,
    padding: 16,
  },
  label: {
    fontSize: 13,
    color: "#666",
    marginBottom: 6,
    fontWeight: "600",
  },
  value: {
    fontSize: 16,
    fontWeight: "700",
    color: "#111",
  },
  input: {
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: "#E6E6E6",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: Platform.OS === "ios" ? 12 : 10,
    fontSize: 16,
    color: "#111",
  },

  selectRow: {
    borderWidth: 1,
    borderColor: "#E6E6E6",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  selectText: {
    fontSize: 16,
    fontWeight: "700",
    color: "#111",
  },
  selectRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  langPill: {
    fontSize: 13,
    fontWeight: "800",
    color: "#666",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: "#F2F4FF",
  },
  helperText: {
    marginTop: 10,
    fontSize: 12,
    color: "#777",
  },
  
  //footer
  footer: {
    backgroundColor: "#fff",
    borderTopWidth: 1,
    borderTopColor: "#eee",
    paddingHorizontal: 18,
    paddingTop: 12,
  },
  primaryBtn: {
    height: 54,
    borderRadius: 14,
    backgroundColor: "#2F6DF6",
    alignItems: "center",
    justifyContent: "center",
  },
  primaryBtnText: {
    color: "#fff",
    fontWeight: "800",
    fontSize: 16,
  },

  //modal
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
    backgroundColor: "#fff",
    paddingHorizontal: 16,
    paddingTop: 12,
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 10,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: "#111",
  },
  modalRow: {
    paddingVertical: 14,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    borderTopWidth: 1,
    borderTopColor: "#eee",
  },
  modalRowText: {
    fontSize: 16,
    fontWeight: "600",
    color: "#111",
  },
  modalCode: {
    fontSize: 13,
    fontWeight: "800",
    color: "#666",
  },
  modalActive: {
    color: "#2F6DF6",
  },
});