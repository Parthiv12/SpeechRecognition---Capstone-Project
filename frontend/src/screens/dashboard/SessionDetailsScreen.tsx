// SessionDetailsScreen.tsx
// Session Details screen by Angelo
// Shows a session summary + per-passage breakdown
// This screen may be popped when returning to Dashboard, so UI state is cached by sessionId

import React, { useMemo, useRef, useState } from "react";
import { Alert, View, Text, Pressable, ScrollView, BackHandler } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect } from "@react-navigation/native";
import { Ionicons } from "@expo/vector-icons";
import { Audio } from "expo-av";

import { loadSessionUI, saveSessionUI } from "../../state/sessionUIStore";

// Navigation types
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type {
  AuthStackParams,
  PassageAttempt,
  WordStatus,
  UIState,
} from "../../navigation/types";

import type { Theme } from "../../theme/theme";
import { useTheme } from "../../theme/useTheme";
import { makeSessionDetailsStyles } from "../../styles/sessionDetailsStyles";

type Props = NativeStackScreenProps<AuthStackParams, "SessionDetails">;

export default function SessionDetailsScreen({ route, navigation }: Props) {
  const t = useTheme();
  const styles = useMemo(() => makeSessionDetailsStyles(t), [t]);
  const { session } = route.params;

  const totalSec = session.durationMin / 1000;
  const durationMin = Math.floor(totalSec / 60);
  const durationSec = Math.floor(totalSec % 60);
  const useMin = durationMin > 0;

  const sessionLanguage =
    session.languageTags?.[0] ?? session.passages?.[0]?.languageTag ?? "EN";

  const sessionScores = useMemo(
    () => session.passages.map((p) => p.scorePercent ?? 0),
    [session.passages]
  );

  // Added by Angelo: single helper so every back action from Session Details goes to Dashboard
  const goToDashboard = React.useCallback(() => {
    navigation.reset({
      index: 0,
      routes: [{ name: "Dashboard" }],
    });
  }, [navigation]);

  const initialUI = loadSessionUI(session.id);
  const [expandedById, setExpandedById] = useState<Record<number, boolean>>(
    initialUI.expandedById
  );
  const [showTextById, setShowTextById] = useState<Record<number, boolean>>(
    initialUI.showTextById
  );

  useFocusEffect(
    React.useCallback(() => {
      const cached = loadSessionUI(session.id);
      setExpandedById(cached.expandedById);
      setShowTextById(cached.showTextById);
    }, [session.id])
  );

  // Added by Angelo: Android hardware back should also always return to Dashboard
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

  const commitUI = (next: UIState) => {
    setExpandedById(next.expandedById);
    setShowTextById(next.showTextById);
    saveSessionUI(session.id, next);
  };

  const totalWords = useMemo(() => {
    return session.passages.reduce((sum, p) => sum + (p.wordsTotal ?? 0), 0);
  }, [session.passages]);

  const [playingAttemptId, setPlayingAttemptId] = useState<number | null>(null);
  const soundRef = useRef<Audio.Sound | null>(null);

  const stopPlayback = React.useCallback(async () => {
    if (soundRef.current) {
      try {
        await soundRef.current.stopAsync();
      } catch {}
      try {
        await soundRef.current.unloadAsync();
      } catch {}
      soundRef.current = null;
    }
    setPlayingAttemptId(null);
  }, []);

  React.useEffect(() => {
    return () => {
      void stopPlayback();
    };
  }, [stopPlayback]);

  const toggleAttemptAudio = React.useCallback(
    async (passage: PassageAttempt) => {
      const audioUri = passage.userAudioUrl;
      if (!audioUri) {
        Alert.alert("No recording", "No saved recording found for this attempt.");
        return;
      }

      if (playingAttemptId === passage.id) {
        await stopPlayback();
        return;
      }

      await stopPlayback();

      try {
        const { sound } = await Audio.Sound.createAsync(
          { uri: audioUri },
          { shouldPlay: true }
        );

        soundRef.current = sound;
        setPlayingAttemptId(passage.id);

        sound.setOnPlaybackStatusUpdate((status) => {
          if (status.isLoaded && status.didJustFinish) {
            void stopPlayback();
          }
        });
      } catch (err) {
        console.log("Attempt audio playback failed:", err);
        Alert.alert("Playback failed", "Could not play this recording.");
        await stopPlayback();
      }
    },
    [playingAttemptId, stopPlayback]
  );

  // Added by Angelo: replace Session Details with Library so user does not come back here with Back
  const handlePracticeAnother = () => {
    navigation.replace("Library", {
      sessionId: session.id,
      sessionDateLabel: session.dateLabel,
      languageCode: sessionLanguage,
      durationMs: session.durationMin,
      passageCount: session.passagesCount,
      avgScorePercent: session.avgScorePercent,
      score: sessionScores,
      passages: session.passages,
    });
  };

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
              <Text style={styles.topSessionTitle}>Practice Session</Text>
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
            {useMin ? (
              <MiniStat
                t={t}
                styles={styles}
                iconName="time-outline"
                label="Duration"
                value={`${durationMin} min ${durationSec} sec`}
              />
            ) : (
              <MiniStat
                t={t}
                styles={styles}
                iconName="time-outline"
                label="Duration"
                value={`${durationSec} sec`}
              />
            )}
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

        {session.passages.length === 0 ? (
          <View style={styles.emptyBox}>
            <Text style={styles.emptyTitle}>No passage attempts yet</Text>
            <Text style={styles.emptyText}>
              Once you practice a passage, it will show up here with your score
              and error breakdown.
            </Text>
          </View>
        ) : (
          session.passages.map((p, idx) => {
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
                isPlaying={playingAttemptId === p.id}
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
                onToggleAudio={() => {
                  void toggleAttemptAudio(p);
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
  isPlaying,
  showText,
  onToggleExpanded,
  onToggleShowText,
  onToggleAudio,
}: {
  styles: ReturnType<typeof makeSessionDetailsStyles>;
  t: Theme;
  passage: PassageAttempt;
  index: number;
  isExpanded: boolean;
  isPlaying: boolean;
  showText: boolean;
  onToggleExpanded: () => void;
  onToggleShowText: () => void;
  onToggleAudio: () => void;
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
              label="Words"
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

          {passage.userAudioUrl ? (
            <Pressable onPress={onToggleAudio} style={styles.toggle}>
              <Text style={styles.toggleText}>{isPlaying ? "▮▮ Pause Attempt Audio" : "▶ Play Attempt Audio"}</Text>
            </Pressable>
          ) : null}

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

function scoreColor(score: number, t: Theme) {
  if (score >= 90) return { color: t.colors.success };
  if (score >= 75) return { color: t.colors.primary };
  return { color: t.colors.warning };
}

function tokenBg(t: Theme, status: WordStatus) {
  switch (status) {
    case "correct":
      return { backgroundColor: "rgba(46,125,50,0.12)" };
    case "mispronounced":
      return { backgroundColor: "rgba(210,75,75,0.12)" };
    case "skipped":
      return { backgroundColor: "rgba(216,107,0,0.12)" };
    case "timing":
      return { backgroundColor: "rgba(176,137,0,0.14)" };
    case "added":
      return { backgroundColor: "rgba(106,61,255,0.12)" };
    default:
      return { backgroundColor: t.colors.surface2 };
  }
}