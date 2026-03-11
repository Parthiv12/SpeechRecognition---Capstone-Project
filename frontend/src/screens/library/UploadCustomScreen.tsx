// UploadCustomScreen.tsx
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

//imports added by sarah
import * as DocumentPicker from "expo-document-picker";
import * as ImagePicker from "expo-image-picker";
import { manipulateAsync, SaveFormat } from "expo-image-manipulator";
import * as SecureStore from "expo-secure-store";
import { ACCESS_TOKEN } from "../../constants";
import { api } from "../../api";

type UploadCustomScreenProps = NativeStackScreenProps<AuthStackParams, "UploadCustom">;
//type added by sarah
type PickedAudio = {
  uri: string;
  name: string;
  type: string;
};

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

export default function UploadCustomScreen({ navigation, route }: UploadCustomScreenProps) {
  const t = useTheme();
  const styles = useMemo(() => makeStyles(t), [t]);

  const [passageTitle, setPassageTitle] = useState("");
  const [passageText, setPassageText] = useState("");
  const [audioFile, setAudioFile] = useState<PickedAudio | null>(null); //sarah- made audio file into object
  const [isLoading, setIsLoading] = useState(false);
  const [isOcrLoading, setIsOcrLoading] = useState(false);
  const [ocrNotice, setOcrNotice] = useState<string | null>(null);
  const [lastOcrImage, setLastOcrImage] = useState<PickedImage | null>(null);
  const [lastOcrMode, setLastOcrMode] = useState<"replace" | "append" | null>(null);

  // Added by Angelo: real backend job status for upload/preprocess/alignment flow
  const [jobStatus, setJobStatus] = useState<UploadJobStatus | null>(null);
  const pollIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const PASSG_MAX_CHARS = 500;
  const TITLE_MAX_CHARS = 40;
  const OCR_TIP = "Try clearer image. Tip: crop tightly and use high-contrast text.";

  const sessionId = route.params?.sessionId; //sarah

  // Added by Angelo: stop polling if screen unmounts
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
          Alert.alert("Success", "Custom passage uploaded! Starting practice...");
          // no nav for now, add nav to recording screen and load contents dynamically later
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

  // Added by Angelo: lets user remove the currently selected audio so only one can exist at a time
  const handleRemoveAudio = () => {
    setAudioFile(null);
  };

  const isAllowedImage = (name?: string | null, mimeType?: string | null) => {
    const lowerName = (name ?? "").toLowerCase();
    const lowerMime = (mimeType ?? "").toLowerCase();
    return (
      lowerName.endsWith(".jpg") ||
      lowerName.endsWith(".jpeg") ||
      lowerName.endsWith(".png") ||
      lowerName.endsWith(".heic") ||
      lowerName.endsWith(".heif") ||
      lowerMime === "image/jpeg" ||
      lowerMime === "image/png" ||
      lowerMime === "image/heic" ||
      lowerMime === "image/heif"
    );
  };

  const normalizeImageForOcr = async (image: PickedImage): Promise<PickedImage> => {
    const lowerName = (image.name ?? "").toLowerCase();
    const lowerMime = (image.type ?? "").toLowerCase();
    const isHeif =
      lowerName.endsWith(".heic") ||
      lowerName.endsWith(".heif") ||
      lowerMime === "image/heic" ||
      lowerMime === "image/heif";

    if (!isHeif) {
      return image;
    }

    setOcrNotice("Converted HEIC/HEIF image to JPG for OCR.");

    const converted = await manipulateAsync(
      image.uri,
      [],
      { compress: 1, format: SaveFormat.JPEG }
    );

    const normalizedName = image.name.replace(/\.[^.]+$/, ".jpg");

    return {
      uri: converted.uri,
      name: normalizedName,
      type: "image/jpeg",
    };
  };

  const runOcrImport = async (image: PickedImage, mode: "replace" | "append") => {
    setIsOcrLoading(true);
    setOcrNotice(null);
    setLastOcrMode(mode);
    try {
      const normalizedImage = await normalizeImageForOcr(image);
      setLastOcrImage(normalizedImage);

      const form = new FormData();
      form.append("image", {
        uri: normalizedImage.uri,
        name: normalizedImage.name,
        type: normalizedImage.type,
      } as any);

      const res = await api.post("/ocr", form, {
        headers: {
          "Content-Type": "multipart/form-data",
        },
        timeout: 60000,
      });

      const extracted = String(res.data?.text ?? "")
        .replace(/\s+/g, " ")
        .trim();

      if (!extracted) {
        Alert.alert("Couldn’t extract text", OCR_TIP, [
          { text: "Try another image", style: "default" },
          { text: "Close", style: "cancel" },
        ]);
        return;
      }

      let wasTrimmed = false;
      setPassageText((prev) => {
        const nextRaw =
          mode === "append"
            ? `${prev ? `${prev} ` : ""}${extracted}`.trim()
            : extracted;
        const limited = nextRaw.slice(0, PASSG_MAX_CHARS);
        wasTrimmed = nextRaw.length > PASSG_MAX_CHARS;
        return limited;
      });

      setOcrNotice(
        mode === "append"
          ? "Added image text to your existing passage. Please review before submitting."
          : "Replaced your passage text from image. Please review before submitting."
      );

      if (wasTrimmed) {
        Alert.alert("OCR imported", "Text was trimmed to 500 characters.");
      }
    } catch (err: any) {
      console.log("OCR import failed:", err?.response?.data ?? err);
      Alert.alert("Couldn’t extract text", OCR_TIP, [
        { text: "Try another image", style: "default" },
        { text: "Close", style: "cancel" },
      ]);
    } finally {
      setIsOcrLoading(false);
    }
  };

  const importFromCamera = async (mode: "replace" | "append") => {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      Alert.alert("Permission needed", "Camera access is required to take a photo.");
      return;
    }

    const res = await ImagePicker.launchCameraAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      quality: 1,
    });

    if (res.canceled) return;

    const asset = res.assets[0];
    await runOcrImport({
      uri: asset.uri,
      name: asset.fileName ?? `ocr-${Date.now()}.jpg`,
      type: asset.mimeType ?? "image/jpeg",
    }, mode);
  };

  const importFromFiles = async (mode: "replace" | "append") => {
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: ["image/jpeg", "image/png", "image/heic", "image/heif"],
        copyToCacheDirectory: true,
        multiple: false,
      });

      if (res.canceled) return;

      const file = res.assets[0];
      const name = file.name || `ocr-${Date.now()}.jpg`;
      const mimeType = file.mimeType || "image/jpeg";

      if (!isAllowedImage(name, mimeType)) {
        Alert.alert("Unsupported format", "Please choose a JPG, PNG, HEIC, or HEIF image.");
        return;
      }

      await runOcrImport({
        uri: file.uri,
        name,
        type: mimeType,
      }, mode);
    } catch (e) {
      Alert.alert("Error", "Could not pick an image file.");
    }
  };

  const chooseModeAndImport = (source: "camera" | "files") => {
    Alert.alert("Apply extracted text", "How should we use the text from your image?", [
      {
        text: "Replace current text",
        onPress: () => {
          if (source === "camera") {
            void importFromCamera("replace");
          } else {
            void importFromFiles("replace");
          }
        },
      },
      {
        text: "Append to current text",
        onPress: () => {
          if (source === "camera") {
            void importFromCamera("append");
          } else {
            void importFromFiles("append");
          }
        },
      },
      { text: "Cancel", style: "cancel" },
    ]);
  };

  const handleImportFromImage = () => {
    Alert.alert("Import from image", "Pick where the image comes from", [
      { text: "Camera", onPress: () => chooseModeAndImport("camera") },
      { text: "Files", onPress: () => chooseModeAndImport("files") },
      { text: "Cancel", style: "cancel" },
    ]);
  };

  const handleRetryOcr = async () => {
    if (!lastOcrImage || !lastOcrMode) return;
    await runOcrImport(lastOcrImage, lastOcrMode);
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

    if (passageTitle.trim().length > TITLE_MAX_CHARS) {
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

  const handleClearPassageText = () => {
    Alert.alert("Clear passage text?", "This will remove the current passage text.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Clear",
        style: "destructive",
        onPress: () => {
          setPassageText("");
          setOcrNotice(null);
        },
      },
    ]);
  };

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
            onChangeText={setPassageTitle}
            maxLength={TITLE_MAX_CHARS}
            editable={!isLoading}
          />
          <Text style={[styles.counterText, { color: titleCountColor }]}>
            {passageTitle.length}/{TITLE_MAX_CHARS}
          </Text>
        </View>

        {/* Passage Text */}
        <View style={styles.formGroup}>
          <Text style={styles.label}>Passage Text</Text>
          <Pressable
            style={[styles.importImageBtn, (isLoading || isOcrLoading) && styles.startBtnDisabled]}
            onPress={handleImportFromImage}
            disabled={isLoading || isOcrLoading}
          >
            <Text style={styles.importImageBtnText}>
              {isOcrLoading ? "Reading text from image..." : "Import from Image"}
            </Text>
          </Pressable>
          <Text style={styles.importImageSubtext}>Use camera or files (JPG, PNG, HEIC, HEIF) to auto-fill passage text.</Text>
          {!!lastOcrImage && (
            <Pressable
              style={[styles.retryOcrBtn, (isLoading || isOcrLoading) && styles.startBtnDisabled]}
              onPress={handleRetryOcr}
              disabled={isLoading || isOcrLoading}
            >
              <Text style={styles.retryOcrBtnText}>Try Again</Text>
            </Pressable>
          )}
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
          <Pressable
            style={[styles.clearTextBtn, (isLoading || isOcrLoading) && styles.startBtnDisabled]}
            onPress={handleClearPassageText}
            disabled={isLoading || isOcrLoading}
          >
            <Text style={styles.clearTextBtnText}>Clear Text</Text>
          </Pressable>
          {!!ocrNotice && <Text style={styles.ocrNotice}>{ocrNotice}</Text>}
          <Text style={[styles.counterText, { color: textCountColor }]}>
            {passageText.length}/{PASSG_MAX_CHARS}
          </Text>
        </View>

        {/* Reference Audio */}
        <View style={styles.formGroup}>
          <Text style={styles.label}>Reference Audio</Text>

          {!audioFile ? (
            <Pressable style={styles.uploadArea} onPress={handleAudioUpload} disabled={isLoading}>
              <View style={styles.uploadContent}>
                <Text style={styles.uploadIcon}>⬆</Text>
                <Text style={styles.uploadText}>Tap to upload one audio file</Text>
                <Text style={styles.uploadSubtext}>Only one reference audio can be attached at a time</Text>
                <Text style={styles.uploadSubtext}>MP3, WAV, M4A, AAC (max 10MB)</Text>
              </View>
            </Pressable>
          ) : (
            <View style={styles.selectedFileCard}>
              <View style={{ flex: 1 }}>
                <Text style={styles.selectedFileTitle}>Selected Audio</Text>
                <Text style={styles.fileName}> {audioFile.name}</Text>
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
          <Text style={styles.startBtnText}>{isLoading ? "Processing..." : "Submit Passage"}</Text>
        </Pressable>
      </ScrollView>

      {/* Added by Angelo: real backend progress/loading overlay while upload + backend processing runs */}
      <Modal visible={isLoading} transparent animationType="fade">
        <View style={styles.loadingOverlay}>
          <View style={styles.loadingCard}>
            <Text style={styles.loadingTitle}>Starting Practice</Text>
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
    importImageBtn: {
      backgroundColor: t.colors.surface,
      borderWidth: 1,
      borderColor: t.colors.border,
      borderRadius: 8,
      paddingVertical: 10,
      alignItems: "center",
      marginBottom: 8,
    },
    importImageBtnText: {
      fontSize: 14,
      fontWeight: "600",
      color: t.colors.primary,
    },
    importImageSubtext: {
      fontSize: 12,
      color: t.colors.textMuted,
      marginBottom: 8,
    },
    retryOcrBtn: {
      alignSelf: "flex-start",
      borderWidth: 1,
      borderColor: t.colors.border,
      borderRadius: 8,
      paddingHorizontal: 10,
      paddingVertical: 6,
      backgroundColor: t.colors.surface,
      marginBottom: 8,
    },
    retryOcrBtnText: {
      fontSize: 12,
      fontWeight: "600",
      color: t.colors.primary,
    },
    clearTextBtn: {
      alignSelf: "flex-end",
      marginTop: 8,
      borderWidth: 1,
      borderColor: t.colors.border,
      borderRadius: 8,
      paddingHorizontal: 10,
      paddingVertical: 6,
      backgroundColor: t.colors.surface,
    },
    clearTextBtnText: {
      fontSize: 12,
      fontWeight: "600",
      color: t.colors.textMuted,
    },
    ocrNotice: {
      marginTop: 8,
      fontSize: 12,
      color: t.colors.primary,
    },

    counterText: { alignSelf: "flex-end", marginTop: 6 },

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