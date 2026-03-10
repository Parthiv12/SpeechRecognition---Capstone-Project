// RecordingScreen.tsx
// Entire page is implemented by Ariq Chowdhury
// Angelo cleanup: playback/footer area styling + some small request/layout fixes

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  Pressable,
  Modal,
  ActivityIndicator,
  Alert,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import { MaterialIcons } from "@expo/vector-icons";
import LiveAudioStream from "react-native-live-audio-stream";
import * as SecureStore from "expo-secure-store";
import { Buffer } from "buffer";
import {
  useAudioRecorder,
  AudioModule,
  RecordingPresets,
  setAudioModeAsync,
} from "expo-audio";
import { Audio } from "expo-av";
import { BlurView } from "expo-blur";

import { ACCESS_TOKEN } from "../../constants";
import { AuthStackParams, PracticeSession } from "../../navigation/types";
import type { PassageAttempt } from "../../navigation/types";
import type { Theme } from "../../theme/theme";
import { useTheme } from "../../theme/useTheme";

type NavigationProp = NativeStackScreenProps<AuthStackParams, "RecordingScreen">;

export default function RecordingScreen({ navigation, route }: NavigationProp) {
  const API_URL = process.env.EXPO_PUBLIC_API_URL;

  const {
    title = "Testing title param",
    text = "Testing passage text param",
    reference_audio_uri = "",
    reference_passage_id = 0,
    durationMs = 0,
    dateLabel = "",
    passageCount = 0,
    avgScorePercent = 0,
    score = [],
    sessionId = 0,
    languageCode = "EN",
  } = route.params!;

  const t = useTheme();
  const styles = useMemo(() => makeStyles(t), [t]);
  const insets = useSafeAreaInsets();

  const [doneEvaluation, setDoneEvaluation] = useState(false);

  // Session detail info needed
  const [avgScore, setAvgScore] = useState(0);
  const [passageAttemptList, setPassageAttemptList] = useState<PassageAttempt[]>(
    route.params?.passageAttemptList ?? []
  );
  const [attemptId, setAttemptId] = useState(0);

  useEffect(() => {
    if (route.params?.passageAttemptList) {
      setPassageAttemptList(route.params.passageAttemptList);
    }
  }, [route.params?.passageAttemptList]);

  const [latestScore, setLatestScore] = useState<number[]>(
    route.params?.score ?? []
  );

  const [totalDuration, setDurationTotal] = useState(
    route.params?.durationMs ?? 0
  );

  useEffect(() => {
    if (latestScore.length === 0) {
      setAvgScore(0);
      return;
    }

    const total = latestScore.reduce((sum, num) => sum + num, 0);
    const average = total / latestScore.length;
    setAvgScore(average);
  }, [latestScore]);

  const lastScore = latestScore.at(-1) ?? 0;

  // Added by Angelo: navigate back to library with the new attempt added into the same session state
  const handleTryAnother = async () => {
    const attempt: PassageAttempt = {
      id: attemptId,
      title,
      languageTag: languageCode,
      scorePercent: lastScore,
      accuracyPercent: 75,
      wordsMatched: 20,
      wordsTotal: 30,
      mispronounced: 5,
      skipped: 3,
      added: 2,
      timing: 0,
    };

    navigation.navigate("Library", {
      sessionId: sessionId,
      durationMs: totalDuration,
      sessionDateLabel: dateLabel,
      passages: [...passageAttemptList, attempt],
      languageCode: languageCode,
      score: latestScore,
      avgScorePercent: avgScore,
      passageCount,
    });
  };

  // Added by Angelo: build final session object and move to session details
  const handleEndSession = async () => {
    const attempt: PassageAttempt = {
      id: attemptId,
      title,
      languageTag: languageCode,
      scorePercent: lastScore,
      accuracyPercent: 75,
      wordsMatched: 20,
      wordsTotal: 30,
      mispronounced: 5,
      skipped: 3,
      added: 2,
      timing: 0,
      tokens: [],
    };

    const finalPassages = [...passageAttemptList, attempt];

    const session: PracticeSession = {
      id: sessionId,
      dateLabel,
      durationMin: totalDuration,
      passagesCount: finalPassages.length,
      avgScorePercent: avgScore,
      languageTags: [languageCode],
      passages: finalPassages,
    };

    navigation.navigate("SessionDetails", { session });
  };

  const handleGoBack = () => {
    if (duration > 0) {
      Alert.alert(
        "Save Recording",
        "Do you want to save your recording before leaving the page",
        [
          {
            text: "Yes",
            style: "default",
            onPress: () => {
              handleTryAnother();
            },
          },
          {
            text: "No",
            style: "destructive",
            onPress: () => {
              navigation.goBack();
            },
          },
        ],
        { cancelable: true }
      );
    } else {
      navigation.goBack();
    }
  };

  const socketRef = useRef<WebSocket | null>(null);
  const spokenIndexRef = useRef(0);

  useEffect(() => {
    console.log("Title: ", title);
    console.log("Text: ", text);
    console.log("reference uri: ", reference_audio_uri);
    console.log("durationms: ", durationMs);
    console.log("reference_passage_id: ", reference_passage_id);
    console.log("Date: ", dateLabel);
    console.log("Passage c: ", passageCount);
    console.log("avgScore: ", avgScorePercent);
    console.log("Score: ", score);
    console.log("session id: ", sessionId);
    console.log("lang code: ", languageCode);
    console.log("Passage attempt: ", passageAttemptList);

    if (!API_URL) {
      throw new Error("API URL not configured, double check your frontend/.env");
    }

    const wsConnect = async () => {
      const token = await SecureStore.getItemAsync(ACCESS_TOKEN);
      if (!token) return;

      const socket = new WebSocket(
        `${API_URL.replace("http", "ws") + "/record/audio_stream"}?token=${token}`
      );

      socket.onopen = () => {
        console.log("WebSocket connected");
      };

      socket.onerror = (e) => {
        console.log("WebSocket error", e);
      };

      socket.onclose = () => {
        console.log("WebSocket closed");
      };

      socket.onmessage = (event) => {
        const data = JSON.parse(event.data);

        if (data.result) {
          console.log("Result captured: ", data.result);
        } else if (data.partial) {
          const partial = data.partial;
          const splitWords = partial.split(" ");

          console.log("Split words: ", splitWords);
          console.log("last split: ", splitWords[splitWords.length - 1]);

          const currentIndex = spokenIndexRef.current;
          if (
            splitWords[splitWords.length - 1] === words[currentIndex] ||
            splitWords[splitWords.length - 1] === "for"
          ) {
            console.log("Word match");
            console.log("Spoken index: ", currentIndex);

            setWordStatus((prev) => {
              const copy = [...prev];
              copy[currentIndex] = "active";
              return copy;
            });

            spokenIndexRef.current += 1;
          }
        }
      };

      socketRef.current = socket;

      LiveAudioStream.init({
        sampleRate: 16000,
        channels: 1,
        bitsPerSample: 16,
        bufferSize: 4096,
        audioSource: 6,
      });
    };

    wsConnect();

    LiveAudioStream.on("data", (data) => {
      const buffer = Buffer.from(data, "base64");

      if (
        socketRef.current &&
        socketRef.current.readyState === WebSocket.OPEN
      ) {
        socketRef.current.send(buffer);
      }
    });

    return () => {
      if (socketRef.current) {
        socketRef.current.close();
      }
      socketRef.current = null;
    };
  }, []);

  const [sound, setSound] = useState<Audio.Sound | null>(null);
  const [duration, setDuration] = useState(0);
  const [minutes, setMinutes] = useState(0);
  const [seconds, setSeconds] = useState<string | null>(null);
  const [isPlayingUser, setIsPlayingUser] = useState(false);
  const [displaySeconds, setDisplaySeconds] = useState(0);
  const [displayMinutes, setDisplayMinutes] = useState(0);
  const [waveFill, setWaveFill] = useState(0);

  const audioRecorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const [userAudioUri, setUserAudioUri] = useState<string | null>(null);

  const [recording, setRecording] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentWord, setCurrentWord] = useState<number | null>(null);

  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const [isFinished, setIsFinished] = useState(false);

  const words = text.split(" ");

  type wordStatus = "pending" | "active" | "correct" | "partial" | "incorrect";
  const [wordStatus, setWordStatus] = useState<wordStatus[]>(
    words.map(() => "pending")
  );

  const deleteAudioAlert = () => {
    Alert.alert(
      "Delete Recording",
      "Are you sure you want to delete and restart your attempt?",
      [
        {
          text: "Cancel",
          style: "cancel",
        },
        {
          text: "Delete",
          style: "destructive",
          onPress: () => {
            refresh();
          },
        },
      ],
      { cancelable: true }
    );
  };

  // Added by Angelo: evaluate user recording and store returned attempt id from backend
  const errorEvaluation = async (uri: string) => {
    const formData = new FormData();

    if (!API_URL) {
      throw new Error("API URL not configured, double check your frontend/.env");
    }

    const token = await SecureStore.getItemAsync(ACCESS_TOKEN);
    if (!token) {
      console.log("token issue: ");
    }

    console.log("inside evaluation");

    formData.append("audio", {
      uri: uri,
      type: "audio/m4a",
      name: "user_recording.m4a",
    } as any);

    formData.append("language_code", languageCode);
    formData.append("passage_text", text);
    formData.append("session_id", String(sessionId));
    formData.append("reference_passage_id", String(reference_passage_id));

    const evaluation = await fetch(`${API_URL}/evaluate`, {
      method: "POST",
      body: formData,
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    if (!evaluation.ok) {
        let message = "Evaluation failed.";

        try {
            const errJson = await evaluation.json();
            message = errJson?.detail || message;
        } catch {
            const errText = await evaluation.text();
            if (errText) message = errText;
        }

        Alert.alert("Recording Error", message);
        return;
    }

    setDoneEvaluation(true);

    const data = await evaluation.json();
    console.log("error data: ", data.attempt_id);
    setAttemptId(data.attempt_id);
    return;
  };

  // Lets user record their attempt
  const handleRecord = async () => {
    if (recording) {
      setRecording(false);
      stopAssess();
      await audioRecorder.stop();

      console.log("Stop recording");
      const uri = audioRecorder.uri;
      if (!uri) return;

      await setAudioModeAsync({
        playsInSilentMode: true,
        allowsRecording: false,
      });

      setUserAudioUri(uri);

      const valid = await loadAudio(uri);
      if (!valid) {
        Alert.alert(
            "Recording Too Short",
            "Please record a little longer and try again."
        );
        return;
      }

      setIsFinished(true);
      setDoneEvaluation(false);
      await errorEvaluation(uri);
      setCurrentWord(null);
    } else {
      await audioRecorder.prepareToRecordAsync();
      setRecording(true);
      audioRecorder.record();
    }
  };

  useEffect(() => {
    (async () => {
      const status = await AudioModule.requestRecordingPermissionsAsync();
      if (!status.granted) {
        Alert.alert("Permission to access microphone was denied");
      }

      await setAudioModeAsync({
        playsInSilentMode: true,
        allowsRecording: true,
        shouldRouteThroughEarpiece: false,
      });
    })();
  }, []);

  const initialScreen = {
    recording: false,
    audioUri: null,
    transcript: "",
    score: null,
  };
  const [state, setState] = useState(initialScreen);

  const loadAudio = async (uri: string): Promise<boolean> => {
    console.log("Inside load audio");

    const { sound: newSound } = await Audio.Sound.createAsync(
      { uri },
      { shouldPlay: false }
    );

    setSound(newSound);
    const status = await newSound.getStatusAsync();

    if (status.isLoaded && status.durationMillis) {
      const dur = status.durationMillis;

      const mins = Math.floor(dur / 60000);
      const secs = Math.floor((dur % 60000) / 1000);

      setMinutes(mins);
      setSeconds(secs < 10 ? "0" + secs : secs.toString());

      if (dur < 1000) {
        console.log("recording duration before error: ", dur);
        await refresh();
        return false;
      }

      setDuration(dur);
      setDurationTotal((prev) => prev + dur);
      console.log("real duration: ", dur);
      return true;
    }

    return false;
  };

  // Added by Angelo: preview user recording in a cleaner audio card
  const playUserAudio = async () => {
    const status = await sound?.getStatusAsync();
    if (!status?.isLoaded) return;

    if (status.isPlaying) {
      await sound?.pauseAsync();
      setIsPlayingUser(false);
      return;
    }

    if (
      status.durationMillis != null &&
      status.positionMillis >= status.durationMillis
    ) {
      await sound?.replayAsync();
      setDisplayMinutes(0);
      setDisplaySeconds(0);
    }

    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }

    intervalRef.current = setInterval(() => {
      setDisplaySeconds((prev) => {
        if (prev === 59) {
          setDisplayMinutes((m) => m + 1);
          return 0;
        }
        return prev + 1;
      });
    }, 1000);

    await sound?.playAsync();

    sound?.setOnPlaybackStatusUpdate((playbackStatus) => {
      if (!playbackStatus.isLoaded || !playbackStatus.durationMillis) return;

      const p = playbackStatus.positionMillis / playbackStatus.durationMillis;
      setWaveFill(p);

      if (playbackStatus.isLoaded && playbackStatus.didJustFinish) {
        console.log("Finished");
        setIsPlayingUser(false);
        stopTimer();
      }
    });

    setIsPlayingUser(true);
  };

  const stopTimer = () => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
  };

  const pauseUserAudio = async () => {
    if (isPlayingUser) {
      await sound?.pauseAsync();
      stopTimer();
      setIsPlayingUser(false);
    }
  };

  // Plays reference audio
  const handlePlayAudio = async () => {
    if (isPlaying || !reference_audio_uri) return;
    setIsPlaying(true);

    const uri = `${API_URL}${reference_audio_uri}`;
    const { sound } = await Audio.Sound.createAsync({ uri });
    const status = await sound.getStatusAsync();

    sound.setOnPlaybackStatusUpdate((playbackStatus) => {
      if (playbackStatus.isLoaded && playbackStatus.didJustFinish) {
        setIsPlaying(false);
      }
    });

    if (status.isLoaded) {
      await sound.playAsync();
    }
  };

  const stopAssess = () => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
  };

  // Added by Angelo: reset screen state when user deletes their current attempt
  const refresh = async () => {
    await setAudioModeAsync({
      playsInSilentMode: true,
      allowsRecording: true,
      shouldRouteThroughEarpiece: false,
    });

    stopAssess();
    setSound(null);
    setWaveFill(0);
    setDuration(0);
    setUserAudioUri(null);
    setMinutes(0);
    setSeconds(null);
    setDisplayMinutes(0);
    setDisplaySeconds(0);
    setRecording(false);
    setCurrentWord(null);
    setWordStatus(words.map(() => "pending" as wordStatus));
    setIsPlaying(false);
    setIsPlayingUser(false);
    setState(initialScreen);
    setIsFinished(false);
    setDoneEvaluation(false);
    setAttemptId(0);
  };

  return (
    <>
      <View style={{ flex: 1 }}>
        <SafeAreaView style={styles.container} edges={[]}>
          <View style={styles.scrollFix}>
            <ScrollView
              style={styles.scroll}
              contentContainerStyle={styles.scrollContent}
              showsVerticalScrollIndicator={false}
            >
              {/* Added by Angelo: displayed passage text area */}
              <View style={styles.passage}>
                {words.map((word, i) => (
                  <Text
                    key={i}
                    style={[
                      styles.word,
                      wordStatus[i] === "active" && styles.wordActive,
                      wordStatus[i] === "correct" && styles.wordCorrect,
                      wordStatus[i] === "partial" && styles.wordPartial,
                      wordStatus[i] === "incorrect" && styles.wordIncorrect,
                    ]}
                  >
                    {word}
                  </Text>
                ))}
              </View>

              {isFinished && doneEvaluation && (
                <>
                  {/* Added by Angelo: result summary card */}
                  <View style={styles.resultBody}>
                    <Text style={styles.resultHead}>66%</Text>
                    <Text style={styles.resultText}>20 out of 30 words correct</Text>
                  </View>

                  {/* Added by Angelo: error breakdown card */}
                  <View style={styles.errorBreakdown}>
                    <Text style={styles.errorTitle}>Error Breakdown</Text>
                    <View style={styles.grid}>
                      <View style={[styles.stats, styles.correct]}>
                        <Text style={styles.label}>Correct</Text>
                        <Text style={styles.valueCorrect}>20</Text>
                      </View>

                      <View style={[styles.stats, styles.mispronounced]}>
                        <Text style={styles.label}>Mispronounced</Text>
                        <Text style={styles.valueRed}>7</Text>
                      </View>

                      <View style={[styles.stats, styles.skipped]}>
                        <Text style={styles.label}>Skipped</Text>
                        <Text style={styles.valueOrange}>2</Text>
                      </View>

                      <View style={[styles.stats, styles.timing]}>
                        <Text style={styles.label}>Timing</Text>
                        <Text style={styles.valueYellow}>1</Text>
                      </View>
                    </View>
                  </View>
                </>
              )}

              {isFinished && !doneEvaluation && (
                <>
                  {/* Added by Angelo: evaluating overlay while backend is still processing */}
                  <Modal transparent animationType="fade">
                    <BlurView intensity={40} style={styles.overlay}>
                      <View style={styles.evaluationView}>
                        <ActivityIndicator size="large" color={t.colors.primary} />
                        <Text style={{ marginTop: 15, fontSize: 16 }}>Evaluating...</Text>
                      </View>
                    </BlurView>
                  </Modal>
                </>
              )}
            </ScrollView>
          </View>
        </SafeAreaView>

        {isFinished && (
          <>
            {/* Added by Angelo: cleaner playback section so the audio preview looks like a real card */}
            <View style={[styles.footerAudioRow, { paddingTop: 10, paddingBottom: 10 }]}>
              <Pressable style={styles.deleteAudio} onPress={deleteAudioAlert}>
                <MaterialIcons name="delete-outline" size={18} color={t.colors.danger} />
              </Pressable>

              <View style={styles.audioCard}>
                <View style={styles.audioCardTop}>
                  {!isPlayingUser && (
                    <Pressable style={styles.playButton} onPress={playUserAudio}>
                      <MaterialIcons name="play-arrow" size={28} color="#fff" />
                    </Pressable>
                  )}

                  {isPlayingUser && (
                    <Pressable style={styles.playButton} onPress={pauseUserAudio}>
                      <MaterialIcons name="pause" size={28} color="#fff" />
                    </Pressable>
                  )}

                  <View style={styles.audioMeta}>
                    <Text style={styles.audioLabel}>Your Recording</Text>

                    <View style={styles.waveContainer}>
                      {[8, 14, 10, 18, 6, 16, 12, 9, 20, 7, 15, 11, 13, 6, 17, 8, 14, 10, 18, 6, 16, 12, 9, 20, 7, 15, 11, 13, 6, 17, 20, 7, 15, 11, 13, 6, 17].map(
                        (h, i, arr) => {
                          const threshold = (i + 1) / arr.length;
                          return (
                            <View
                              key={i}
                              style={[
                                styles.waveBar,
                                { height: h },
                                {
                                  backgroundColor:
                                    waveFill >= threshold ? "#065cdc" : "#507fc4",
                                },
                              ]}
                            />
                          );
                        }
                      )}
                    </View>
                  </View>
                </View>

                <View style={styles.audioBottomRow}>
                  <Text style={styles.audioHint}>
                    {isPlayingUser ? "Playing preview..." : "Tap play to preview"}
                  </Text>
                  <Text style={styles.audioTime}>
                    {displayMinutes}:{displaySeconds.toString().padStart(2, "0")} /{" "}
                    {minutes}:{seconds}
                  </Text>
                </View>
              </View>
            </View>

            {/* Added by Angelo: cleaned action row so the buttons line up better */}
            <View
              style={[
                styles.footerButtonsRow,
                { paddingBottom: insets.bottom + 10 },
              ]}
            >
              <Pressable
                style={[styles.tryAnother, styles.footerButtons]}
                onPress={handleTryAnother}
              >
                <Text style={styles.tryAnotherText}>Try Another Passage</Text>
              </Pressable>

              <Pressable
                style={[styles.endSession, styles.footerButtons]}
                onPress={handleEndSession}
              >
                <Text style={styles.endSessionText}>End Session</Text>
              </Pressable>
            </View>
          </>
        )}

        {!isFinished && (
          <View style={[styles.footer, { paddingTop: insets.bottom }]}>
            {/* Added by Angelo: reference audio button before recording starts */}
            {!isPlaying && (
              <Pressable
                style={styles.backButton}
                onPress={handlePlayAudio}
                disabled={isPlaying}
              >
                <Text style={styles.playAudio}>▶ Play Reference Audio</Text>
              </Pressable>
            )}

            {isPlaying && (
              <Pressable
                style={[styles.backButton, { width: 360 }]}
                onPress={handlePlayAudio}
                disabled={isPlaying}
              >
                <Text style={styles.playAudio}>Playing Reference Audio</Text>
              </Pressable>
            )}

            {/* Added by Angelo: main record / stop button */}
            <Pressable
              style={recording ? styles.stopRecordAudio : styles.recordAudio}
              onPress={handleRecord}
            >
              <Text style={styles.recordText}>
                {recording ? "■ Stop Recording" : "၊၊||၊ Record Your Voice"}
              </Text>
            </Pressable>
          </View>
        )}
      </View>
    </>
  );
}

function makeStyles(t: Theme) {
  return StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: t.colors.surface2,
      justifyContent: "flex-start",
      padding: 16,
    },
    overlay: {
      flex: 1,
      justifyContent: "center",
      alignItems: "center",
    },
    evaluationView: {
      backgroundColor: "white",
      alignItems: "center",
      padding: 40,
      borderRadius: 12,
      paddingVertical: 30,
      marginTop: 5,
    },
    scroll: {
      flex: 1,
    },
    scrollFix: {
      flex: 1,
    },
    scrollContent: {
      paddingBottom: 1,
    },

    // Added by Angelo: bottom action button styles
    tryAnother: {
      flex: 1,
      backgroundColor: t.colors.primary,
      borderRadius: 14,
      justifyContent: "center",
      alignItems: "center",
      paddingVertical: 16,
    },
    tryAnotherText: {
      color: "#fff",
      fontSize: 16,
      fontWeight: "800",
    },
    endSession: {
      flex: 1,
      backgroundColor: t.colors.textMuted,
      borderRadius: 14,
      justifyContent: "center",
      alignItems: "center",
      paddingVertical: 16,
    },
    endSessionText: {
      color: "#fff",
      fontSize: 16,
      fontWeight: "700",
    },
    footerButtons: {
      flex: 1,
    },

    // Added by Angelo: playback row / audio preview card
    footerAudioRow: {
      flexDirection: "row",
      alignItems: "center",
      paddingHorizontal: 12,
      backgroundColor: t.colors.surface,
      borderTopWidth: 1,
      borderTopColor: t.colors.border,
    },
    footerButtonsRow: {
      flexDirection: "row",
      gap: 12,
      paddingHorizontal: 12,
      paddingTop: 8,
      backgroundColor: t.colors.surface,
    },
    deleteAudio: {
      width: 52,
      height: 52,
      backgroundColor: "rgba(210,75,75,0.12)",
      borderRadius: 16,
      marginRight: 12,
      alignItems: "center",
      justifyContent: "center",
      borderWidth: 1,
      borderColor: "rgba(210,75,75,0.16)",
    },
    audioCard: {
      flex: 1,
      backgroundColor: t.colors.surface,
      borderWidth: 1,
      borderColor: t.colors.border,
      borderRadius: 16,
      paddingHorizontal: 14,
      paddingVertical: 12,
    },
    audioCardTop: {
      flexDirection: "row",
      alignItems: "center",
    },
    audioMeta: {
      flex: 1,
      marginLeft: 12,
    },
    audioLabel: {
      fontSize: 13,
      fontWeight: "700",
      color: t.colors.textMuted,
      marginBottom: 8,
    },
    audioBottomRow: {
      marginTop: 10,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
    },
    audioHint: {
      fontSize: 12,
      color: t.colors.textMuted,
      fontWeight: "600",
    },
    audioTime: {
      fontSize: 12,
      color: t.colors.primary,
      fontWeight: "800",
    },

    playButton: {
      width: 44,
      height: 44,
      borderRadius: 22,
      backgroundColor: t.colors.primary,
      justifyContent: "center",
      alignItems: "center",
    },
    waveContainer: {
      flexDirection: "row",
      alignItems: "flex-end",
      flexWrap: "nowrap",
      height: 24,
      overflow: "hidden",
    },
    waveBar: {
      width: 3,
      marginRight: 3,
      borderRadius: 999,
    },

    errorTitle: {
      fontSize: 18,
      fontWeight: "600",
      marginBottom: 6,
      color: t.colors.text,
    },
    errorBreakdown: {
      marginTop: 12,
      backgroundColor: t.colors.surface,
      padding: 16,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: t.colors.border,
    },
    grid: {
      flexDirection: "row",
      flexWrap: "wrap",
      justifyContent: "space-between",
      gap: 12,
    },
    stats: {
      width: "48%",
      borderRadius: 14,
      padding: 16,
    },
    label: {
      fontSize: 14,
      marginBottom: 6,
      color: t.colors.textMuted,
      fontWeight: "700",
    },
    correct: {
      backgroundColor: "rgba(46,125,50,0.12)",
    },
    mispronounced: {
      backgroundColor: "rgba(210,75,75,0.12)",
    },
    skipped: {
      backgroundColor: "rgba(216,107,0,0.12)",
    },
    timing: {
      backgroundColor: "rgba(176,137,0,0.14)",
    },
    resultBody: {
      marginTop: 12,
      flexDirection: "column",
      backgroundColor: t.colors.primary,
      borderRadius: 12,
      padding: 12,
      alignItems: "center",
    },
    valueCorrect: {
      fontSize: 22,
      fontWeight: "700",
      color: t.colors.success,
    },
    valueRed: {
      fontSize: 22,
      fontWeight: "700",
      color: t.colors.danger,
    },
    valueOrange: {
      fontSize: 22,
      fontWeight: "700",
      color: t.colors.warning,
    },
    valueYellow: {
      fontSize: 22,
      fontWeight: "700",
      color: t.colors.warning,
    },
    resultHead: {
      fontSize: 24,
      color: "#fff",
    },
    resultText: {
      color: "#fff",
      fontSize: 12,
      fontWeight: "700",
    },

    playAudio: {
      backgroundColor: t.colors.surface2,
      padding: 12,
      borderRadius: 12,
      paddingHorizontal: 70,
      marginBottom: 12,
      fontSize: 18,
      color: t.colors.primary,
      fontWeight: "800",
    },
    stopRecordAudio: {
      backgroundColor: t.colors.textMuted,
      padding: 12,
      paddingTop: 16,
      paddingBottom: 16,
      marginBottom: 4,
      borderRadius: 12,
      paddingHorizontal: 100,
      paddingVertical: 8,
    },
    wordActive: {
      backgroundColor: "rgba(176,137,0,0.20)",
    },
    wordCorrect: {
      backgroundColor: "rgba(46,125,50,0.18)",
    },
    wordPartial: {
      backgroundColor: "rgba(216,107,0,0.18)",
    },
    wordIncorrect: {
      backgroundColor: "rgba(210,75,75,0.18)",
    },
    recordText: {
      color: "#fff",
      fontSize: 17,
      fontWeight: "800",
    },
    recordAudio: {
      backgroundColor: t.colors.danger,
      paddingVertical: 8,
      marginBottom: 4,
      padding: 12,
      borderRadius: 12,
      paddingHorizontal: 84,
    },
    passage: {
      borderRadius: 12,
      flexDirection: "row",
      flexWrap: "wrap",
      backgroundColor: t.colors.surface,
      padding: 16,
      overflow: "hidden",
      borderWidth: 1,
      borderColor: t.colors.border,
    },
    word: {
      marginRight: 12,
      fontSize: 16,
      lineHeight: 30,
      borderRadius: 6,
      padding: 4,
      marginBottom: 8,
      color: t.colors.text,
    },
    header: {
      flexDirection: "row",
      alignItems: "center",
      paddingHorizontal: 16,
      paddingVertical: 12,
      backgroundColor: t.colors.surface,
      borderBottomWidth: 1,
      borderBottomColor: t.colors.border,
    },
    footer: {
      backgroundColor: t.colors.surface,
      paddingBottom: 20,
      flexDirection: "column",
      alignItems: "center",
      borderTopWidth: 1,
      borderTopColor: t.colors.border,
    },
    title: {
      flex: 1,
      textAlign: "center",
      fontSize: 16,
      fontWeight: "600",
      paddingHorizontal: 18,
      color: t.colors.text,
    },
    backButton: {
      paddingVertical: 8,
    },
    backButtonText: {
      fontSize: 16,
      color: t.colors.textMuted,
      fontWeight: "600",
    },
    headerTitle: {
      flex: 1,
      fontSize: 18,
      fontWeight: "700",
      color: t.colors.text,
      marginLeft: 12,
    },
    accuracyDisplay: {
      fontSize: 16,
      fontWeight: "700",
      color: t.colors.primary,
      paddingHorizontal: 12,
      paddingVertical: 6,
      backgroundColor: t.colors.surface2,
      borderRadius: 8,
    },
  });
}