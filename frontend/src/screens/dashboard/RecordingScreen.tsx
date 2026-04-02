// Entire page is implemented by Ariq Chowdhury
// Angelo cleanup: playback/footer area styling + some small request/layout fixes
// Angelo Updated: evaluate upload now uses shared axios api client and validates local audio before upload
// Angelo Fixed: preserve prior passages across Library <-> RecordingScreen <-> SessionDetails

import React, { useEffect, useMemo, useRef, useState, useCallback } from "react";
import { AppState, AppStateStatus, TouchableOpacity} from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { api } from "../../api";
import { View, Text, ScrollView, StyleSheet, Pressable, Animated, Modal, ActivityIndicator, Alert, Platform } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import { AuthStackParams, PracticeSession } from "../../navigation/types";
import { MaterialIcons } from "@expo/vector-icons";
import type { PassageAttempt } from "../../navigation/types";
import {
  useAudioRecorder,
  AudioModule,
  RecordingPresets,
  setAudioModeAsync,
} from "expo-audio";
import { Audio } from "expo-av";
import * as FileSystem from "expo-file-system/legacy";
import { getToken } from "../../utils/tokenStorage";
import { BlurView } from "expo-blur";
import { API_URL } from "../../api";
import { ACCESS_TOKEN } from "../../constants";
import type { Theme } from "../../theme/theme";
import { useTheme } from "../../theme/useTheme";
import { Ionicons } from "@expo/vector-icons";

type NavigationProp = NativeStackScreenProps<AuthStackParams, "RecordingScreen">;

type AttemptToken = {
  word: string;
  status: "correct" | "mispronounced" | "skipped" | "timing" | "added";
  word_index: number;
};

type WordResult = {
    word_index: number;
    status: "correct" | "mispronounced" | "skipped" | "timing" | "added";
}

type IncorrectWord = {
  word_index: number;
  word_text: string;
}


type RefWord = {
  word_text: string;
  word_index: number;
  offset: number;
  duration: number;
}
export default function RecordingScreen({ navigation, route }: NavigationProp) {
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

    // use state for finished user pronounication evaluation
  const initialPassages =
    route.params?.passages ?? route.params?.passageAttemptList ?? [];

  const [amtMispronounced, setAmtMispronounced] = useState(0);
  const [correctWordAmt, setCorrectWordAmt] = useState(0);
  const [timingWordAmt, setTimingWordAmt] = useState(0);
  const [skippedWordAmt, setSkippedWordAmt] = useState(0);
  const [addedWordAmt, setAddedWordAmt] = useState(0);
  const [totalWords, setTotalWords] = useState(0);
  const [attemptScore, setAttemptScore] = useState(0);
  const [attemptTokens, setAttemptTokens] = useState<AttemptToken[]>([]);
  const [doneEvaluation, setDoneEvaluation] = useState(false);

  let currentTimeout: NodeJS.Timeout | null = null;

  const [incWordList, setIncWordList] = useState<IncorrectWord[]>([]);
  const [refAudioList, setRefAudioList] = useState<RefWord[]>([]);

  const [avgScore, setAvgScore] = useState(0);
  const [passageAttemptList, setPassageAttemptList] =
    useState<PassageAttempt[]>(initialPassages);
  const [attemptid, setAttemptid] = useState(0);

  const refWordMapRef = useRef<Record<number, any>>({});


  useEffect(() => {
    const nextPassages =
      route.params?.passages ?? route.params?.passageAttemptList ?? [];
    setPassageAttemptList(nextPassages);
  }, [route.params?.passages, route.params?.passageAttemptList]);
    //score
  const [latestScore, setLatestScore] = useState<number[]>(
    route.params?.score ?? []
  );
    //total duration of session
  const [totalDuration, setDurationTotal] = useState(
    route.params?.durationMs ?? 0
  );

 //Avg score calculation
  useEffect(() => {
    if (latestScore.length === 0) {
      setAvgScore(0);
      return;
    }

    const total = latestScore.reduce((sum, num) => sum + num, 0);
    const average = total / latestScore.length;
    setAvgScore(average);
  }, [latestScore]);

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
  }, []);

  const t = useTheme();
  const styles = useMemo(() => makeStyles(t), [t]);

  const [sound, setSound] = useState<Audio.Sound | null>(null);
  const [duration, setDuration] = useState(0);
  const [minutes, setMinutes] = useState(0);
  const [seconds, setSeconds] = useState<string | null>(null);
  const [isPlayingUser, setIsPlayingUser] = useState(false);
  const [isPlayingWord, setIsPlayingWord] = useState(false);
  const [displaySeconds, setDisplaySeconds] = useState(0);
  const [displayMinutes, setDisplayMinutes] = useState(0);
  const [waveFill, setWaveFill] = useState(0);


  const audioRecorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const [userAudioUri, setUserAudioUri] = useState<string | null>(null);
  const insets = useSafeAreaInsets();
  const [recording, setRecording] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentWord, setCurrentWord] = useState<number | null>(null);
  const [progress, setProgress] = useState(0);
  const [jobStatus, setJobStatus] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(false);
  const refSoundRef = useRef<Audio.Sound | null>(null);
  


  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const [isFinished, setIsFinished] = useState(false);

  //added these to track when active timing starts for the session duration 
  const sessionActiveStartRef = useRef<number | null>(null);
  const durationSyncInFlightRef = useRef(false);

  const words = text.split(" ");
  type wordStatus = "correct" | "mispronounced" | "timing" | "skipped" | "added" | "pending";
  const [wordStatus, setWordStatus] = useState<wordStatus[]>(
    words.map(() => "pending")
  );

  //added sections pushDurationDelta through the use effects for session timer -Sarah
  const pushDurationDelta = useCallback(async (): Promise<number> => {
    if (durationSyncInFlightRef.current) return 0;
    if (!sessionId) return 0;
    if (sessionActiveStartRef.current == null) return 0;

    const now = Date.now();
    const delta = now - sessionActiveStartRef.current;

    //handling in case time is negative for some reason
    if (delta <= 0) {
      sessionActiveStartRef.current = now;
      return 0;
    }

    sessionActiveStartRef.current = null;
    durationSyncInFlightRef.current = true;

    try {
      await api.patch(`/sessions/${sessionId}/duration`, {
        delta_ms: delta,
      });

      //keep the local state in sync 
      setDurationTotal((prev) => prev + delta);
      return delta;
    } catch (err) {
      console.log("Failed to update session duration:", err);
      return 0;
    } finally {
      durationSyncInFlightRef.current = false;
    }
  }, [sessionId]);

  //start session duration timing when the recording screen is focused
  //push the latest time when the user leaves the screen
  const resumeSessionTimer = useCallback(() => {
  if (sessionActiveStartRef.current == null) {
    sessionActiveStartRef.current = Date.now();
  }
  }, []);

    useFocusEffect(
    useCallback(() => {
      resumeSessionTimer();

      return () => {
        pushDurationDelta();
      };
    }, [resumeSessionTimer, pushDurationDelta])
  );

  //pause session timing if the app becomes inactive and resume when it returns
  useEffect(() => {
    const sub = AppState.addEventListener("change", async (nextState: AppStateStatus) => {
      if (nextState === "active") {
        resumeSessionTimer();
      } else {
        await pushDurationDelta();
      }
    });

    return () => {
      sub.remove();
    };
  }, [resumeSessionTimer, pushDurationDelta]);

  const handleTryAnother = async () => {
    await pushDurationDelta();
    const attempt: PassageAttempt = {
      id: attemptid,
      title,
      languageTag: languageCode,
      scorePercent: attemptScore,
      accuracyPercent: attemptScore,
      wordsMatched: correctWordAmt,
      wordsTotal: totalWords,
      mispronounced: amtMispronounced,
      skipped: skippedWordAmt,
      added: addedWordAmt,
      timing: timingWordAmt,
      tokens: attemptTokens,
    };

    const nextScores = [...latestScore, attemptScore];
    const nextAvgScore =
      nextScores.length > 0
        ? Math.round(nextScores.reduce((sum, value) => sum + value, 0) / nextScores.length)
        : 0;

    navigation.navigate("Library", {
      sessionId: sessionId,
      durationMs: totalDuration,
      sessionDateLabel: dateLabel,
      passages: [...passageAttemptList, attempt],
      languageCode: languageCode,
      score: nextScores,
      avgScorePercent: nextAvgScore,
      passageCount,
    });
  };

  const handleEndSession = async () => {
    const delta = await pushDurationDelta(); //added -sarah
    const finalDuration = totalDuration + delta //added -sarah

    const attempt: PassageAttempt = {
      id: attemptid,
      title,
      languageTag: languageCode,
      scorePercent: attemptScore,
      accuracyPercent: attemptScore,
      wordsMatched: correctWordAmt,
      wordsTotal: totalWords,
      mispronounced: amtMispronounced,
      skipped: skippedWordAmt,
      added: addedWordAmt,
      timing: timingWordAmt,
      tokens: attemptTokens,
    };

    const finalPassages = [...passageAttemptList, attempt];
    const calculatedAvg =
      finalPassages.length > 0
        ? Math.round(
            finalPassages.reduce((sum, item) => sum + (item.scorePercent ?? 0), 0) /
              finalPassages.length
          )
        : 0;

    const session: PracticeSession = {
      id: sessionId,
      dateLabel,
      durationMin: finalDuration / (60 * 1000), //added -sarah
      passagesCount: finalPassages.length,
      avgScorePercent: calculatedAvg,
      languageTags: [languageCode],
      passages: finalPassages,
    };

    navigation.navigate("SessionDetails", { session });
  };
//Alert when user tries to delete their attempt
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

  //Highlight passage text based on evaluation
  const highlightPassage = (words: WordResult[]) => {
    const statuses: wordStatus[] = [];
    words.forEach((w: any) => {
        statuses[w.word_index] = w.status;
    });
    setWordStatus(statuses);
    return;
  }


  // evaluates user pronounciation
  // const errorEvaluation = async (uri: string) => {
  //   if (!API_URL) {
  //     Alert.alert("Config Error", "API URL is missing.");
  //     setDoneEvaluation(true);
  //     return false;
  //   }
  //   setProgress(0);
  //   setJobStatus({
  //       progress_percent: 0,
  //       message: "Starting...",
  //   });
  //   const token = await getToken(ACCESS_TOKEN);
  //   if (!token) {
  //     Alert.alert("Not logged in", "Please log in again.");
  //     setDoneEvaluation(true);
  //     return false;
  //   }

  //   try {
  //     console.log("inside evaluation");
  //     console.log("sending evaluate request now via FileSystem.uploadAsync...");
  //     console.log("upload uri:", uri);
  //     console.log("upload endpoint:", `${API_URL}/evaluate`);

  //     const response = await FileSystem.uploadAsync(`${API_URL}/evaluate`, uri, {
  //       httpMethod: "POST",
  //       uploadType: FileSystem.FileSystemUploadType.MULTIPART,
  //       fieldName: "audio",
  //       mimeType: "audio/mp4",
  //       headers: {
  //         Authorization: `Bearer ${token}`,
  //         Accept: "application/json",
  //       },
  //       parameters: {
  //         language_code: String(languageCode),
  //         passage_text: String(text),
  //         session_id: String(sessionId),
  //         reference_passage_id: String(reference_passage_id),
  //       },
  //     });

  //     console.log("upload finished");
  //     console.log("response status:", response.status);
  //     console.log("response headers:", response.headers);
  //     console.log("response body raw:", response.body);

  //     let data: any = null;
  //     try {
  //       data = response.body ? JSON.parse(response.body) : null;
  //       console.log("response body parsed:", data);
  //     } catch (parseErr) {
  //       console.log("json parse error:", parseErr);
  //       Alert.alert(
  //         "Recording Error",
  //         "Server responded, but response was not valid JSON."
  //       );
  //       setDoneEvaluation(true);
  //       return false;
  //     }

  //     if (response.status < 200 || response.status >= 300) {
  //       const msg =
  //         data?.detail ||
  //         response.body ||
  //         `Evaluation failed with status ${response.status}`;

  //       console.log("evaluate failed parsed:", msg);
  //       Alert.alert(
  //         "Recording Error",
  //         typeof msg === "string" ? msg : JSON.stringify(msg)
  //       );
  //       setDoneEvaluation(true);
  //       return false;
  //     }

  //       const jobId = data?.job_id;

  //       if (!jobId) {
  //           Alert.alert("Recording Error", "Backend did not return job id.");
  //           setDoneEvaluation(true);
  //           return false;
  //       }

  //       console.log("jobId:", jobId);

  //       let progress = 0;

  //       while (progress < 100) {
  //           await new Promise(r => setTimeout(r, 1000));

  //           const statusRes = await fetch(`${API_URL}/job/${jobId}`, {
  //               headers: {
  //               Authorization: `Bearer ${token}`,
  //               },
  //           }); 
            

  //           const statusData = await statusRes.json();

  //           progress = statusData?.progress ?? 0;
  //           let msg = "Evaluating...";

  //           if (progress < 25) {
  //               msg = "Preprocessing audio...";
  //           }
  //           else if (progress < 50) {
  //               msg = "Aligning speech...";
  //           }
  //           else if (progress < 75) {
  //               msg = "Extracting pronunciation features...";
  //           }
  //           else if (progress < 95) {
  //               msg = "Scoring pronunciation...";
  //           }
  //           else {
  //               msg = "Finalizing results...";
  //           }
            
  //           setJobStatus({
  //               progress_percent: progress,
  //               message: msg,
  //           })
  //           setProgress(progress);
        
  //       }
  //       try {
  //         const resultRes = await fetch(`${API_URL}/result/${jobId}`, {
  //             headers: {
  //               Authorization: `Bearer ${token}`,
  //             },
  //           });
            
  //           const resultData = await resultRes.json();
  //           const scoreData = resultData?.final_score;
            
  //           console.log("scoreData:", scoreData);
          
          
  //         if (!scoreData) {
  //           Alert.alert("Recording Error", "Preprocessing and Alignment Error");
  //           setDoneEvaluation(true);
  //           refresh();
  //           return false;
  //       }

  //         setAttemptid(scoreData.attempt_id);
  //         setCorrectWordAmt(scoreData.correct_words ?? 0);
  //         setTimingWordAmt(scoreData.timing_words ?? 0);
  //         setSkippedWordAmt(scoreData.skipped_words ?? 0);
  //         setAddedWordAmt(scoreData.added_words ?? 0);
  //         setAmtMispronounced(scoreData.mispronounced_words ?? 0);
  //         setAttemptScore(Math.floor(scoreData.overall_accuracy ?? 0));
  //         setTotalWords(scoreData.total_words ?? 0);
  //         setIsLoading(false);

  //         const nextTokens: AttemptToken[] = Array.isArray(scoreData.words)
  //           ? scoreData.words.map((item: any) => ({
  //               word: item?.word_text ?? "",
  //               status: item?.status ?? "correct",
  //             }))
  //           : [];
          
  //         highlightPassage(scoreData.words);
  //         setAttemptTokens(nextTokens);
  //         setDoneEvaluation(true);
  //         return true;
  //       } catch (alignmentErr) {
  //         console.log("Alignment Error: ", alignmentErr);
  //         Alert.alert(
  //           "Recording Error",
  //           "Speech is not alignable with passage text, please try again."
  //         );
  //       }
  //   } catch (err: any) {
  //     console.log("evaluate upload failed full error:", err);
  //     console.log("evaluate upload failed message:", err?.message);
  //     console.log("evaluate upload failed code:", err?.code);
  //     console.log("evaluate upload failed stack:", err?.stack);

  //     Alert.alert("Recording Error", err?.message || "Unknown upload error");
  //     setDoneEvaluation(true);
  //     return false;
  //   }
  // };

  const handlePlayWordAudio = async (word_index: number) => {
    if (currentTimeout) {
      clearTimeout(currentTimeout);
      currentTimeout = null;
    }

    setIsPlayingWord(false);
    if (!reference_audio_uri) {
      console.log("No ref audio: ", !reference_audio_uri);
      return;
    }
    
    try{
      console.log("Handle single word play called: ", word_index);
      const word = refWordMapRef.current[word_index];
      console.log("Duration before div: ", word.duration);
      console.log("Offset before div: ", word.offset);

      const uri = `${API_URL}${reference_audio_uri}`;
      console.log("LOOKUP:", refWordMapRef.current[word_index]);

      const { sound } = await Audio.Sound.createAsync({ uri }, {shouldPlay: false});
      const status = await sound.getStatusAsync();
      if (!status.isLoaded || !status.durationMillis) {
        console.log("STATUS ISSUE ");
        return;
      }
      const offset = word.offset / 10000;
      const duration = word.duration / 10000;

      let startBuff;
      let cutoff;
      if (duration < 150) {
        startBuff = 60;
        cutoff = 0;
      } else if (duration < 300) {
        startBuff = 15;
        cutoff = 20;
      } else {
        startBuff = 40;
        cutoff = 80;
      }

      const start = Math.min(
        Math.max(offset - startBuff, 0),
        status.durationMillis - 50
      );
      const play = Math.min(
        Math.max(duration + startBuff - cutoff, 230),
        status.durationMillis - start
      );

      const word_text = word.word_text;
      console.log("REF WORD: ", offset, " ", duration, " ", word_text);
      
      setIsPlayingWord(true);

      if (status.isPlaying) {
        await sound.pauseAsync();
      }
      await new Promise(res => setTimeout(res, 50));

      await sound.setPositionAsync(start);
      await sound.playAsync();

      currentTimeout = setTimeout(async () => {
        const status = await sound.getStatusAsync();
        if (status.isLoaded && status.isPlaying) {
          await sound.pauseAsync();
        }
        await sound.unloadAsync();
        currentTimeout = null;
        setIsPlayingWord(false);
        
      }, play);
    } catch (error) {
      console.log("ERROR IN PLAYBACK WORD: ", error);
    }
  };

  const azureEvaluation = async (uri: string) => {
    if (!API_URL) {
      Alert.alert("Config Error", "API URL is missing.");
      setDoneEvaluation(true);
      return false;
    }
    const formData = new FormData();
    setDoneEvaluation(false);
    formData.append("file", {
      uri,
      name: "audio.wav",
      type: "audio/wav",
    } as any);

    const token = await getToken(ACCESS_TOKEN);
    if (!token) {
      Alert.alert("Not logged in", "Please log in again.");
      setDoneEvaluation(true);
      return false;
    }
    const response = await FileSystem.uploadAsync(`${API_URL}/new_evaluation`, uri, {
      httpMethod: "POST",
      uploadType: FileSystem.FileSystemUploadType.MULTIPART,
      fieldName: "audio_file",
      mimeType: "audio/wav",
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/json",
      },
      parameters: {
        language_code: String(languageCode),
        passage_text: String(text),
        session_id: String(sessionId),
        reference_passage_id: String(reference_passage_id),
      },
    });

    console.log("upload finished");
    console.log("response status:", response.status);
    console.log("response headers:", response.headers);
    console.log("response body raw:", response.body);

    let data: any = null;
    try {
      data = response.body ? JSON.parse(response.body) : null;
      console.log("response body parsed:", data);
      console.log("\n\n\nWORD INDEX AND DATA: ", data.words);
      console.log("\n\nREF WORDS: ", data.ref_audio_words);
      const incorrectWords = []
      const refWordInfo = []
      for (let i = 0; i < data.words.length; i++) {
        if (data.words[i]['status'] == 'mispronounced' || data.words[i]['status'] == 'timing') {
          incorrectWords.push({
            "word_index": data.words[i].word_index,
            "word_text": data.words[i].word_text
          });
          refWordInfo.push({
            "word_index": data.ref_audio_words[i].index,
            "duration": data.ref_audio_words[i].duration,
            "offset": data.ref_audio_words[i].offset,
            "word_text": data.ref_audio_words[i].word,
          })
        }
      }
      refWordMapRef.current = Object.fromEntries(
        data.ref_audio_words.map((w: any) => [
          w.index,
          {
            duration: w.duration,
            offset: w.offset,
            word_text: w.word,
          },
        ])
      );
      setIncWordList(incorrectWords);
      
      
      
    } catch (parseErr) {
      console.log("json parse error:", parseErr);
      Alert.alert(
        "Recording Error",
        "Server responded, but response was not valid JSON."
      );
      setDoneEvaluation(true);
      return false;
    }

    if (response.status < 200 || response.status >= 300) {
      const msg =
      data?.detail ||
      response.body ||
      `Evaluation failed with status ${response.status}`;

      console.log("evaluate failed parsed:", msg);
      Alert.alert(
        "Recording Error",
        typeof msg === "string" ? msg : JSON.stringify(msg)
      );
      setDoneEvaluation(true);
      return false;
    }
    // Ariq's original implementation with restructuring for functionality for Azure by Angelo
    const scoreData = data;

    if (!scoreData || scoreData.error) {
      Alert.alert(
        "Recording Error",
        scoreData?.error || "Evaluation returned no usable results."
      );
      setDoneEvaluation(true);
      return false;
    }

    setAttemptid(Number(scoreData.attempt_id ?? 0));
    setCorrectWordAmt(Number(scoreData.correct_words ?? 0));
    setTimingWordAmt(Number(scoreData.timing_words ?? scoreData.timing_amt ?? 0));
    setSkippedWordAmt(Number(scoreData.skipped_words ?? scoreData.skipped_amt ?? 0));
    setAddedWordAmt(Number(scoreData.added_words ?? scoreData.added_amt ?? 0));
    setAmtMispronounced(
      Number(scoreData.mispronounced_words ?? scoreData.mispronounced_amt ?? 0)
    );
    setAttemptScore(Math.floor(Number(scoreData.overall_accuracy ?? 0)));
    setTotalWords(Number(scoreData.total_words ?? words.length));
    setIsLoading(false);

    const nextWordResults: WordResult[] = Array.isArray(scoreData.words)
      ? scoreData.words.map((item: any, index: number) => ({
          word_index: Number(item?.word_index ?? index),
          status: item?.status ?? "correct",
        }))
      : words.map((_, index) => ({
          word_index: index,
          status: "correct",
        }));

    const tokenSource = Array.isArray(scoreData.display_words)
      ? scoreData.display_words
      : Array.isArray(scoreData.words)
      ? scoreData.words
      : null;

      let realIndex = 0;

      const nextTokens: AttemptToken[] = tokenSource
        ? tokenSource.map((item: any) => {
            if (item?.status === "added") {
              return {
                word: item?.word_text ?? item?.word ?? "",
                status: "added",
                word_index: null,
              };
            }

            const token = {
              word: item?.word_text ?? item?.word ?? "",
              status: item?.status ?? "correct",
              word_index: realIndex,
            };

            realIndex++;

            return token;
          })
        : words.map((word, i) => ({
            word,
            status: "correct",
            word_index: i,
          }));
      // console.log("---- NEXT TOKENS ----");
      // (nextTokens as any[]).forEach((t: any, i: number) => {
      //   console.log(
      //     `[i=${i}] word="${t.word}" | status=${t.status} | word_index=${t.word_index}`
      //   );
      // });
      
      // console.log("---- SCORE WORDS ----");
      // (scoreData.words as any[]).forEach((w: any, i: number) => {
      //   console.log(
      //     `[i=${i}] word="${w.word_text}" | word_index=${w.word_index}`
      //   );
      //   });
     

    highlightPassage(nextWordResults);
    setAttemptTokens(nextTokens);
    setDoneEvaluation(true);
    return true;
    
    
    
  
    // const response = await fetch(`http://${API_URL}/audio_stream`, {
    //   method: "POST",
    //   body: formData,
    //   headers: {
    //     "Content-Type": "multipart/form-data",
    //   },
    // });
  

  };

  // Lets user record their attempt
  const handleRecord = async () => {
    if (recording) {
      console.log("1. stopping recording...");
      setRecording(false);
      stopAssess();
      await setAudioModeAsync({
        playsInSilentMode: true,
        allowsRecording: false,
        shouldRouteThroughEarpiece: false,
      });

      await audioRecorder.stop();
      console.log("2. recorder stopped");

      const uri = audioRecorder.uri;
      console.log("3. recorder uri:", uri);

      if (!uri) {
        console.log("4. uri missing, aborting");
        return;
      }

      console.log("5. validating/loading local audio first...");
      const valid = await loadAudio(uri);
      console.log("6. loadAudio valid before upload:", valid);

      if (!valid) {
        console.log("7. loadAudio returned false before upload");
        Alert.alert("Recording Error", "Recording too short.");
        refresh();
        return;
      }

      setUserAudioUri(uri);
      setIsFinished(true);
      setDoneEvaluation(false);
      setCurrentWord(null);

      // console.log("8. calling errorEvaluation...");
      // const success = await errorEvaluation(uri);
      console.log("AZURE Assessment...");
      const success = await azureEvaluation(uri);
      console.log("9. azureEvaluation finished", success);
      // console.log("9. errorEvaluation finished", success);
    } else {
        await setAudioModeAsync({
            allowsRecording: true,
            playsInSilentMode: true,
            shouldRouteThroughEarpiece: false,
        });
      await audioRecorder.prepareToRecordAsync();
      setRecording(true);
      audioRecorder.record();
    }
  };


    //request recording permission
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

  // loads user audio
  const loadAudio = async (uri: string): Promise<boolean> => {
    console.log("Inside load audio");

    await setAudioModeAsync({
      playsInSilentMode: true,
      allowsRecording: false,
      shouldRouteThroughEarpiece: false,
    });

    if (sound) {
      try {
        await sound.unloadAsync();
      } catch {}
      setSound(null);
    }

    const { sound: newSound } = await Audio.Sound.createAsync(
      { uri },
      { shouldPlay: false }
    );

    setSound(newSound);
    const status = await newSound.getStatusAsync();

    if (status.isLoaded && status.durationMillis) {
      const audioDuration = status.durationMillis;

      const minutes = Math.floor(audioDuration / 60000);
      const seconds = Math.floor((audioDuration % 60000) / 1000);
      setMinutes(minutes);
      setSeconds(seconds < 10 ? "0" + seconds : seconds.toString());

      if (audioDuration < 1000) {
        console.log("recording duration before error: ", audioDuration);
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
        setIsPlayingWord(false);
        setState(initialScreen);
        setIsFinished(false);
        setDoneEvaluation(false);
        setAttemptTokens([]);
        setAddedWordAmt(0);
        setSkippedWordAmt(0);
        setTimingWordAmt(0);
        setAmtMispronounced(0);
        setCorrectWordAmt(0);
        setTotalWords(0);
        setAttemptScore(0);
        return false;
      }

      setDuration(audioDuration);
      //setDurationTotal((prev) => prev + audioDuration);  commented out summed recording length in case it conflicts with session duration -sarah
      console.log("real duration: ", audioDuration);
      return true;
    }

    return false;
  };
  //plays user audio
  const playUserAudio = async () => {
    setIsPlayingUser(true);
    const status = await sound?.getStatusAsync();
    if (!status?.isLoaded) return;

    if (status.isPlaying) {
      await sound?.pauseAsync();
      setIsPlayingUser(false);
    } else {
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

      sound?.setOnPlaybackStatusUpdate((status) => {
        if (!status.isLoaded || !status.durationMillis) return;
        const p = status.positionMillis / status.durationMillis;
        setWaveFill(p);
        if (status.isLoaded && status.didJustFinish) {
          console.log("Finished");
          setIsPlayingUser(false);
          stopTimer();
        }
      });

      setIsPlayingUser(true);
    }
  };
  // stops playback timer when listening to user audio
  const stopTimer = () => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
  };    

  // allows user to pause user audio playback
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
    sound.setOnPlaybackStatusUpdate((status) => {
      if (status.isLoaded && status.didJustFinish) {
        setIsPlaying(false);
      }
    });

    await sound.playAsync();
  };

    // Termination of assessing words
    const stopAssess = () => {
        if (intervalRef.current) {
            clearInterval(intervalRef.current);
            intervalRef.current = null;
        }
    }

    // Screen state when this screen is first loaded in
    const initialScreen = {
        recording: false,
        audioUri: null,
        transcript: "",
        score: null,
    };
    const [state, setState] = useState(initialScreen);

  // Refresh function, activated when a user deletes their attempt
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
    setIsPlayingWord(false);
    setState(initialScreen);
    setIsFinished(false);
    setDoneEvaluation(false);
    setAttemptTokens([]);
    setAddedWordAmt(0);
    setSkippedWordAmt(0);
    setTimingWordAmt(0);
    setAmtMispronounced(0);
    setCorrectWordAmt(0);
    setProgress(0);
    setTotalWords(0);
    setAttemptScore(0);
  };

  return (
    <>
      <View style={{ flex: 1 }}>
        <SafeAreaView style={styles.container} edges={[]}>
          <View style={styles.scrollFix}>
            <ScrollView
              style={styles.scroll}
              /*contentContainerStyle={styles.scrollContent}*/
              contentContainerStyle={[
                styles.scrollContent,
                { paddingBottom: isFinished ? 300 + insets.bottom : 160 + insets.bottom },
                ]}
              showsVerticalScrollIndicator={false}
            >
            {/* Error mapping for each word in passage as user reads it */}
                { doneEvaluation && (
                    <View style={styles.passage}>
                    {attemptTokens.map((token, i) => (
                      <Text
                        key={i}
                        style={[
                          styles.word,
                          token.status === "mispronounced" && styles.mispronounced,
                          token.status === "correct" && styles.wordCorrect,
                          token.status === "skipped" && styles.skipped,
                          token.status === "added" && styles.added,
                          token.status === "timing" && styles.timing,
                        ]}
                      >
                        {(token.status === "mispronounced" || token.status === "timing") && (
                          <>
                          
                          <Ionicons
                            name="volume-medium"
                            size={15}
                            color="black"
                            onPress={() => handlePlayWordAudio(token.word_index)}
                          />
                          {" "}
                          </>
                        )}
                        {token.word}
                      </Text>
                    ))}
                  </View>
                )}
                {!doneEvaluation && (
                    <View style={styles.passage}>
                    {words.map((word, i) => (
                      <Text
                        key={i}
                        style={[
                          styles.word,
                          wordStatus[i] === "mispronounced" && styles.mispronounced,
                          wordStatus[i] === "correct" && styles.wordCorrect,
                          wordStatus[i] === "skipped" && styles.skipped,
                          wordStatus[i] === "added" && styles.added,
                          wordStatus[i] === "timing" && styles.timing,
                        ]}
                      >
                        {word}
                      </Text>
                    ))}
                  </View>
                )}
              

              {isFinished && doneEvaluation && (
                <>
                  <View style={styles.resultBody}>
                    <Text style={styles.resultHead}>{attemptScore}%</Text>
                    <Text style={styles.resultText}>
                      {correctWordAmt} out of {totalWords} words correct
                    </Text>
                  </View>

                  <View style={styles.errorBreakdown}>
                    <Text style={styles.errorTitle}>Error Breakdown</Text>
                    <View style={styles.grid}>
                      <View style={[styles.stats, styles.mispronounced]}>
                        <Text style={styles.label}>Mispronounced</Text>
                        <Text style={styles.valueRed}>{amtMispronounced}</Text>
                      </View>

                      <View style={[styles.stats, styles.skipped]}>
                        <Text style={styles.label}>Skipped</Text>
                        <Text style={styles.valueOrange}>{skippedWordAmt}</Text>
                      </View>

                      <View style={[styles.stats, styles.timing]}>
                        <Text style={styles.label}>Timing</Text>
                        <Text style={styles.valueYellow}>{timingWordAmt}</Text>
                      </View>

                      <View style={[styles.stats, styles.added]}>
                        <Text style={styles.label}>Added</Text>
                        <Text style={styles.valuePurple}>{addedWordAmt}</Text>
                      </View>
                    </View>
                  </View>
                </>
              )}

              {isFinished && !doneEvaluation && (
                <Modal visible={!doneEvaluation} transparent animationType="fade">
                    <View style={styles.loadingOverlay}>
                        <View style={styles.loadingCard}>
                        <Text style={styles.loadingTitle}>Evaluating</Text>

                        <Text style={styles.loadingStage}>
                            {jobStatus?.message || "Processing..."}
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
              )}
            </ScrollView>
          </View>
        </SafeAreaView>

        {isFinished && (
          <>
            <View style={[styles.footerRow1, { paddingTop: insets.bottom }]}>
              <Pressable style={styles.deleteAudio} onPress={deleteAudioAlert}>
                <MaterialIcons name="delete" size={16} color={t.colors.danger} />
              </Pressable>

              <View style={styles.waveForm}>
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

                <View style={styles.waveContainer}>
                  {[
                    8, 14, 10, 18, 6, 16, 12, 9, 20, 7, 15, 11, 13, 6, 17, 8, 14,
                    10, 18, 6, 16, 12, 9, 20, 7, 15, 11, 13, 6, 17, 20, 7, 15, 11,
                    13, 6, 17,
                  ].map((h, i, arr) => {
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
                  })}
                </View>
              </View>

              <Text style={styles.audioTime}>
                {displayMinutes}:{displaySeconds.toString().padStart(2, "0")} /{" "}
                {minutes}:{seconds}
              </Text>
            </View>

            <View style={[styles.footerRow, { paddingTop: insets.bottom }]}>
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


// Stlying
function makeStyles(t: Theme) {
  return StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: t.colors.surface2,
      justifyContent: "flex-start",
      padding: 16,
    },
    audioCard: {
      flex: 1,
      backgroundColor: t.colors.surface,
      borderWidth: 1,
      borderColor: t.colors.border,
      borderRadius: 16,
      paddingHorizontal: 10,
      paddingVertical: 6,
      marginBottom: -10,
    },
    audioCardTop: {
      flexDirection: "row",
      alignItems: "center",
      width: "100%",
    },
    audioMeta: {
      flex: 1,
    },
    audioLabel: {
      fontSize: 13,
      fontWeight: "700",
      color: t.colors.textMuted,
    },
    audioBottomRow: {
      marginTop: -28,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
    },
    audioHint: {
      fontSize: 12,
      color: t.colors.textMuted,
      fontWeight: "600",
    },
    footerButtonsRow: {
      flexDirection: "row",
      gap: 12,
      paddingHorizontal: 12,
      paddingTop: 8,
      backgroundColor: t.colors.surface,
    },
    footerAudioRow: {
      flexDirection: "row",
      alignItems: "center",
      paddingHorizontal: 12,
      backgroundColor: t.colors.surface,
      borderTopWidth: 1,
      borderTopColor: t.colors.border,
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
      flexGrow: 1,
    },
    tryAnother: {
      paddingVertical: 18,
      flex: 1,
      justifyContent: "center",
      alignItems: "center",
    },
    deleteAudio: {
      width: 47,
      height: 47,
      backgroundColor: "rgba(210,75,75,0.12)",
      borderRadius: 16,
      marginRight: 12,
      padding: 4,
      alignItems: "center",
      justifyContent: "center",
    },
    waveForm: {
      flex: 1,
      flexDirection: "row",
      alignItems: "center",
      paddingVertical: 10,
      paddingHorizontal: 10,
      paddingRight: Platform.OS === "ios" ? 10 : 40,
      marginRight: Platform.OS === "ios" ? 10 : 12, 
      paddingLeft: 6,
      borderRadius: 12,
      backgroundColor: t.colors.surface,
      borderWidth: 1,
      borderColor: t.colors.border,
      height: 48,
    },
    audioTime: {
      marginTop: 50,
      marginRight: Platform.OS === "ios" ? 220 : 260,
      fontSize: 10,
      color: t.colors.primary,
    },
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
    playButton: {
      width: 34,
      height: 34,
      borderRadius: 22,
      backgroundColor: t.colors.primary,
      justifyContent: "center",
      alignItems: "center",
    },
    waveContainer: {
      flexDirection: "row",
      alignItems: "flex-end",
      flex: 1,
      marginLeft: 18,
    },
    waveBar: {
      width: 3,
      backgroundColor: t.colors.primary,
      marginHorizontal: 2,
      borderRadius: 2,
    },
    playUserAudio: {
      width: "80%",
      paddingHorizontal: 6,
    },
    tryAnotherText: {
      backgroundColor: t.colors.primary,
      padding: 16,
      borderRadius: 12,
      color: "#fff",
    },
    endSession: {
      backgroundColor: t.colors.textMuted,
      marginRight: 8,
      marginTop: 17,
      marginBottom: 17,
      borderRadius: 12,
      justifyContent: "center",
      alignItems: "center",
      flex: 1,
    },
    endSessionText: {
      color: "#fff",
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
    added: {
      backgroundColor: "rgba(106,61,255,0.12)",
    },
    footerButtons: {
      width: "48%",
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
    valuePurple: {
      fontSize: 22,
      fontWeight: "700",
      color: "#6A3DFF",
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
    footerRow1: {
      flexDirection: "row",
      alignItems: "center",
      paddingLeft: 12,
      marginBottom: -20,
      marginTop: Platform.OS === "ios" ? -30 : -20,
    },
    footerRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      marginBottom: 30,
      paddingLeft: 12,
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