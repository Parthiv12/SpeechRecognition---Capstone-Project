// SessionDetailsScreen.tsx
// Session Details screen by Angelo
// Purpose: Show details of a practice session, including passages attempted and error breakdowns

import React, { useMemo, useState } from "react";
import { View, Text, Pressable, ScrollView, StyleSheet } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

// Navigation types 
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { AuthStackParams, PassageAttempt, WordStatus } from "../../navigation/types";

import { sessionDetailsStyles as styles } from "../../styles/sessionDetailsStyles";

type Props = NativeStackScreenProps<AuthStackParams, "SessionDetails">;

export default function SessionDetailsScreen({ route }: Props) {
  const { session } = route.params;

  // Don't calculate on every render - only when session.passages changes
  const totalWords = useMemo(() => {
    return session.passages.reduce((sum, p) => sum + (p.wordsTotal ?? 0), 0);
  }, [session.passages]);

  return (
    // Prevents UI from being cut off on phones with notches, and allows content to go under header
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        contentInsetAdjustmentBehavior="never"
      >
        {/* Top card with session summary stats */}
        <View style={styles.topCard}>
          <View style={styles.topHeaderRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.topSessionTitle}>Practice Session</Text>
              <Text style={styles.topDate}>{session.dateLabel}</Text>
            </View>

            {/* Right side, average score for this session */}
            <View style={{ alignItems: "flex-end" }}>
              <Text style={styles.topScore}>{session.avgScorePercent}%</Text>
              <Text style={styles.topScoreLabel}>Average Score</Text>
            </View>
          </View>
          {/* Row of mini stats below the header */}
          <View style={styles.topStatsRow}>
            <MiniStat icon="📖" label="Passages" value={String(session.passagesCount)} />
            <MiniStat icon="🕒" label="Duration" value={`${session.durationMin} min`} />
            <MiniStat icon="📈" label="Words" value={String(totalWords)} />
          </View>
        </View>

        {/* Section header for passages attempted */}
        <Text style={styles.section}>Passages Attempted</Text>

        {/* If no passages attempted, show empty state. Otherwise, show a card for each passage */}
        {session.passages.length === 0 ? (
          <View style={styles.emptyBox}>
            <Text style={styles.emptyTitle}>No passage attempts yet</Text>
            <Text style={styles.emptyText}>
              Once you practice a passage, it will show up here with your score and error breakdown.
            </Text>
          </View>
        ) : (
          session.passages.map((p, idx) => <PassageCard key={p.id} index={idx + 1} passage={p} />)
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

/**
 * 
 * MiniStat for a small reusable tile in the top blue card
 * Makes it easier to resuse the same pattern when adding more stats later
 * 
 */
function MiniStat({ icon, label, value }: { icon: string; label: string; value: string }) {
  return (
    <View style={styles.miniStat}>
      <Text style={styles.miniLabel}>
        {icon} {label}
      </Text>
      <Text style={styles.miniValue}>{value}</Text>
    </View>
  );
}

/**
 * 
 * PassageCard for each passage attempted in the session, showing score, 
 * accuracy, error breakdown, and passage text with word-level feedback
 * 
 */
function PassageCard({ passage, index }: { passage: PassageAttempt; index: number }) {
  // Local state controling whether we shoe the passage text tokens
  const [showText, setShowText] = useState(false);

  return (
    <View style={styles.passageCard}>
      {/* Header row with passage title, language, and score */}
      <View style={styles.passageHeader}>
        <View style={{ flex: 1 }}>
          <View style={styles.passageTitleRow}>
            {/* Index bubble with passage number in session */}
            <View style={styles.indexBubble}>
              <Text style={styles.indexText}>{index}</Text>
            </View>

            {/* Passage title and language tag */}
            <Text style={styles.passageTitle} numberOfLines={1}>
              {passage.title}
            </Text>

            {/* Language tag pill on the right side of the title */}
            <View style={styles.langPill}>
              <Text style={styles.langPillText}>{passage.languageTag}</Text>
            </View>
          </View>
        </View>

        {/* Score on the right side of the header row */}
        <View style={{ alignItems: "flex-end" }}>
          <Text style={[styles.passageScore, scoreColor(passage.scorePercent)]}>
            {passage.scorePercent}%
          </Text>
          <Text style={styles.passageScoreLabel}>Score</Text>
        </View>
      </View>

      {/* Summary stats for this passage */}
      <View style={styles.row2}>
        <StatBox label="Accuracy" value={`${passage.accuracyPercent}%`} />
        <StatBox label="Words" value={`${passage.wordsMatched}/${passage.wordsTotal}`} />
      </View>

      {/* Error breakdown section with custom "BreakBox" components for each error type */}
      <Text style={styles.breakdownTitle}>Error Breakdown</Text>
      <View style={styles.breakdownRow}>
        <BreakBox label="Mispronounced" value={passage.mispronounced} tone="mis" />
        <BreakBox label="Skipped" value={passage.skipped} tone="skip" />
        <BreakBox label="Added" value={passage.added} tone="add" />
        <BreakBox label="Timing" value={passage.timing} tone="time" />
      </View>

      {/* Toggle for showing the passage tokens */}
      <Pressable onPress={() => setShowText((s) => !s)} style={styles.toggle}>
        <Text style={styles.toggleText}>{showText ? "▲ Hide Passage Text" : "▼ Show Passage Text"}</Text>
      </Pressable>

      {/* When showText is true, render the token and legend */}
      {showText && passage.tokens?.length ? (
        <View style={{ marginTop: 10 }}>
          <View style={styles.tokensWrap}>
            {passage.tokens.map((t, i) => (
              <View key={`${t.word}-${i}`} style={[styles.tokenChip, tokenBg(t.status)]}>
                <Text style={styles.tokenText}>{t.word}</Text>
              </View>
            ))}
          </View>

          {/* Legend for token colors */}
          <View style={{ marginTop: 10 }}>
            <Text style={styles.legendTitle}>Color Guide:</Text>
            <View style={styles.legendRow}>
              <LegendPill label="Correct" status="correct" />
              <LegendPill label="Mispronounced" status="mispronounced" />
              <LegendPill label="Skipped" status="skipped" />
              <LegendPill label="Timing Off" status="timing" />
              <LegendPill label="Added" status="added" />
            </View>
          </View>
        </View>
      ) : null}
    </View>
  );
}

/**
 * LegendPill for the color guide legend at the bottom of each passage card when tokens are shown
 */
function LegendPill({ label, status }: { label: string; status: WordStatus }) {
  return (
    <View style={[styles.legendPill, tokenBg(status)]}>
      <Text style={styles.legendPillText}>{label}</Text>
    </View>
  );
}

/**
 * StatBox for the accuracy and words stats in each passage card,
 * to create a reusable pattern for consistent styling 
 */
function StatBox({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.statBox}>
      <Text style={styles.statBoxLabel}>{label}</Text>
      <Text style={styles.statBoxValue}>{value}</Text>
    </View>
  );
}

/**
 * BreakBox for the error breakdown boxes in each passage card, 
 * showing the count of each error type with a colored background based on the error tone
 */
function BreakBox({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone: "mis" | "skip" | "add" | "time";
}) {
  // Tone-specific background
  const toneStyle =
    tone === "mis"
      ? styles.toneMis
      : tone === "skip"
      ? styles.toneSkip
      : tone === "add"
      ? styles.toneAdd
      : styles.toneTime;

  // Tone-specific text color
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

/**
 * scoreColor() helper function to determine the color of the passage score based on thresholds
 * Green for 90% and above, blue for 75-89%, orange for below 75%
 */

function scoreColor(score: number) {
  if (score >= 90) return { color: "#1F8F4A" };
  if (score >= 75) return { color: "#1E66F5" };
  return { color: "#D86B00" };
}

/**
 * tokenBg() helper function to determine the background color of passage tokens based on their status
 */

function tokenBg(status: WordStatus) {
  switch (status) {
    case "correct":
      return { backgroundColor: "#E8F7EE" };
    case "mispronounced":
      return { backgroundColor: "#FCE8E8" };
    case "skipped":
      return { backgroundColor: "#FFF4D8" };
    case "timing":
      return { backgroundColor: "#FFF0D6" };
    case "added":
      return { backgroundColor: "#EFE9FF" };
    default:
      return { backgroundColor: "#EEE" };
  }
}
