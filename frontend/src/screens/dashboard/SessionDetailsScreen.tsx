// SessionDetailsScreen.tsx
// Session Details screen by Angelo
// Added by Angelo: avoid re-fetching when Dashboard already passed full session details
// Added by Angelo: keep merge guard so sparse payload never overwrites rich in-memory data

import React, { useMemo, useState } from "react";
import {
  View,
  Text,
  Pressable,
  ScrollView,
  BackHandler,
  ActivityIndicator,
  AppState,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import { Ionicons } from "@expo/vector-icons";
import * as SecureStore from "expo-secure-store";

import { loadSessionUI, saveSessionUI } from "../../state/sessionUIStore";
import { ACCESS_TOKEN } from "../../constants";
import { api, API_URL } from "../../api";

// Navigation types
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type {
  AuthStackParams,
  PassageAttempt,
  WordStatus,
  UIState,
  PracticeSession,
} from "../../navigation/types";

import type { Theme } from "../../theme/theme";
import { useTheme } from "../../theme/useTheme";
import { makeSessionDetailsStyles } from "../../styles/sessionDetailsStyles";

type Props = NativeStackScreenProps<AuthStackParams, "SessionDetails">;

export default function SessionDetailsScreen({ route, navigation }: Props) {
  const t = useTheme();
  const styles = useMemo(() => makeSessionDetailsStyles(t), [t]);

  // Added by Angelo: screen can open with either a full session or only a sessionId
  const routeSession = route.params?.session ?? null;
  const routeUI = route.params?.uiState;
  const sessionId = route.params?.sessionId ?? routeSession?.id ?? 0;

  // Added by Angelo: normalize route session once so we can safely inspect it
  const normalizedRouteSession = routeSession ? normalizeSession(routeSession) : null;
  const routeSessionHasDetails = hasRealPassageDetails(normalizedRouteSession);

  // Added by Angelo: start with whatever we already have from navigation so screen renders immediately
  const [sessionData, setSessionData] = useState<PracticeSession | null>(
    normalizedRouteSession
  );
  const [isLoadingSession, setIsLoadingSession] = useState(false);

  // Added by Angelo: restore remembered expand/collapse state per session
  const uiSessionId = sessionData?.id ?? sessionId;
  const initialUI =
    routeUI ??
    (uiSessionId > 0
      ? loadSessionUI(uiSessionId)
      : { expandedById: {}, showTextById: {} });

  const [expandedById, setExpandedById] = useState<Record<number, boolean>>(
    initialUI.expandedById
  );
  const [showTextById, setShowTextById] = useState<Record<number, boolean>>(
    initialUI.showTextById
  );

  // Added by Angelo: custom back action always returns to Dashboard for this screen
  const goToDashboard = React.useCallback(() => {
    navigation.reset({
      index: 0,
      routes: [{ name: "Dashboard" }],
    });
  }, [navigation]);

  // Added by Angelo: reload saved expand/collapse UI when revisiting the screen
  useFocusEffect(
    React.useCallback(() => {
      const currentId = sessionData?.id ?? sessionId;
      if (!currentId) return;

      const cached = loadSessionUI(currentId);
      setExpandedById(cached.expandedById);
      setShowTextById(cached.showTextById);
    }, [sessionData?.id, sessionId])
  );

  // Added by Angelo: hardware back button should behave like the header back button
  useFocusEffect(
    React.useCallback(() => {
      const onBackPress = () => {
        goToDashboard();
        return true;
      };

      const sub = BackHandler.addEventListener("hardwareBackPress", onBackPress);
      return () => sub.remove();
    }, [goToDashboard])
  );

  // Added by Angelo: only fetch from backend when this screen does NOT already have real details.
  // This avoids the 405 spam and also prevents rich dashboard data from being overwritten.
  useFocusEffect(
    React.useCallback(() => {
      let active = true;

      const loadFullSession = async () => {
        if (!sessionId) return;

        // Added by Angelo: if Dashboard already passed full passage details, keep them and skip fetch
        if (routeSessionHasDetails) {
          setSessionData(normalizedRouteSession);
          return;
        }

        try {
          setIsLoadingSession(true);

          const token = await SecureStore.getItemAsync(ACCESS_TOKEN);
          if (!token) return;

          const res = await api.get(`/sessions/${sessionId}`, {
            headers: { Authorization: `Bearer ${token}` },
          });

          const payload = res.data;
          if (!active || !payload) return;

          const normalizedIncoming = normalizeSession(payload);

          // Added by Angelo: if we already have richer in-memory data,
          // do NOT let a sparse backend payload wipe out passage details
          setSessionData((prev) => {
            const previous = prev ? normalizeSession(prev) : null;

            if (
              previous &&
              hasRealPassageDetails(previous) &&
              !hasRealPassageDetails(normalizedIncoming)
            ) {
              return previous;
            }

            return normalizedIncoming;
          });
        } catch (err) {
          console.log("Failed to load full session details:", err);
        } finally {
          if (active) {
            setIsLoadingSession(false);
          }
        }
      };

      loadFullSession();

      return () => {
        active = false;
      };
    }, [sessionId, routeSessionHasDetails])
  );

  // Added by Angelo: save UI expand/show-text state both in React state and local store
  const commitUI = (next: UIState) => {
    setExpandedById(next.expandedById);
    setShowTextById(next.showTextById);

    const currentId = sessionData?.id ?? sessionId;
    if (currentId) {
      saveSessionUI(currentId, next);
    }
  };

  const session = sessionData;
  const passages = session?.passages ?? [];

  // Added by Angelo: durationMin is already in MINUTES from backend, not milliseconds
  const durationMinWhole = Math.max(0, Math.floor(session?.durationMin ?? 0));
  const durationSecWhole = Math.max(
    0,
    Math.round(((session?.durationMin ?? 0) - durationMinWhole) * 60)
  );
  const useMin = durationMinWhole > 0;
  let durationText;
  if (durationMinWhole >= 60) {
    const hr = Math.floor(durationMinWhole / 60);
    const min = durationMinWhole % 60;
    durationText = min > 0 ? `${hr} hr ${min} min` : `${hr} hr`;
  } else if (useMin) {
    durationText = `${durationMinWhole} min${
      durationSecWhole > 0 ? ` ${durationSecWhole} sec` : ""
    }`;
  } else {
    durationText = `${durationSecWhole} sec`;
  }
  

  const sessionLanguage =
    session?.languageTags?.[0] ?? session?.passages?.[0]?.languageTag ?? "EN";

  const sessionScores = useMemo(
    () => passages.map((p) => p.scorePercent ?? 0),
    [passages]
  );

  const totalWords = useMemo(() => {
    return passages.reduce((sum, p) => sum + (p.wordsTotal ?? 0), 0);
  }, [passages]);

  const handlePracticeAnother = () => {
    if (!session) return;

    navigation.replace("Library", {
      sessionId: session.id,
      sessionDateLabel: session.dateLabel,
      languageCode: sessionLanguage,
      // Added by Angelo: Library still expects durationMs, so convert minutes to ms
      durationMs: Math.round((session.durationMin ?? 0) * 60 * 1000),
      passageCount: session.passagesCount,
      avgScorePercent: session.avgScorePercent,
      score: sessionScores,
      passages,
      sessionName: session.name,
    });
  };

  if (!session && isLoadingSession) {
    return (
      <SafeAreaView style={styles.safe} edges={["left", "right", "bottom"]}>
        <View
          style={{
            flex: 1,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: t.colors.bg,
          }}
        >
          <ActivityIndicator size="large" color={t.colors.primary} />
          <Text style={{ marginTop: 12, color: t.colors.textMuted }}>
            Loading session...
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  if (!session) {
    return (
      <SafeAreaView style={styles.safe} edges={["left", "right", "bottom"]}>
        <View
          style={{
            flex: 1,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: t.colors.bg,
            paddingHorizontal: 24,
          }}
        >
          <Text style={{ color: t.colors.text, fontSize: 18, fontWeight: "700" }}>
            Session not found
          </Text>

          <Pressable
            onPress={goToDashboard}
            style={{
              marginTop: 14,
              backgroundColor: t.colors.primary,
              borderRadius: 12,
              paddingVertical: 12,
              paddingHorizontal: 18,
            }}
          >
            <Text style={{ color: "#fff", fontWeight: "800" }}>
              Back to Dashboard
            </Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={["left", "right", "bottom"]}>
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        contentInsetAdjustmentBehavior="never"
      >
        <View style={styles.topCard}>
          <View style={styles.topHeaderRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.topSessionTitle}>
                {session.name || "Practice Session"}
              </Text>
              <Text style={styles.topDate}>{session.dateLabel}</Text>
            </View>

            <View style={{ alignItems: "flex-end" }}>
              <View
                style={{
                  backgroundColor: t.colors.surface2,
                  borderWidth: 1,
                  borderColor: t.colors.border,
                  borderRadius: 16,
                  paddingHorizontal: 12,
                  paddingVertical: 10,
                  minWidth: 88,
                  alignItems: "center",
                }}
              >
                <Text style={styles.topScore}>{session.avgScorePercent}%</Text>
                <Text style={styles.topScoreLabel}>Average</Text>
              </View>

            </View>
          </View>

          <View style={styles.topStatsRow}>
            <MiniStat
              t={t}
              styles={styles}
              iconName="book-outline"
              label="Passages"
              value={String(session.passagesCount)}
            />

            
            <MiniStat
              t={t}
              styles={styles}
              iconName="time-outline"
              label="Duration"
              value={durationText}
            />
            
              
            

            <MiniStat
              t={t}
              styles={styles}
              iconName="stats-chart-outline"
              label="Words"
              value={String(totalWords)}
            />
          </View>
        </View>

        <View style={{ marginTop: 14, marginBottom: 6 }}>
          <Pressable
            onPress={handlePracticeAnother}
            style={{
              backgroundColor: t.colors.primary,
              borderRadius: 14,
              paddingVertical: 14,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Text style={{ color: "#fff", fontWeight: "800", fontSize: 16 }}>
              Practice Another Passage
            </Text>
          </Pressable>
        </View>

        <Text style={styles.section}>Passages Attempted</Text>

        {isLoadingSession && (
          <Text style={{ color: t.colors.textMuted, marginBottom: 8 }}>
            Refreshing session details...
          </Text>
        )}

        {passages.length === 0 ? (
          <View style={styles.emptyBox}>
            <Text style={styles.emptyTitle}>No passage attempts yet</Text>
            <Text style={styles.emptyText}>
              Once you practice a passage, it will show up here with your score
              and error breakdown.
            </Text>
          </View>
        ) : (
          passages.map((p, idx) => {
            const expanded = !!expandedById[p.id];
            const showText = !!showTextById[p.id];

            return (
              <PassageCard
                styles={styles}
                t={t}
                key={`${p.id}-${idx}`}
                passage={p}
                index={idx + 1}
                isExpanded={expanded}
                showText={showText}
                onToggleExpanded={() => {
                  const nextExpanded = {
                    ...expandedById,
                    [p.id]: !expanded,
                  };

                  const nextShowText = expanded
                    ? { ...showTextById, [p.id]: false }
                    : { ...showTextById };

                  commitUI({
                    expandedById: nextExpanded,
                    showTextById: nextShowText,
                  });
                }}
                onToggleShowText={() => {
                  const nextShowText = {
                    ...showTextById,
                    [p.id]: !showText,
                  };

                  commitUI({
                    expandedById: { ...expandedById },
                    showTextById: nextShowText,
                  });
                }}
              />
            );
          })
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function MiniStat({
  styles,
  t,
  iconName,
  label,
  value,
}: {
  styles: ReturnType<typeof makeSessionDetailsStyles>;
  t: Theme;
  iconName: React.ComponentProps<typeof Ionicons>["name"];
  label: string;
  value: string;
}) {
  return (
    <View style={styles.miniStat}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        <Ionicons name={iconName} size={14} color={t.colors.textMuted} />
        <Text style={styles.miniLabel}>{label}</Text>
      </View>
      <Text style={styles.miniValue}>{value}</Text>
    </View>
  );
}

function PassageCard({
  styles,
  t,
  passage,
  index,
  isExpanded,
  showText,
  onToggleExpanded,
  onToggleShowText,
}: {
  styles: ReturnType<typeof makeSessionDetailsStyles>;
  t: Theme;
  passage: PassageAttempt;
  index: number;
  isExpanded: boolean;
  showText: boolean;
  onToggleExpanded: () => void;
  onToggleShowText: () => void;
}) {
  return (
    <View style={styles.passageCard}>
      <View style={styles.passageHeader}>
        <View style={{ flex: 1 }}>
          <View style={styles.passageTitleRow}>
            <View style={styles.indexBubble}>
              <Text style={styles.indexText}>{index}</Text>
            </View>

            <Text style={styles.passageTitle} numberOfLines={1}>
              {passage.title}
            </Text>
          </View>
        </View>

        <View style={{ alignItems: "flex-end" }}>
          <Text style={[styles.passageScore, scoreColor(passage.scorePercent, t)]}>
            {passage.scorePercent}%
          </Text>
          <Text style={styles.passageScoreLabel}>Score</Text>
        </View>
      </View>

      <Pressable onPress={onToggleExpanded} style={styles.toggle}>
        <Text style={styles.toggleText}>
          {isExpanded ? "▼ Hide Details" : "ᐅ Show Details"}
        </Text>
      </Pressable>

      {isExpanded ? (
        <View style={{ marginTop: 8 }}>
          <View style={styles.row2}>
            <StatBox
              styles={styles}
              label="Accuracy"
              value={`${passage.accuracyPercent}%`}
            />
            <StatBox
              styles={styles}
              label="Words Correct"
              value={`${passage.wordsMatched}/${passage.wordsTotal}`}
              tone="correct"
            />
          </View>

          <Text style={styles.breakdownTitle}>Error Breakdown</Text>

          <View style={styles.breakdownRow}>
            <BreakBox
              styles={styles}
              label="Mispronounced"
              value={passage.mispronounced}
              tone="mis"
            />
            <BreakBox
              styles={styles}
              label="Skipped"
              value={passage.skipped}
              tone="skip"
            />
            <BreakBox
              styles={styles}
              label="Added"
              value={passage.added}
              tone="add"
            />
            <BreakBox
              styles={styles}
              label="Timing"
              value={passage.timing}
              tone="time"
            />
          </View>

          {/* Reference Audio Playback Dropdown */}
          <AttemptAudioPlayer
             url={passage.referenceAudioUrl}
             title="Reference Audio"
             styles={styles}
             t={t}
          />

          {/* Your Audio Playback Dropdown */}
          <AttemptAudioPlayer
             url={passage.userAudioUrl}
             title="Your Audio"
             styles={styles}
             t={t}
          />

          <Pressable onPress={onToggleShowText} style={styles.toggle}>
            <Text style={styles.toggleText}>
              {showText ? "▼ Hide Passage Text" : "ᐅ Show Passage Text"}
            </Text>
          </Pressable>

          {showText && passage.tokens?.length ? (
            <View style={{ marginTop: 10 }}>
              <View style={styles.tokensWrap}>
                {passage.tokens.map((tok, i) => (
                  <View
                    key={`${tok.word}-${i}`}
                    style={[styles.tokenChip, tokenBg(t, tok.status)]}
                  >
                    <Text style={styles.tokenText}>{tok.word}</Text>
                  </View>
                ))}
              </View>
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

function AttemptAudioPlayer({ url, title, styles, t }: { url?: string; title: string; styles: any; t: Theme; }) {
  const [showAudio, setShowAudio] = React.useState(false);
  const [audioSound, setAudioSound] = React.useState<any>(null);
  const [isPlaying, setIsPlaying] = React.useState(false);
  const [waveFill, setWaveFill] = React.useState(0);
  const [displaySeconds, setDisplaySeconds] = React.useState(0);
  const [displayMinutes, setDisplayMinutes] = React.useState(0);
  const [durationSecs, setDurationSecs] = React.useState(0);
  const [durationMins, setDurationMins] = React.useState(0);
  const [durationLoaded, setDurationLoaded] = React.useState(false);

  const stopAndUnloadAudio = React.useCallback(async () => {
    if (!audioSound) return;
    try {
      await audioSound.stopAsync();
    } catch {}
    try {
      await audioSound.unloadAsync();
    } catch {}
    setIsPlaying(false);
  }, [audioSound]);

  // Load audio duration on mount
  React.useEffect(() => {
    const loadDuration = async () => {
      if (!url) return;
      try {
        const finalUri = url.startsWith("http") ? url : `${API_URL}${url}`;
        const { sound } = await import("expo-av").then((mod) => mod.Audio.Sound.createAsync({ uri: finalUri }));
        const status = await sound.getStatusAsync();
        if (status.isLoaded && status.durationMillis) {
          const durSecs = Math.floor(status.durationMillis / 1000);
          setDurationMins(Math.floor(durSecs / 60));
          setDurationSecs(durSecs % 60);
          setDurationLoaded(true);
        }
        await sound.unloadAsync();
      } catch (e) {
        console.log(`Error loading duration for ${title}:`, e);
      }
    };
    loadDuration();
  }, [url, title]);

  const handlePlayAudio = async () => {
    if (!url) return;
    if (audioSound && isPlaying) {
      await audioSound.pauseAsync();
      setIsPlaying(false);
      return;
    }
    if (audioSound) {
      const status = await audioSound.getStatusAsync();
      if (status.isLoaded && status.durationMillis && status.positionMillis >= status.durationMillis) {
         await audioSound.replayAsync();
      } else {
         await audioSound.playAsync();
      }
      setIsPlaying(true);
      return;
    }
    try {
      const finalUri = url.startsWith("http") ? url : `${API_URL}${url}`;
      const { sound } = await import("expo-av").then((mod) => mod.Audio.Sound.createAsync({ uri: finalUri }));
      setAudioSound(sound);
      setIsPlaying(true);
      sound.setOnPlaybackStatusUpdate((status: any) => {
        if (!status.isLoaded) return;
        
        if (status.durationMillis) {
            const p = status.positionMillis / status.durationMillis;
            setWaveFill(p);
            
            const positionSecs = Math.floor(status.positionMillis / 1000);
            setDisplayMinutes(Math.floor(positionSecs / 60));
            setDisplaySeconds(positionSecs % 60);
            
            const durSecs = Math.floor(status.durationMillis / 1000);
            setDurationMins(Math.floor(durSecs / 60));
            setDurationSecs(durSecs % 60);
        }

        if (status.didJustFinish) {
          setIsPlaying(false);
          setWaveFill(1);
        }
      });
      await sound.playAsync();
    } catch (e) {
      console.log(`Error playing ${title}:`, e);
      setIsPlaying(false);
    }
  };

  React.useEffect(() => {
    return () => {
      stopAndUnloadAudio();
    };
  }, [stopAndUnloadAudio]);

  const navigation = useNavigation();
  React.useEffect(() => {
    const unsubscribe = navigation.addListener('blur', () => {
      stopAndUnloadAudio();
    });
    return unsubscribe;
  }, [navigation, stopAndUnloadAudio]);

  React.useEffect(() => {
    const subscription = AppState.addEventListener("change", (nextAppState) => {
      if (nextAppState.match(/inactive|background/)) {
        stopAndUnloadAudio();
      }
    });

    return () => {
      subscription.remove();
    };
  }, [stopAndUnloadAudio]);

  if (!url) return null;

  return (
    <View>
      <Pressable onPress={() => setShowAudio((v) => !v)} style={styles.toggle}>
        <Text style={styles.toggleText}>
          {showAudio ? `▼ Hide ${title}` : `ᐅ Show ${title}`}
        </Text>
      </Pressable>
      {showAudio ? (
        <View style={{ marginTop: 10, marginBottom: 4 }}>
          <View style={styles.waveForm}>
            <Pressable style={styles.playButton} onPress={handlePlayAudio}>
              <Ionicons name={isPlaying ? "pause" : "play"} size={18} color="#fff" style={{ marginLeft: isPlaying ? 0 : 3 }} />
            </Pressable>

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
                          waveFill >= threshold ? t.colors.primary : `${t.colors.primary}60`,
                      },
                    ]}
                  />
                );
              })}
            </View>
          </View>
          <Text style={styles.audioTime}>
            {displayMinutes}:{displaySeconds.toString().padStart(2, "0")} / {durationMins}:{durationSecs.toString().padStart(2, "0")}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

function StatBox({
  styles,
  label,
  value,
  tone,
}: {
  styles: ReturnType<typeof makeSessionDetailsStyles>;
  label: string;
  value: string;
  tone?: "correct";
}) {
  const isCorrect = tone === "correct";

  return (
    <View style={[styles.statBox, isCorrect ? styles.statBoxCorrect : null]}>
      <Text
        style={[
          styles.statBoxLabel,
          isCorrect ? styles.statLabelCorrect : null,
        ]}
      >
        {label}
      </Text>
      <Text
        style={[
          styles.statBoxValue,
          isCorrect ? styles.statValueCorrect : null,
        ]}
      >
        {value}
      </Text>
    </View>
  );
}

function BreakBox({
  styles,
  label,
  value,
  tone,
}: {
  styles: ReturnType<typeof makeSessionDetailsStyles>;
  label: string;
  value: number;
  tone: "mis" | "skip" | "add" | "time";
}) {
  const toneStyle =
    tone === "mis"
      ? styles.toneMis
      : tone === "skip"
      ? styles.toneSkip
      : tone === "add"
      ? styles.toneAdd
      : styles.toneTime;

  const numStyle =
    tone === "mis"
      ? styles.numMis
      : tone === "skip"
      ? styles.numSkip
      : tone === "add"
      ? styles.numAdd
      : styles.numTime;

  return (
    <View style={[styles.breakBox, toneStyle]}>
      <Text style={[styles.breakValue, numStyle]}>{value}</Text>
      <Text style={[styles.breakLabel, numStyle]}>{label}</Text>
    </View>
  );
}

// Added by Angelo: consistent score color rules for session/passage score labels
function scoreColor(score: number, t: Theme) {
  if (score >= 80) return { color: t.colors.success };
  if (score >= 70) return { color: t.colors.warning };
  return { color: t.colors.danger };
}

// Added by Angelo: token chip background based on backend scoring result
function tokenBg(t: Theme, status: WordStatus) {
  switch (status) {
    case "correct":
      return { backgroundColor: "rgba(46,125,50,0.12)" };
    case "mispronounced":
      return { backgroundColor: "rgba(210,75,75,0.12)" };
    case "skipped":
      return { backgroundColor: "rgba(216,107,0,0.12)" };
    case "timing":
      return { backgroundColor: "rgba(37,99,235,0.14)" };
    case "added":
      return { backgroundColor: "rgba(106,61,255,0.12)" };
    default:
      return { backgroundColor: t.colors.surface2 };
  }
}

// Added by Angelo: normalize session payload so UI always gets safe arrays/numbers
function normalizeSession(payload: any): PracticeSession {
  const passages: PassageAttempt[] = Array.isArray(payload?.passages)
    ? payload.passages.map((p: any) => ({
        id: Number(p?.id ?? 0),
        title: p?.title ?? "Untitled Passage",
        languageTag: p?.languageTag ?? "EN",
        scorePercent: Number(p?.scorePercent ?? 0),
        accuracyPercent: Number(p?.accuracyPercent ?? 0),
        wordsMatched: Number(p?.wordsMatched ?? 0),
        wordsTotal: Number(p?.wordsTotal ?? 0),
        mispronounced: Number(p?.mispronounced ?? 0),
        skipped: Number(p?.skipped ?? 0),
        added: Number(p?.added ?? 0),
        timing: Number(p?.timing ?? 0),
        tokens: Array.isArray(p?.tokens)
          ? p.tokens.map((tok: any) => ({
              word: String(tok?.word ?? ""),
              status: isValidWordStatus(tok?.status) ? tok.status : "correct",
            }))
          : [],
        userAudioUrl: p?.userAudioUrl ? `${p.userAudioUrl}` : (p?.user_audio ? `${p.user_audio}` : (p?.user_audio_url ? `${p.user_audio_url}` : undefined)),
        referenceAudioUrl: p?.referenceAudioUrl ? `${p.referenceAudioUrl}` : (p?.reference_audio_url ? `${p.reference_audio_url}` : undefined),
      }))
    : [];

  return {
    id: Number(payload?.id ?? 0),
    name: payload?.name ?? "",
    dateLabel: payload?.dateLabel ?? "Unknown Date",
    durationMin: Number(payload?.durationMin ?? 0),
    passagesCount: Number(payload?.passagesCount ?? passages.length),
    avgScorePercent: Number(payload?.avgScorePercent ?? 0),
    languageTags: Array.isArray(payload?.languageTags) ? payload.languageTags : [],
    passages,
  };
}

// Added by Angelo: decide whether a session contains real detailed data
function hasRealPassageDetails(session: PracticeSession | null | undefined) {
  if (!session?.passages?.length) return false;

  return session.passages.some(
    (p) =>
      (p.tokens?.length ?? 0) > 0 ||
      (p.wordsTotal ?? 0) > 0 ||
      (p.wordsMatched ?? 0) > 0 ||
      (p.mispronounced ?? 0) > 0 ||
      (p.skipped ?? 0) > 0 ||
      (p.added ?? 0) > 0 ||
      (p.timing ?? 0) > 0
  );
}

// Added by Angelo: runtime guard for token status coming back from backend
function isValidWordStatus(status: any): status is WordStatus {
  return (
    status === "correct" ||
    status === "mispronounced" ||
    status === "skipped" ||
    status === "timing" ||
    status === "added"
  );
}