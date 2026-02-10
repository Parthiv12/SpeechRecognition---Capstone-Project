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

type UploadCustomScreenProps = NativeStackScreenProps<
  AuthStackParams,
  "UploadCustom"
>;

export default function UploadCustomScreen({
  navigation,
}: UploadCustomScreenProps) {
  const [passageTitle, setPassageTitle] = useState("");
  const [passageText, setPassageText] = useState("");
  const [audioFile, setAudioFile] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const handleAudioUpload = () => {
    // TODO: Implement file picker for audio
    Alert.alert("Audio Upload", "File picker will be implemented");
  };

  const handleStartSession = async () => {
    // Validate inputs
    if (!passageTitle.trim()) {
      Alert.alert("Error", "Please enter a passage title");
      return;
    }

    if (!passageText.trim()) {
      Alert.alert("Error", "Please enter the passage text");
      return;
    }

    setIsLoading(true);

    try {
      // TODO: Send custom passage to backend
      // For now, just show success message
      Alert.alert("Success", "Custom passage uploaded! Starting practice...");

      // TODO: Navigate to practice screen with the custom passage
      // navigation.navigate("Practice", { passageId: customPassageId });
    } catch (error) {
      Alert.alert("Error", "Failed to upload passage");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <View style={styles.container}>
      {/* Header with back button and title */}
      <View style={styles.header}>
        <Pressable
          style={styles.backButton}
          onPress={() => navigation.goBack()}
        >
          <Text style={styles.backButtonText}>← Select Passage</Text>
        </Pressable>
      </View>

      {/* Tab buttons */}
      <View style={styles.buttonRow}>
        <Pressable
          style={styles.topButton}
          onPress={() => navigation.goBack()}
        >
          <Text style={styles.topButtonText}>📚 Library</Text>
        </Pressable>
        <Pressable style={[styles.topButton, styles.activeButton]}>
          <Text
            style={[styles.topButtonText, styles.activeButtonText]}
          >
            ⬆ Upload Custom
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
            placeholderTextColor="#ccc"
            value={passageTitle}
            onChangeText={setPassageTitle}
          />
        </View>

        {/* Passage Text */}
        <View style={styles.formGroup}>
          <Text style={styles.label}>Passage Text</Text>
          <TextInput
            style={[styles.input, styles.textarea]}
            placeholder="Enter or paste the passage text here..."
            placeholderTextColor="#ccc"
            value={passageText}
            onChangeText={setPassageText}
            multiline
            textAlignVertical="top"
          />
        </View>

        {/* Reference Audio */}
        <View style={styles.formGroup}>
          <Text style={styles.label}>Reference Audio (Optional)</Text>
          <Pressable
            style={styles.uploadArea}
            onPress={handleAudioUpload}
          >
            <View style={styles.uploadContent}>
              <Text style={styles.uploadIcon}>⬆</Text>
              <Text style={styles.uploadText}>Click to upload or drag and drop</Text>
              <Text style={styles.uploadSubtext}>MP3, WAV (max 10MB)</Text>
            </View>
          </Pressable>
          {audioFile && (
            <Text style={styles.fileName}>📁 {audioFile}</Text>
          )}
        </View>

        {/* Start Session Button */}
        <Pressable
          style={[styles.startBtn, isLoading && styles.startBtnDisabled]}
          onPress={handleStartSession}
          disabled={isLoading}
        >
          <Text style={styles.startBtnText}>
            {isLoading ? "Processing..." : "Start Session"}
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
    paddingVertical: 8,
  },
  backButtonText: {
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
    color: "#666",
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
    backgroundColor: "#007AFF",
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
