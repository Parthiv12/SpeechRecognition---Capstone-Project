import React, { useState } from "react";
import {
  View,
  Text,
  Pressable,
  TextInput,
  StyleSheet,
  ScrollView,
  Alert,
} from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { AuthStackParams } from "../../navigation/types";

//imports added by sarah
import * as DocumentPicker from "expo-document-picker"; 
import * as SecureStore from "expo-secure-store";
import { ACCESS_TOKEN } from "../../constants";
import { api } from "../../api";

type UploadCustomScreenProps = NativeStackScreenProps<
  AuthStackParams,
  "UploadCustom"
>;
//type added by sarah
type PickedAudio = {
  uri: string;
  name: string;
  type: string;
};

export default function UploadCustomScreen({
  navigation,
  route,
}: UploadCustomScreenProps) {
  const [passageTitle, setPassageTitle] = useState("");
  const [passageText, setPassageText] = useState("");
  //const [audioFile, setAudioFile] = useState<string | null>(null);
  const [audioFile, setAudioFile] = useState<PickedAudio | null>(null); //sarah- made audio file into object
  const [isLoading, setIsLoading] = useState(false);

  const PASSG_MAX_CHARS = 500;
  const TITLE_MAX_CHARS = 40;

  const sessionId = route.params?.sessionId; //sarah

  const isAllowedAudioName = (filename: string) => {
    const lower = filename.toLowerCase();
    return (
      lower.endsWith(".mp3") ||
      lower.endsWith(".wav") ||
      lower.endsWith(".m4a") ||
      lower.endsWith(".aac")
    );
  };

  const handleAudioUpload = async () => {
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: ["audio/*"],
        copyToCacheDirectory: true,
        multiple: false,
      });

      if (res.canceled) return;

      const file = res.assets[0];
      const name = file.name || "audio";

      if (!isAllowedAudioName(name)) {
        Alert.alert("Wrong file type", "Please upload WAV, MP3, M4A, or AAC.");
        return;
      }

      setAudioFile({
        uri: file.uri,
        name,
        type: file.mimeType || "audio/mpeg",
      });
    } catch (e) {
      Alert.alert("Error", "Could not pick an audio file.");
    }
  };

  const handleStartPractice = async () => {
    if (!sessionId) {
      console.error("UploadCustomScreen mounted without sessionId. Check nav flow.");
      return;
    }

    if (!passageTitle.trim()) {
      Alert.alert("Error", "Please enter a passage title");
      return;
    }

    if (passageTitle.trim().length > TITLE_MAX_CHARS) { //added by sarah
      Alert.alert("Title too long", "Title must be 40 characters or less.");
      return;
    }

    if (!passageText.trim()) {
      Alert.alert("Error", "Please enter the passage text");
      return;
    }

    if (passageText.length > PASSG_MAX_CHARS) { 
      Alert.alert("Text too long", "Passage text must be 500 characters or less.");
      return;
    }

    if (!audioFile) {
      Alert.alert("Error", "Please upload a reference audio file.");
      return;
    }

    setIsLoading(true);

    try {
      const token = await SecureStore.getItemAsync(ACCESS_TOKEN);
      if (!token) {
        Alert.alert("Not logged in", "Please log in again.");
        return;
      }

      const form = new FormData();
      form.append("session_id", String(sessionId));
      form.append("title", passageTitle.trim());
      form.append("passage_text", passageText.trim());
      form.append("audio_file", { uri: audioFile.uri, name: audioFile.name, type: audioFile.type, } as any);

      const res = await api.post("/reference_passages/upload_custom", form, {
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "multipart/form-data",
           timeout: 120000,  //added a timeout after 2 mins, to allow the processing and mfa mechanisms time to work
        },
      });

      Alert.alert("Success", "Custom passage uploaded! Starting practice...");
      // no nav for now, add nav to recording screen and load contents dynamically later
    } catch (err: any) {
      console.log("Uploading custom passage failed:", err?.response?.data ?? err);

      const msg =
        err?.response?.data?.detail ||
        err?.response?.data?.message ||
        "Failed to upload passage";
        Alert.alert("Error", msg);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <View style={styles.container}>
      {/* Tab buttons */}
      <View style={styles.buttonRow}>
        <Pressable style={styles.topButton} onPress={() => navigation.goBack()}>
          <Text style={styles.topButtonText}>Library</Text>
        </Pressable>
        <Pressable style={[styles.topButton, styles.activeButton]}>
          <Text style={[styles.topButtonText, styles.activeButtonText]}>
            Upload Custom
          </Text>
        </Pressable>
      </View>

      {/* Form content */}
      <ScrollView style={styles.formContainer} showsVerticalScrollIndicator={false}>
        <Text style={styles.formTitle}>Upload Custom Passage</Text>

        {/* Passage Title */}
        <View style={styles.formGroup}>
          <Text style={styles.label}>Passage Title</Text>
          <TextInput
            style={styles.input}
            placeholder="Enter passage title"
            placeholderTextColor="#999"
            value={passageTitle}
            onChangeText={setPassageTitle}
            maxLength={TITLE_MAX_CHARS} 
          />
          <Text
            style={{
              alignSelf: "flex-end",
              color: passageTitle.length > TITLE_MAX_CHARS ? "red" : "#666",
              marginTop: 6,
            }}
          >
            {passageTitle.length}/{TITLE_MAX_CHARS}
          </Text>
        </View>

        {/* Passage Text */}
        <View style={styles.formGroup}>
          <Text style={styles.label}>Passage Text</Text>
          <TextInput
            style={[styles.input, styles.textarea]}
            placeholder="Enter or paste the passage text here..."
            placeholderTextColor="#999"
            value={passageText}
            onChangeText={setPassageText}
            multiline
            textAlignVertical="top"
            maxLength={PASSG_MAX_CHARS}
          />
  
        <Text
          style={{
            alignSelf: "flex-end",
            color: passageText.length > PASSG_MAX_CHARS ? "red" : "#666",
            marginTop: 6,
            }}
          >
            {passageText.length}/{PASSG_MAX_CHARS}
          </Text>
        </View>

        {/* Reference Audio */}
        <View style={styles.formGroup}>
          <Text style={styles.label}>Reference Audio</Text>
          <Pressable style={styles.uploadArea} onPress={handleAudioUpload}>
            <View style={styles.uploadContent}>
              <Text style={styles.uploadIcon}>⬆</Text>
              <Text style={styles.uploadText}>Click to upload or drag and drop</Text>
              <Text style={styles.uploadSubtext}>MP3, WAV, M4a, AAC (max 10MB)</Text>
            </View>
          </Pressable>
          {audioFile && <Text style={styles.fileName}>📁 {audioFile.name}</Text>}
        </View>

        {/* Start Practice Button */}
        <Pressable
          style={[styles.startBtn, isLoading && styles.startBtnDisabled]}
          onPress={handleStartPractice}
          disabled={isLoading}
        >
          <Text style={styles.startBtnText}>
            {isLoading ? "Processing..." : "Start Practice"}
          </Text>
        </Pressable>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#f5f5f5",
  },
  header: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: "#fff",
    borderBottomWidth: 1,
    borderBottomColor: "#eee",
  },
  backButton: {
    fontSize: 16,
    color: "#007AFF",
    fontWeight: "600",
  },
  buttonRow: {
    flexDirection: "row",
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 12,
  },
  topButton: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 8,
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: "#ddd",
    alignItems: "center",
  },
  activeButton: {
    backgroundColor: "#007AFF",
    borderColor: "#007AFF",
  },
  topButtonText: {
    fontSize: 16,
    fontWeight: "600",
    color: "#007AFF",
  },
  activeButtonText: {
    color: "#fff",
  },
  formContainer: {
    flex: 1,
    paddingHorizontal: 16,
    paddingVertical: 20,
  },
  formTitle: {
    fontSize: 20,
    fontWeight: "600",
    color: "#000",
    marginBottom: 20,
  },
  formGroup: {
    marginBottom: 20,
  },
  label: {
    fontSize: 14,
    fontWeight: "600",
    color: "#333",
    marginBottom: 8,
  },
  input: {
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: "#ddd",
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: "#000",
  },
  textarea: {
    height: 120,
    paddingTop: 10,
  },
  uploadArea: {
    backgroundColor: "#fff",
    borderWidth: 2,
    borderStyle: "dashed",
    borderColor: "#ddd",
    borderRadius: 8,
    paddingVertical: 30,
    paddingHorizontal: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  uploadContent: {
    alignItems: "center",
  },
  uploadIcon: {
    fontSize: 32,
    marginBottom: 8,
  },
  uploadText: {
    fontSize: 14,
    fontWeight: "500",
    color: "#333",
    textAlign: "center",
  },
  uploadSubtext: {
    fontSize: 12,
    color: "#999",
    marginTop: 4,
  },
  fileName: {
    fontSize: 12,
    color: "#666",
    marginTop: 8,
  },
  startBtn: {
    backgroundColor: "#7C3AED",
    borderRadius: 8,
    paddingVertical: 14,
    alignItems: "center",
    marginBottom: 30,
  },
  startBtnDisabled: {
    opacity: 0.6,
  },
  startBtnText: {
    fontSize: 16,
    fontWeight: "600",
    color: "#fff",
  },
});
