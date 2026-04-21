// UploadCustomScreen.tsx
// Allows users to create a custom practice passage by entering text,
// uploading reference audio, and optionally importing text via OCR.
// Handles validation, and integrates with backend
// upload processing using an async job system with real-time progress updates.
//
// Screen design, draft persistence, and OCR functionality, and duplicate custom passage title checking, implemented by Parthiv
// Sarah implemented reference passage uploads, backend and frontend validation, session integration,
// and audio/file handling.
// Angelo added async job processing, progress tracking, and dark mode.

import React, { useMemo, useState, useRef, useEffect } from "react";
import {
  View,
  Text,
  Pressable,
  TextInput,
  StyleSheet,
  ScrollView,
  Alert,
  Modal,
} from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { AuthStackParams } from "../../navigation/types";
import { useTheme } from "../../theme/useTheme";

import * as DocumentPicker from "expo-document-picker";
import * as ImagePicker from "expo-image-picker";
import * as ImageManipulator from "expo-image-manipulator";
import * as SecureStore from "expo-secure-store";
import { ACCESS_TOKEN } from "../../constants";
import { api } from "../../api";
import {
  clearUploadCustomDraft,
  loadUploadCustomDraft,
  saveUploadCustomDraft,
} from "../../state/uploadCustomDraftStore";

type UploadCustomScreenProps = NativeStackScreenProps<AuthStackParams, "UploadCustom">;

// Added by Sarah: structured object for storing selected reference audio metadata
type PickedAudio = {
  uri: string;
  name: string;
  type: string;
};

// Added by Parthiv: stores OCR image metadata
type PickedImage = {
  uri: string;
  name: string;
  type: string;
};

// Added by Angelo: real backend upload job status shape
type UploadJobStatus = {
  job_id: string;
  status: string;
  stage: string;
  progress_percent: number;
  message: string;
  error_message?: string | null;
  reference_passage_id?: number | null;
};

const mapSessionLanguageToOcrLang = (
  languageCode?: string
): "eng" | "spa" | "eng+spa" => {
  const code = (languageCode || "").trim().toUpperCase();

  if (code === "EN" || code === "ENG" || code === "ENGLISH") return "eng";
  if (code === "ES" || code === "SPA" || code === "SPANISH") return "spa";

  return "eng+spa";
};

export default function UploadCustomScreen({ navigation, route }: UploadCustomScreenProps) {
  const t = useTheme();
  const styles = useMemo(() => makeStyles(t), [t]);

  const [passageTitle, setPassageTitle] = useState("");
  const [passageText, setPassageText] = useState("");
  const [audioFile, setAudioFile] = useState<PickedAudio | null>(null); //sarah- made audio file into object
  const [isLoading, setIsLoading] = useState(false);
  const [isOcrLoading, setIsOcrLoading] = useState(false);
  const [lastOcrImage, setLastOcrImage] = useState<PickedImage | null>(null);
  const [hasOcrImported, setHasOcrImported] = useState(false);
  const [ocrLang] = useState<"eng" | "spa" | "eng+spa">(
    mapSessionLanguageToOcrLang(route.params?.languageCode)
  );
  const [titleDuplicateWarning, setTitleDuplicateWarning] = useState<string | null>(null);
  const [lastSavedAt, setLastSavedAt] = useState<Date | null>(null);

  // Added by Angelo: real backend job status for upload/preprocess/alignment flow
  const [jobStatus, setJobStatus] = useState<UploadJobStatus | null>(null);
  const pollIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const PASSG_MAX_CHARS = 500;
  const TITLE_MAX_CHARS = 40;

  const sessionId = route.params?.sessionId; //sarah
  const draftKey = sessionId ? String(sessionId) : "default";
  const hasHydratedDraftRef = useRef(false);

  useEffect(() => {
    const draft = loadUploadCustomDraft(draftKey);
    if (draft) {
      setPassageTitle(draft.passageTitle);
      setPassageText(draft.passageText);
      setAudioFile(draft.audioFile);
      setHasOcrImported(draft.hasOcrImported);
      setLastOcrImage(draft.lastOcrImage);
      setLastSavedAt(new Date());
    }
    hasHydratedDraftRef.current = true;
  }, [draftKey]);

  useEffect(() => {
    if (!hasHydratedDraftRef.current) return;

    saveUploadCustomDraft(draftKey, {
      passageTitle,
      passageText,
      audioFile,
      hasOcrImported,
      lastOcrImage,
    });
    setLastSavedAt(new Date());
  }, [draftKey, passageTitle, passageText, audioFile, hasOcrImported, lastOcrImage]);

  // Added by Angelo: stop polling if screen unmounts - line 129-198
  useEffect(() => {
    return () => {
      if (pollIntervalRef.current) {
        clearInterval(pollIntervalRef.current);
        pollIntervalRef.current = null;
      }
    };
  }, []);

  const stopPolling = () => {
    if (pollIntervalRef.current) {
      clearInterval(pollIntervalRef.current);
      pollIntervalRef.current = null;
    }
  };

  const startPollingJob = (jobId: string, token: string) => {
    stopPolling();

    pollIntervalRef.current = setInterval(async () => {
      try {
        const res = await api.get(`/reference_passages/upload_custom/status/${jobId}`, {
          headers: { Authorization: `Bearer ${token}` },
        });

        const nextStatus: UploadJobStatus = res.data;
        setJobStatus(nextStatus);

        if (nextStatus.status === "completed") {
          stopPolling();
          setIsLoading(false);
          clearUploadCustomDraft(draftKey);
          setLastSavedAt(null);
          Alert.alert("Success", "Custom passage uploaded!", [
            {
              text: "OK",
              onPress: () => navigation.goBack(),
            },
          ]);
        }

        if (nextStatus.status === "failed") {
          stopPolling();
          setIsLoading(false);

          const msg = nextStatus.error_message || "Failed to upload passage";

          if (
            msg.toLowerCase().includes("too short") ||
            msg.toLowerCase().includes("no speech")
          ) {
            Alert.alert(
              "Reference Audio Error",
              "Your uploaded audio is too short or does not contain enough speech. Please upload a longer clip and try again."
            );
            return;
          }

          Alert.alert("Error", msg);
        }

      } catch (err) {
        console.log("Polling upload job failed:", err);
        stopPolling();
        setIsLoading(false);
        Alert.alert("Error", "Could not check upload progress.");
      }
    }, 1000);
  };

  // Added by Sarah - file validation helpers
  const isAllowedAudioName = (filename: string) => {
    const lower = filename.toLowerCase();
    return (
      lower.endsWith(".mp3") ||
      lower.endsWith(".wav") ||
      lower.endsWith(".m4a") ||
      lower.endsWith(".aac")
    );
  };

  // Parthiv: OCR section
  const isAllowedImageName = (filename: string) => {
    const lower = filename.toLowerCase();
    return (
      lower.endsWith(".jpg") ||
      lower.endsWith(".jpeg") ||
      lower.endsWith(".png") ||
      lower.endsWith(".heic") ||
      lower.endsWith(".heif")
    );
  };

  const normalizeImageForOcr = async (file: PickedImage): Promise<PickedImage> => {
    const lowerName = file.name.toLowerCase();
    const lowerType = (file.type || "").toLowerCase();
    const needsConvert =
      lowerName.endsWith(".heic") ||
      lowerName.endsWith(".heif") ||
      lowerType.includes("heic") ||
      lowerType.includes("heif");

    if (!needsConvert) return file;

    const converted = await ImageManipulator.manipulateAsync(
      file.uri,
      [],
      {
        compress: 1,
        format: ImageManipulator.SaveFormat.JPEG,
      }
    );

    const safeName = file.name.replace(/\.(heic|heif)$/i, ".jpg");

    return {
      uri: converted.uri,
      name: safeName,
      type: "image/jpeg",
    };
  };

  const applyOcrText = (detectedText: string, mode: "replace" | "append") => {
    const cleaned = detectedText.trim();
    if (!cleaned) {
      Alert.alert(
        "No text found",
        "The image was readable, but no clear text was detected. Try a sharper image with good lighting."
      );
      return;
    }

    if (mode === "replace" || !passageText.trim()) {
      setPassageText(cleaned.slice(0, PASSG_MAX_CHARS));
      setHasOcrImported(true);
      return;
    }

    const existing = passageText.trim();
    const divider = existing ? "\n\n" : "";
    const available = PASSG_MAX_CHARS - existing.length - divider.length;

    if (available <= 0) {
      Alert.alert("Character limit reached", "Passage text is already at 500 characters.");
      return;
    }

    const merged = `${existing}${divider}${cleaned.slice(0, available)}`;
    setPassageText(merged);
    setHasOcrImported(true);
  };

  const runOcrFromImage = async (image: PickedImage, mode: "replace" | "append") => {
    setIsOcrLoading(true);

    try {
      const token = await SecureStore.getItemAsync(ACCESS_TOKEN);
      if (!token) {
        Alert.alert("Not logged in", "Please log in again.");
        return;
      }

      const prepared = await normalizeImageForOcr(image);
      setLastOcrImage(prepared);

      const form = new FormData();
      form.append(
        "image",
        { uri: prepared.uri, name: prepared.name, type: prepared.type } as any
      );

      const res = await api.post(`/ocr/${encodeURIComponent(ocrLang)}`, form, {
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "multipart/form-data",
        },
        timeout: 120000,
      });

      const extracted = String(res?.data?.text ?? "");
      applyOcrText(extracted, mode);
    } catch (err: any) {
      const msg =
        err?.response?.data?.detail ||
        err?.response?.data?.message ||
        "OCR failed. Try another image with clearer text.";
      Alert.alert("OCR failed", String(msg));
    } finally {
      setIsOcrLoading(false);
    }
  };

  const pickImageFromFiles = async (mode: "replace" | "append") => {
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: ["image/*"],
        copyToCacheDirectory: true,
        multiple: false,
      });

      if (res.canceled) return;

      const file = res.assets[0];
      const name = file.name || "ocr-image.jpg";

      if (!isAllowedImageName(name)) {
        Alert.alert("Wrong file type", "Please use JPG, JPEG, PNG, HEIC, or HEIF.");
        return;
      }

      await runOcrFromImage({
        uri: file.uri,
        name,
        type: file.mimeType || "image/jpeg",
      }, mode);
    } catch {
      Alert.alert("Error", "Could not pick an image.");
    }
  };

  const pickImageFromCamera = async (mode: "replace" | "append") => {
    try {
      const { status } = await ImagePicker.requestCameraPermissionsAsync();
      if (status !== "granted") {
        Alert.alert("Permission needed", "Camera permission is required to take a photo.");
        return;
      }

      const result = await ImagePicker.launchCameraAsync({
        allowsEditing: false,
        quality: 1,
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
      });

      if (result.canceled || !result.assets.length) return;

      const asset = result.assets[0];
      const ext = asset.uri.toLowerCase().endsWith(".png") ? "png" : "jpg";
      await runOcrFromImage({
        uri: asset.uri,
        name: `camera-ocr.${ext}`,
        type: asset.mimeType || `image/${ext}`,
      }, mode);
    } catch {
      Alert.alert("Error", "Could not open the camera.");
    }
  };

  const chooseImageSource = (mode: "replace" | "append") => {
    Alert.alert("Image source", "Choose where to import image from.", [
      { text: "Camera", onPress: () => pickImageFromCamera(mode) },
      { text: "Files", onPress: () => pickImageFromFiles(mode) },
      { text: "Cancel", style: "cancel" },
    ]);
  };

  const handleImportTextImage = () => {
    if (!passageText.trim()) {
      // If no text, default to replace without prompt
      chooseImageSource("replace");
      return;
    }
    Alert.alert("Import from image", "Choose OCR action.", [
      { text: "Replace text", onPress: () => chooseImageSource("replace") },
      { text: "Append text", onPress: () => chooseImageSource("append") },
      { text: "Cancel", style: "cancel" },
    ]);
  };

  const handleRetrySameImage = () => {
    if (!lastOcrImage) {
      Alert.alert("No previous image", "Import an image first to retry OCR.");
      return;
    }
    runOcrFromImage(lastOcrImage, "replace");
  };

  // Parthiv: duplicate title error checking
  const checkTitleExists = async (title: string) => {
    const cleanedTitle = title.trim();
    if (!cleanedTitle || !sessionId) {
      setTitleDuplicateWarning(null);
      return;
    }

    try {
      const token = await SecureStore.getItemAsync(ACCESS_TOKEN);
      if (!token) return;

      const res = await api.get("/reference_passages/upload_custom/title_exists", {
        params: {
          session_id: sessionId,
          title: cleanedTitle,
        },
        headers: { Authorization: `Bearer ${token}` },
      });

      if (res.data?.exists) {
        setTitleDuplicateWarning("A custom passage with this title already exists. Please choose a different title.");
      } else {
        setTitleDuplicateWarning(null);
      }
    } catch (err) {
      console.log("Title duplicate check failed:", err);
    }
  };

  const handleTitleBlur = async () => {
    await checkTitleExists(passageTitle);
  };

  const handleClearPassageText = () => {
    if (!passageText.trim()) return;
    Alert.alert("Clear passage text", "Remove all current passage text?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Clear",
        style: "destructive",
        onPress: () => {
          setPassageText("");
          setHasOcrImported(false);
        },
      },
    ]);
  };

  // Added by Sarah: reference audio file handling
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

  // Added by Angelo: lets user remove the currently selected audio so only one can exist at a time
  const handleRemoveAudio = () => {
    setAudioFile(null);
  };

  // Implemented by Sarah: validates inputs and starts backend upload
  const handleStartPractice = async () => {
    if (!sessionId) {
      console.error("UploadCustomScreen mounted without sessionId. Check nav flow.");
      return;
    }

    if (!passageTitle.trim()) {
      Alert.alert("Error", "Please enter a passage title");
      return;
    }

    if (passageTitle.trim().length > TITLE_MAX_CHARS) {
      Alert.alert("Title too long", "Title must be 40 characters or less.");
      return;
    }
    
    //Added by Parthiv: Duplicate title validation
    if (titleDuplicateWarning) {
      Alert.alert(
        "Title already exists",
        titleDuplicateWarning
      );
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
    setJobStatus(null);

    try {
      const token = await SecureStore.getItemAsync(ACCESS_TOKEN);
      if (!token) {
        Alert.alert("Not logged in", "Please log in again.");
        setIsLoading(false);
        return;
      }

      const form = new FormData();
      form.append("session_id", String(sessionId));
      form.append("title", passageTitle.trim());
      form.append("passage_text", passageText.trim());
      form.append(
        "audio_file",
        { uri: audioFile.uri, name: audioFile.name, type: audioFile.type } as any
      );

      // Added by Angelo: start async upload/preprocess job and get real job id back
      const res = await api.post("/reference_passages/upload_custom/start", form, {
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "multipart/form-data",
        },
        timeout: 120000,
      });

      const initialJob: UploadJobStatus = {
        job_id: res.data.job_id,
        status: res.data.status,
        stage: res.data.stage,
        progress_percent: res.data.progress_percent,
        message: res.data.message,
      };

      setJobStatus(initialJob);
      startPollingJob(initialJob.job_id, token);
    } catch (err: any) {
      console.log("Starting upload custom passage job failed:", err?.response?.data ?? err);

      const msg =
        err?.response?.data?.detail ||
        err?.response?.data?.message ||
        "Failed to upload passage";

      if (String(msg).toLowerCase().includes("already exists")) {
        Alert.alert("Title already exists", String(msg));
        setTitleDuplicateWarning("Title already exists");
        setIsLoading(false);
        return;
      }

      if (
        String(msg).toLowerCase().includes("too short") ||
        String(msg).toLowerCase().includes("no speech")
      ) {
        Alert.alert(
          "Reference Audio Error",
          "Your uploaded audio is too short or does not contain enough speech. Please upload a longer clip and try again."
        );
      } else {
        Alert.alert("Error", msg);
      }

      setIsLoading(false);
    }
  };

  const titleCountColor =
    passageTitle.length > TITLE_MAX_CHARS ? t.colors.danger : t.colors.textMuted;

  const textCountColor =
    passageText.length > PASSG_MAX_CHARS ? t.colors.danger : t.colors.textMuted;

  return (
    <View style={styles.container}>
      {/* Tab buttons */}
      <View style={styles.buttonRow}>
        <Pressable style={styles.topButton} onPress={() => navigation.goBack()} disabled={isLoading}>
          <Text style={styles.topButtonText}>Library</Text>
        </Pressable>
        <Pressable style={[styles.topButton, styles.activeButton]} disabled={isLoading}>
          <Text style={[styles.topButtonText, styles.activeButtonText]}>Upload Custom</Text>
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
            placeholderTextColor={t.colors.textMuted}
            value={passageTitle}
            onChangeText={(value) => {
              setPassageTitle(value);
              setTitleDuplicateWarning(null);
            }}
            onBlur={handleTitleBlur}
            maxLength={TITLE_MAX_CHARS}
            editable={!isLoading}
          />
          <View style={styles.titleMetaRow}>
            {titleDuplicateWarning ? (
              <Text style={styles.titleWarningText}>{titleDuplicateWarning}</Text>
            ) : (
              <View />
            )}
            <Text style={[styles.counterText, { color: titleCountColor }]}>
              {passageTitle.length}/{TITLE_MAX_CHARS}
            </Text>
          </View>
        </View>

        {/* Passage Text */}
        <View style={styles.formGroup}>
          <Text style={styles.label}>Passage Text</Text>

          <View style={styles.ocrActionsRow}>
            <Pressable
              style={[styles.ocrActionBtn, (isLoading || isOcrLoading) && styles.startBtnDisabled]}
              onPress={handleImportTextImage}
              disabled={isLoading || isOcrLoading}
            >
              <Text style={styles.ocrActionText}>{isOcrLoading ? "Running OCR..." : "Import from Image"}</Text>
            </Pressable>
          </View>

          <Text style={styles.ocrHintText}>Use camera or files (JPG/JPEG/PNG/HEIC/HEIF) to auto-fill passage text.</Text>

          <TextInput
            style={[styles.input, styles.textarea]}
            placeholder="Enter or paste the passage text here..."
            placeholderTextColor={t.colors.textMuted}
            value={passageText}
            onChangeText={setPassageText}
            multiline
            textAlignVertical="top"
            maxLength={PASSG_MAX_CHARS}
            editable={!isLoading}
          />

          <View style={styles.textActionsRow}>
            <Pressable
              style={[
                styles.retryTextBtn,
                (!lastOcrImage || isLoading || isOcrLoading) && styles.startBtnDisabled,
              ]}
              onPress={handleRetrySameImage}
              disabled={!lastOcrImage || isLoading || isOcrLoading}
            >
              <Text style={styles.retryTextBtnText}>Retry same image</Text>
            </Pressable>

            <Pressable
              style={[styles.clearTextBtn, (isLoading || isOcrLoading) && styles.startBtnDisabled]}
              onPress={handleClearPassageText}
              disabled={isLoading || isOcrLoading}
            >
              <Text style={styles.clearTextBtnText}>Clear text</Text>
            </Pressable>
          </View>

          <View style={styles.textCounterRow}>
            <Text style={[styles.counterText, styles.textCounterAlignedRight, { color: textCountColor }]}>
              {passageText.length}/{PASSG_MAX_CHARS}
            </Text>
          </View>

          {hasOcrImported ? (
            <Text style={styles.ocrImportedText}>OCR imported — please review before submit.</Text>
          ) : null}

          {lastSavedAt ? (
            <Text style={styles.savedText}>
              Saved {lastSavedAt.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}
            </Text>
          ) : null}

        </View>

        {/* Reference Audio */}
        <View style={styles.formGroup}>
          <Text style={styles.label}>Reference Audio</Text>

          {!audioFile ? (
            <Pressable style={styles.uploadArea} onPress={handleAudioUpload} disabled={isLoading}>
              <View style={styles.uploadContent}>
                <Text style={styles.uploadText}>Tap to upload one audio file</Text>
                <Text style={styles.uploadSubtext}>Only one reference audio can be attached at a time</Text>
                <Text style={styles.uploadSubtext}>MP3, WAV, M4A, AAC (max 10MB)</Text>
              </View>
            </Pressable>
          ) : (
            <View style={styles.selectedFileCard}>
              <View style={{ flex: 1 }}>
                <Text style={styles.selectedFileTitle}>Selected Audio</Text>
                <Text style={styles.fileName}>📁 {audioFile.name}</Text>
                <Text style={styles.selectedFileSubtext}>Only one audio file can be uploaded.</Text>
              </View>

              <Pressable
                style={styles.removeBtn}
                onPress={handleRemoveAudio}
                disabled={isLoading}
              >
                <Text style={styles.removeBtnText}>Remove</Text>
              </Pressable>
            </View>
          )}
        </View>

        {/* Start Practice Button */}
        <Pressable
          style={[styles.startBtn, isLoading && styles.startBtnDisabled]}
          onPress={handleStartPractice}
          disabled={isLoading}
        >
          <Text style={styles.startBtnText}>{isLoading ? "Processing..." : "Upload"}</Text>
        </Pressable>
      </ScrollView>

      {/* Added by Angelo: real backend progress/loading overlay while upload + backend processing runs */}
      <Modal visible={isLoading} transparent animationType="fade">
        <View style={styles.loadingOverlay}>
          <View style={styles.loadingCard}>
            <Text style={styles.loadingTitle}>Upload</Text>
            <Text style={styles.loadingStage}>
              {jobStatus?.message || "Preparing upload..."}
            </Text>

            <View style={styles.progressTrack}>
              <View
                style={[
                  styles.progressFill,
                  { width: `${Math.max(8, jobStatus?.progress_percent ?? 8)}%` },
                ]}
              />
            </View>

            <Text style={styles.progressPercent}>
              {jobStatus?.progress_percent ?? 0}%
            </Text>

            <Text style={styles.loadingSubtext}>
              This progress updates from the real backend processing stage.
            </Text>
          </View>
        </View>
      </Modal>
    </View>
  );
}

function makeStyles(t: any) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: t.colors.surface2 },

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
      backgroundColor: t.colors.surface,
      borderWidth: 1,
      borderColor: t.colors.border,
      alignItems: "center",
    },
    activeButton: { backgroundColor: t.colors.primary, borderColor: t.colors.primary },
    topButtonText: { fontSize: 16, fontWeight: "600", color: t.colors.primary },
    activeButtonText: { color: "#fff" },

    formContainer: { flex: 1, paddingHorizontal: 16, paddingVertical: 20 },
    formTitle: { fontSize: 20, fontWeight: "600", color: t.colors.text, marginBottom: 20 },

    formGroup: { marginBottom: 20 },

    label: { fontSize: 14, fontWeight: "600", color: t.colors.text, marginBottom: 8 },

    input: {
      backgroundColor: t.colors.surface,
      borderWidth: 1,
      borderColor: t.colors.border,
      borderRadius: 8,
      paddingHorizontal: 12,
      paddingVertical: 10,
      fontSize: 14,
      color: t.colors.text,
    },
    textarea: { height: 120, paddingTop: 10 },

    ocrActionsRow: { marginBottom: 8 },
    ocrActionBtn: {
      borderRadius: 8,
      paddingVertical: 10,
      alignItems: "center",
      backgroundColor: t.colors.surface,
      borderWidth: 1,
      borderColor: t.colors.border,
    },
    ocrActionText: {
      color: t.colors.primary,
      fontSize: 13,
      fontWeight: "600",
      textAlign: "center",
    },
    textActionsRow: {
      marginTop: 10,
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
    },
    retryTextBtn: {
      paddingVertical: 6,
      paddingHorizontal: 10,
      borderRadius: 8,
      backgroundColor: t.colors.surface,
      borderWidth: 1,
      borderColor: t.colors.border,
    },
    retryTextBtnText: {
      color: t.colors.textMuted,
      fontSize: 12,
      fontWeight: "600",
    },
    clearTextBtn: {
      paddingVertical: 6,
      paddingHorizontal: 10,
      borderRadius: 8,
      backgroundColor: t.colors.surface,
      borderWidth: 1,
      borderColor: t.colors.border,
      alignItems: "center",
    },
    clearTextBtnText: {
      color: t.colors.textMuted,
      fontSize: 12,
      fontWeight: "600",
    },
    ocrHintText: {
      marginTop: 8,
      fontSize: 12,
      color: t.colors.textMuted,
    },
    ocrImportedText: {
      marginTop: 8,
      fontSize: 12,
      color: t.colors.primary,
      fontWeight: "600",
    },
    savedText: {
      marginTop: 6,
      fontSize: 11,
      color: t.colors.textMuted,
    },

    titleMetaRow: {
      marginTop: 8,
      flexDirection: "row",
      alignItems: "flex-start",
      justifyContent: "space-between",
    },
    counterText: { marginLeft: 8, marginTop: 1 },
    textCounterRow: {
      marginTop: 4,
      flexDirection: "row",
      justifyContent: "flex-end",
      paddingRight: 6,
    },
    textCounterAlignedRight: { marginLeft: 0, marginTop: 0 },
    titleWarningText: {
      fontSize: 12,
      color: t.colors.textMuted,
      fontWeight: "500",
      flexShrink: 1,
      lineHeight: 14,
      marginTop: 4,
    },

    uploadArea: {
      backgroundColor: t.colors.surface,
      borderWidth: 2,
      borderStyle: "dashed",
      borderColor: t.colors.border,
      borderRadius: 8,
      paddingVertical: 30,
      paddingHorizontal: 16,
      alignItems: "center",
      justifyContent: "center",
    },
    uploadContent: { alignItems: "center" },
    uploadIcon: { fontSize: 32, marginBottom: 8, color: t.colors.textMuted },
    uploadText: { fontSize: 14, fontWeight: "500", color: t.colors.text, textAlign: "center" },
    uploadSubtext: { fontSize: 12, color: t.colors.textMuted, marginTop: 4, textAlign: "center" },

    // Added by Angelo: selected file card replaces upload area once one audio is chosen
    selectedFileCard: {
      backgroundColor: t.colors.surface,
      borderWidth: 1,
      borderColor: t.colors.border,
      borderRadius: 10,
      padding: 14,
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
    },
    selectedFileTitle: {
      fontSize: 14,
      fontWeight: "600",
      color: t.colors.text,
      marginBottom: 4,
    },
    selectedFileSubtext: {
      fontSize: 12,
      color: t.colors.textMuted,
      marginTop: 4,
    },

    fileName: { fontSize: 12, color: t.colors.textMuted, marginTop: 2 },

    // Added by Angelo: remove button for the one selected audio file
    removeBtn: {
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: 8,
      backgroundColor: t.colors.danger,
      alignItems: "center",
      justifyContent: "center",
    },
    removeBtnText: {
      color: "#fff",
      fontSize: 13,
      fontWeight: "700",
    },

    startBtn: {
      backgroundColor: t.colors.primary,
      borderRadius: 8,
      paddingVertical: 14,
      alignItems: "center",
      marginBottom: 30,
    },
    startBtnDisabled: { opacity: 0.6 },
    startBtnText: { fontSize: 16, fontWeight: "600", color: "#fff" },

    // Added by Angelo: real loading modal styles
    loadingOverlay: {
      flex: 1,
      backgroundColor: "rgba(0,0,0,0.35)",
      alignItems: "center",
      justifyContent: "center",
      paddingHorizontal: 24,
    },
    loadingCard: {
      width: "100%",
      maxWidth: 380,
      backgroundColor: t.colors.surface,
      borderRadius: 14,
      padding: 20,
      borderWidth: 1,
      borderColor: t.colors.border,
    },
    loadingTitle: {
      fontSize: 18,
      fontWeight: "700",
      color: t.colors.text,
      marginBottom: 10,
      textAlign: "center",
    },
    loadingStage: {
      fontSize: 14,
      fontWeight: "600",
      color: t.colors.text,
      textAlign: "center",
      marginBottom: 14,
    },
    progressTrack: {
      height: 12,
      borderRadius: 999,
      backgroundColor: t.colors.surface2,
      overflow: "hidden",
    },
    progressFill: {
      height: "100%",
      borderRadius: 999,
      backgroundColor: t.colors.primary,
    },
    progressPercent: {
      marginTop: 10,
      textAlign: "center",
      fontSize: 13,
      fontWeight: "700",
      color: t.colors.text,
    },
    loadingSubtext: {
      marginTop: 10,
      textAlign: "center",
      fontSize: 12,
      color: t.colors.textMuted,
    },
  });
}
