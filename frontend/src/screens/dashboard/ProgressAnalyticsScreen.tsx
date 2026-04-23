// This file renders the Progress Analytics screen for SpeechMatch.
//
// It is responsible for:
// - Summarizing overall practice activity across saved sessions
// - Calculating totals for sessions, passages, practice time, and common issues
// - Grouping results by language and computing per-language averages
// - Displaying the trophy system and allowing the user to swap trophy languages
// - Showing score breakdowns and recent session snapshots in a dashboard-style layout
//
// Angelo implemented this screen and its analytics calculations.

import React, { useMemo, useState } from "react";
import { View, Text, StyleSheet, ScrollView, Pressable } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { AuthStackParams, PracticeSession } from "../../navigation/types";
import type { Theme } from "../../theme/theme";
import { useTheme } from "../../theme/useTheme";
import { makeDashboardStyles } from "../../styles/dashboardStyles";
import { Ionicons } from "@expo/vector-icons";

type Props = NativeStackScreenProps<AuthStackParams, "ProgressAnalytics">;

type LanguageStats = {
  language: string;
  totalPassages: number;
  totalScore: number;
  bestScore: number;
  totalDurationMin: number;
  sessionIds: Set<number>;
};

export default function ProgressAnalyticsScreen({ route }: Props) {
  const t = useTheme();
  const dashboardStyles = useMemo(() => makeDashboardStyles(t), [t]);
  const styles = useMemo(() => makeStyles(t), [t]);
  const [trophyLanguageIndex, setTrophyLanguageIndex] = useState(0);

  const sessions = route.params?.sessions ?? [];

  const allPassages = useMemo(() => {
    return sessions.flatMap((session) => session.passages ?? []);
  }, [sessions]);

  // Added by Angelo: overall stats
  const overallStats = useMemo(() => {
    const totalSessions = sessions.length;
    const builtLanguageStats = buildLanguageStats(sessions);

    const totalPracticeMinutes = sessions.reduce(
      (sum, session) => sum + (session.durationMin ?? 0),
      0
    );

    const totalPassages =
      allPassages.length > 0
        ? allPassages.length
        : sessions.reduce((sum, session) => sum + (session.passagesCount ?? 0), 0);

    const issueTotals = {
      mispronounced: allPassages.reduce(
        (sum, passage) => sum + (passage.mispronounced ?? 0),
        0
      ),
      skipped: allPassages.reduce((sum, passage) => sum + (passage.skipped ?? 0), 0),
      timing: allPassages.reduce((sum, passage) => sum + (passage.timing ?? 0), 0),
      added: allPassages.reduce((sum, passage) => sum + (passage.added ?? 0), 0),
    };
    const topIssueEntry = Object.entries(issueTotals).sort((a, b) => b[1] - a[1])[0];
    const topIssue =
      topIssueEntry && topIssueEntry[1] > 0
        ? {
            label: formatIssueLabel(topIssueEntry[0]),
            count: topIssueEntry[1],
          }
        : null;

    const mostPracticedLanguage =
      [...builtLanguageStats].sort((a, b) => b.totalPassages - a.totalPassages)[0] ?? null;

    // Centralize the headline metrics here so every card reads from the same
    // snapshot instead of each section re-counting on its own
    return {
      totalSessions,
      totalPracticeMinutes,
      totalPassages,
      topIssue,
      mostPracticedLanguage,
    };
  }, [sessions, allPassages]);

  const scoreBreakdown = useMemo(() => {
    const sourceScores =
      allPassages.length > 0
        ? allPassages.map((passage) => passage.scorePercent ?? 0)
        : sessions.map((session) => session.avgScorePercent ?? 0);

    let excellent = 0;
    let good = 0;
    let needsWork = 0;

    sourceScores.forEach((score) => {
      if (score >= 90) excellent += 1;
      else if (score >= 75) good += 1;
      else needsWork += 1;
    });

    return { excellent, good, needsWork };
  }, [sessions, allPassages]);

  const languageStats = useMemo(() => {
    return buildLanguageStats(sessions);
  }, [sessions]);

  const trophyLanguages = useMemo(() => {
    return [...languageStats].sort((a, b) => a.language.localeCompare(b.language));
  }, [languageStats]);

  const activeTrophyLanguage =
    trophyLanguages.length > 0
      ? trophyLanguages[trophyLanguageIndex % trophyLanguages.length]
      : null;
  const activeTrophyTier = activeTrophyLanguage
    ? getTrophyTier(activeTrophyLanguage.avgScore)
    : null;

  const recentSessions = useMemo(() => {
    return sessions.slice(0, 5);
  }, [sessions]);

  const formattedDuration = formatDuration(overallStats.totalPracticeMinutes);
  return (
    <SafeAreaView
      style={[dashboardStyles.container, { paddingTop: 0 }]}
      edges={["left", "right", "bottom"]}
    >
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 24 }}
      >
        <Text style={dashboardStyles.sectionTitle}>Overview</Text>

        <View style={styles.grid}>
          <AnalyticsCard
            styles={styles}
            t={t}
            icon="trophy-outline"
            fullWidth
            label={activeTrophyLanguage ? `${activeTrophyLanguage.language} Trophy` : "Trophy"}
            value={activeTrophyTier?.label ?? "--"}
            sublabel={
              activeTrophyLanguage
                ? `${activeTrophyLanguage.avgScore}% average`
                : "No language data yet"
            }
            bubbleStyle={
              activeTrophyTier
                ? trophyBubbleStyleForTier(activeTrophyTier.tier, styles)
                : styles.iconBubblePrimary
            }
            iconColor={activeTrophyTier ? activeTrophyTier.color : t.colors.primary}
            valueStyle={activeTrophyTier ? { color: activeTrophyTier.color } : undefined}
            onPress={
              trophyLanguages.length > 1
                ? () =>
                    setTrophyLanguageIndex(
                      (currentIndex) => (currentIndex + 1) % trophyLanguages.length
                    )
                : undefined
            }
          />

          <AnalyticsCard
            styles={styles}
            t={t}
            icon="albums-outline"
            label="Most Practiced"
            value={overallStats.mostPracticedLanguage?.language ?? "--"}
            sublabel={
              overallStats.mostPracticedLanguage
                ? `${overallStats.mostPracticedLanguage.totalPassages} passages`
                : "No language data yet"
            }
            bubbleStyle={styles.iconBubbleSuccess}
            iconColor={t.colors.success}
          />

          <AnalyticsCard
            styles={styles}
            t={t}
            icon="time-outline"
            label="Practice Time"
            value={formattedDuration}
            sublabel={"Keep practicing!"}
            bubbleStyle={styles.iconBubbleMuted}
            iconColor={t.colors.textMuted}
          />

          <AnalyticsCard
            styles={styles}
            t={t}
            icon="alert-circle-outline"
            label="Top Issue"
            value={overallStats.topIssue?.label ?? "None"}
            sublabel={
              overallStats.topIssue
                ? `${overallStats.topIssue.count} flagged words`
                : "No reoccurring issue yet"
            }
            bubbleStyle={styles.iconBubbleWarning}
            iconColor={t.colors.warning}
          />

          <AnalyticsCard
            styles={styles}
            t={t}
            icon="book-outline"
            label="Total Passages"
            value={String(overallStats.totalPassages)}
            sublabel={`${overallStats.totalSessions} total sessions`}
            bubbleStyle={styles.iconBubbleInfo}
            iconColor={t.colors.primary}
          />
        </View>

        <Text style={dashboardStyles.sectionTitle}>Passage Score Breakdown</Text>

        <View style={[dashboardStyles.card, styles.breakdownCard]}>
          <BreakdownPill
            styles={styles}
            label="Excellent"
            value={scoreBreakdown.excellent}
            tone="excellent"
          />
          <BreakdownPill
            styles={styles}
            label="Proficient"
            value={scoreBreakdown.good}
            tone="good"
          />
          <BreakdownPill
            styles={styles}
            label="Needs Work"
            value={scoreBreakdown.needsWork}
            tone="needsWork"
          />
        </View>

        <Text style={dashboardStyles.sectionTitle}>By Language</Text>

        {languageStats.length === 0 ? (
          <View style={[dashboardStyles.card, styles.emptyCard]}>
            <Ionicons
              name="stats-chart-outline"
              size={28}
              color={t.colors.textMuted}
            />
            <Text style={styles.emptyTitle}>No analytics yet</Text>
            <Text style={styles.emptyText}>
              Complete a few passages and your language breakdown will appear here.
            </Text>
          </View>
        ) : (
          languageStats.map((lang) => (
            <View key={lang.language} style={[dashboardStyles.card, styles.languageCard]}>
              <View style={styles.languageHeaderRow}>
                <View style={styles.languageHeaderCopy}>
                  <Text style={styles.languageTitle}>{lang.language}</Text>
                  <Text style={styles.languageSubtitle}>Progress summary</Text>
                </View>
                <View style={styles.languageAvgPill}>
                  <Text style={styles.languageAvg}>{lang.avgScore}% avg</Text>
                </View>
              </View>

              <View style={styles.languageStatRow}>
                <MiniLanguageStat
                  styles={styles}
                  icon="calendar-outline"
                  label="Sessions"
                  value={`${lang.sessionCount} ${lang.sessionCount === 1 ? "session" : "sessions"}`}
                  detail={
                    overallStats.totalSessions > 0
                      ? `${Math.round((lang.sessionCount / overallStats.totalSessions) * 100)}% of all sessions`
                      : undefined
                  }
                />
                <MiniLanguageStat
                  styles={styles}
                  icon="book-outline"
                  label="Passages"
                  value={`${lang.totalPassages} completed`}
                />
                <MiniLanguageStat
                  styles={styles}
                  icon="trophy-outline"
                  label="Average"
                  value={`${lang.avgScore}%`}
                />
                <MiniLanguageStat
                  styles={styles}
                  icon="time-outline"
                  label="Practice Time"
                  value={lang.totalDurationLabel}
                  detail={
                    overallStats.totalPracticeMinutes > 0
                      ? `${Math.round((lang.totalDurationMinutes / overallStats.totalPracticeMinutes) * 100)}% of total practice time`
                      : undefined
                  }
                />
              </View>
            </View>
          ))
        )}

        <Text style={dashboardStyles.sectionTitle}>Recent Sessions</Text>

        {recentSessions.length === 0 ? (
          <View style={[dashboardStyles.card, styles.emptyCard]}>
            <Ionicons
              name="document-text-outline"
              size={28}
              color={t.colors.textMuted}
            />
            <Text style={styles.emptyTitle}>No recent sessions</Text>
            <Text style={styles.emptyText}>
              Start a new session and it will show up here.
            </Text>
          </View>
        ) : (
          recentSessions.map((session) => (
            <View key={session.id} style={[dashboardStyles.card, styles.recentCard]}>
              <View style={{ flex: 1 }}>
                <Text style={styles.recentTitle}>
                  {session.name || "Practice Session"}
                </Text>
                <Text style={styles.recentMeta}>
                  {session.dateLabel} • {session.passagesCount}{" "}
                  {session.passagesCount === 1 ? "passage" : "passages"}
                </Text>
              </View>

              <View style={styles.recentScoreWrap}>
                <Text style={[styles.recentScore, scoreColor(session.avgScorePercent, t)]}>
                  {session.avgScorePercent}%
                </Text>
                <Text style={styles.recentScoreLabel}>average</Text>
              </View>
            </View>
          ))
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function AnalyticsCard({
  styles,
  t,
  icon,
  label,
  value,
  sublabel,
  bubbleStyle,
  iconColor,
  valueStyle,
  onPress,
  fullWidth,
}: {
  styles: ReturnType<typeof makeStyles>;
  t: Theme;
  icon: React.ComponentProps<typeof Ionicons>["name"];
  label: string;
  value: string;
  sublabel?: string;
  bubbleStyle: object;
  iconColor?: string;
  valueStyle?: object;
  onPress?: () => void;
  fullWidth?: boolean;
}) {
  const cardStyle = [styles.statCard, fullWidth && styles.statCardFull];

  const content = fullWidth ? (
    <>
      <View style={styles.statCardLead}>
        <View style={[styles.iconBubble, styles.iconBubbleLarge, bubbleStyle]}>
          <Ionicons name={icon} size={18} color={iconColor ?? t.colors.textMuted} />
        </View>

        <View style={styles.statCardMeta}>
          <Text style={styles.labelWide}>{label}</Text>
          {sublabel ? <Text style={styles.sublabelWide}>{sublabel}</Text> : null}
        </View>
      </View>

      <Text
        style={[styles.value, styles.valueLarge, valueStyle]}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.7}
      >
        {value}
      </Text>
    </>
  ) : (
    <>
      <View style={[styles.iconBubble, bubbleStyle]}>
        <Ionicons name={icon} size={18} color={iconColor ?? t.colors.textMuted} />
      </View>

      <View style={{ flex: 1 }}>
        <Text
          style={[styles.value, valueStyle]}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.7}
        >
          {value}
        </Text>
        <Text style={styles.label}>{label}</Text>
        {sublabel ? <Text style={styles.sublabel}>{sublabel}</Text> : null}
      </View>
    </>
  );

  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        style={({ pressed }) => [cardStyle, pressed && styles.statCardPressed]}
      >
        {content}
      </Pressable>
    );
  }

  return <View style={cardStyle}>{content}</View>;
}

function getTrophyTier(score: number) {
  if (score >= 90) {
    return {
      tier: "gold" as const,
      label: "Gold",
      color: "#B7791F",
    };
  }

  if (score >= 75) {
    return {
      tier: "silver" as const,
      label: "Silver",
      color: "#64748B",
    };
  }

  return {
    tier: "bronze" as const,
    label: "Bronze",
    color: "#9A5B2E",
  };
}

function trophyBubbleStyleForTier(
  tier: "gold" | "silver" | "bronze",
  styles: ReturnType<typeof makeStyles>
) {
  if (tier === "gold") return styles.iconBubbleGold;
  if (tier === "silver") return styles.iconBubbleSilver;
  return styles.iconBubbleBronze;
}

function BreakdownPill({
  styles,
  label,
  value,
  tone,
}: {
  styles: ReturnType<typeof makeStyles>;
  label: string;
  value: number;
  tone: "excellent" | "good" | "needsWork";
}) {
  const toneStyle =
    tone === "excellent"
      ? styles.breakdownExcellent
      : tone === "good"
      ? styles.breakdownGood
      : styles.breakdownNeedsWork;

  return (
    <View style={[styles.breakdownPill, toneStyle]}>
      <Text style={styles.breakdownValue}>{value}</Text>
      <Text style={styles.breakdownLabel}>{label}</Text>
    </View>
  );
}

function MiniLanguageStat({
  styles,
  icon,
  label,
  value,
  detail,
}: {
  styles: ReturnType<typeof makeStyles>;
  icon: React.ComponentProps<typeof Ionicons>["name"];
  label: string;
  value: string;
  detail?: string;
}) {
  return (
    <View style={styles.languageMiniStat}>
      <View style={styles.languageMiniMeta}>
        <Ionicons name={icon} size={15} style={styles.languageMiniIcon} />
        <Text style={styles.languageMiniLabel}>{label}</Text>
      </View>
      <View style={styles.languageMiniValueWrap}>
        <Text style={styles.languageMiniValue}>{value}</Text>
        {detail ? <Text style={styles.languageMiniDetail}>{detail}</Text> : null}
      </View>
    </View>
  );
}

function getLanguageName(code: string) {
  switch (code) {
    case "EN":
      return "English";
    case "ES":
      return "Spanish";
    default:
      return code; //fall back
  }
}

function formatIssueLabel(issueKey: string) {
  switch (issueKey) {
    case "mispronounced":
      return "Pronunciation";
    case "skipped":
      return "Skipped Words";
    case "timing":
      return "Timing";
    case "added":
      return "Extra Words";
    default:
      return issueKey;
  }
}

function buildLanguageStats(sessions: PracticeSession[]) {
  const languageMap = new Map<string, LanguageStats>();

  sessions.forEach((session) => {
    const fallbackLanguage =
      session.languageTags?.[0] ?? session.passages?.[0]?.languageTag ?? "Unknown";

    const passages = Array.isArray(session.passages) ? session.passages : [];

    if (passages.length > 0) {
      passages.forEach((passage) => {
        const lang = passage.languageTag || fallbackLanguage;

        if (lang === "__ARCHIVED__") return;

        if (!languageMap.has(lang)) {
          languageMap.set(lang, {
            language: lang,
            totalPassages: 0,
            totalScore: 0,
            bestScore: 0,
            totalDurationMin: 0,
            sessionIds: new Set<number>(),
          });
        }

        const entry = languageMap.get(lang)!;
        entry.totalPassages += 1;
        entry.totalScore += passage.scorePercent ?? 0;
        entry.bestScore = Math.max(entry.bestScore, passage.scorePercent ?? 0);

        // Only count session duration once per language/session pair
        if (!entry.sessionIds.has(session.id)) {
          entry.sessionIds.add(session.id);
          entry.totalDurationMin += session.durationMin ?? 0;
        }
      });
    } else {
      if (fallbackLanguage === "__ARCHIVED__") return;

      if (!languageMap.has(fallbackLanguage)) {
        languageMap.set(fallbackLanguage, {
          language: fallbackLanguage,
          totalPassages: 0,
          totalScore: 0,
          bestScore: 0,
          totalDurationMin: 0,
          sessionIds: new Set<number>(),
        });
      }

      const entry = languageMap.get(fallbackLanguage)!;
      const fallbackPassageCount = session.passagesCount || 1;

      entry.totalPassages += fallbackPassageCount;
      // Fall back to the session average when passage-level scores are missing
      entry.totalScore += (session.avgScorePercent ?? 0) * fallbackPassageCount;
      entry.bestScore = Math.max(entry.bestScore, session.avgScorePercent ?? 0);

      if (!entry.sessionIds.has(session.id)) {
        entry.sessionIds.add(session.id);
        entry.totalDurationMin += session.durationMin ?? 0;
      }
    }
  });

  return Array.from(languageMap.values())
    .map((entry) => {
      return {
        language: getLanguageName(entry.language),
        totalPassages: entry.totalPassages,
        avgScore:
          entry.totalPassages > 0
            ? Math.round(entry.totalScore / entry.totalPassages)
            : 0,
        bestScore: entry.bestScore,
        totalDurationLabel: formatDuration(entry.totalDurationMin),
        totalDurationMinutes: entry.totalDurationMin,
        sessionCount: entry.sessionIds.size,
      };
    })
    .sort((a, b) => b.totalPassages - a.totalPassages);
  }

function formatDuration(totalMinutes: number): string {
  const totalSeconds = totalMinutes * 60;
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = Math.round(totalSeconds % 60);

  if (days > 0) return `${days}d${hours > 0 ? ` ${hours}h` : ""}`;
  if (hours > 0) return `${hours}h${mins > 0 ? ` ${mins} min` : ""}`;
  if (mins > 0) return `${mins} min${secs > 0 ? ` ${secs} sec` : ""}`;
  return `${secs} sec`;
}

function scoreColor(score: number, t: Theme) {
  if (score >= 90) return { color: t.colors.success };
  if (score >= 75) return { color: t.colors.warning };
  return { color: t.colors.danger };
}

function makeStyles(t: Theme) {
  return StyleSheet.create({
    grid: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 12,
    },

    statCard: {
      width: "48%",
      backgroundColor: t.colors.surface,
      borderRadius: 18,
      borderWidth: 1,
      borderColor: t.colors.border,
      padding: 10,
      minHeight: 96,
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
    },
    statCardFull: {
      width: "100%",
      justifyContent: "space-between",
      paddingHorizontal: 16,
      paddingVertical: 16,
      minHeight: 116,
    },
    statCardPressed: {
      opacity: 0.9,
    },
    statCardLead: {
      flexDirection: "row",
      alignItems: "center",
      gap: 14,
      flex: 1,
      justifyContent: "flex-start",
    },
    statCardMeta: {
      flex: 1,
    },

    iconBubble: {
      width: 42,
      height: 42,
      borderRadius: 21,
      alignItems: "center",
      justifyContent: "center",
    },
    iconBubbleLarge: {
      width: 48,
      height: 48,
      borderRadius: 24,
    },
    iconBubbleSuccess: {
      backgroundColor: "rgba(46,125,50,0.12)",
    },
    iconBubblePrimary: {
      backgroundColor: t.colors.primarySoft,
    },
    iconBubbleInfo: {
      backgroundColor: "rgba(30,102,245,0.14)",
    },
    iconBubbleWarning: {
      backgroundColor: "rgba(176,137,0,0.14)",
    },
    iconBubbleGold: {
      backgroundColor: "rgba(245,158,11,0.22)",
    },
    iconBubbleSilver: {
      backgroundColor: "rgba(148,163,184,0.22)",
    },
    iconBubbleBronze: {
      backgroundColor: "rgba(180,83,9,0.18)",
    },
    iconBubbleMuted: {
      backgroundColor: t.colors.surface2,
    },

    value: {
      fontSize: 20,
      fontWeight: "900",
      color: t.colors.text,
      flexShrink: 1,
    },
    valueLarge: {
      fontSize: 30,
      minWidth: 110,
      textAlign: "right",
    },
    labelWide: {
      fontSize: 15,
      fontWeight: "700",
      color: t.colors.text,
    },
    label: {
      marginTop: 2,
      fontSize: 12,
      fontWeight: "600",
      color: t.colors.textMuted,
    },
    sublabelWide: {
      marginTop: 4,
      fontSize: 13,
      fontWeight: "600",
      color: t.colors.textMuted,
    },
    sublabel: {
      marginTop: 4,
      fontSize: 12,
      fontWeight: "600",
      color: t.colors.textMuted,
    },

    breakdownCard: {
      padding: 14,
      flexDirection: "row",
      gap: 10,
      flexWrap: "wrap",
    },
    breakdownPill: {
      flex: 1,
      minWidth: 92,
      borderRadius: 14,
      paddingVertical: 14,
      paddingHorizontal: 10,
      alignItems: "center",
    },
    breakdownExcellent: {
      backgroundColor: "rgba(46,125,50,0.15)",
    },
    breakdownGood: {
      backgroundColor: "rgba(245,158,11,0.15)",
    },
    breakdownNeedsWork: {
      backgroundColor: "rgba(239,68,68,0.15)",
    },
    breakdownValue: {
      fontSize: 20,
      fontWeight: "900",
      color: t.colors.text,
    },
    breakdownLabel: {
      marginTop: 4,
      fontSize: 11,
      fontWeight: "700",
      color: t.colors.textMuted,
      textAlign: "center",
    },

    languageCard: {
      marginTop: 0,
      padding: 14,
    },
    languageHeaderRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "flex-start",
      gap: 12,
    },
    languageHeaderCopy: {
      flex: 1,
    },
    languageTitle: {
      fontSize: 18,
      fontWeight: "800",
      color: t.colors.text,
    },
    languageSubtitle: {
      marginTop: 4,
      fontSize: 12,
      fontWeight: "600",
      color: t.colors.textMuted,
    },
    languageAvgPill: {
      backgroundColor: t.colors.primarySoft,
      borderRadius: 999,
      paddingHorizontal: 10,
      paddingVertical: 6,
      alignSelf: "flex-start",
    },
    languageAvg: {
      fontSize: 13,
      fontWeight: "800",
      color: t.colors.primary,
    },
    languageStatRow: {
      marginTop: 14,
      flexDirection: "column",
      gap: 10,
    },
    languageMiniStat: {
      backgroundColor: t.colors.surface2,
      borderRadius: 12,
      paddingVertical: 12,
      paddingHorizontal: 12,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 12,
    },
    languageMiniMeta: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      flex: 0.9,
      minWidth: 0,
    },
    languageMiniIcon: {
      color: t.colors.textMuted,
    },
    languageMiniValueWrap: {
      flex: 1.1,
      alignItems: "flex-end",
      minWidth: 0,
    },
    languageMiniValue: {
      fontSize: 16,
      fontWeight: "900",
      color: t.colors.text,
      textAlign: "right",
      flexShrink: 1,
      width: "100%",
    },
    languageMiniDetail: {
      marginTop: 4,
      fontSize: 11,
      fontWeight: "600",
      color: t.colors.textMuted,
      textAlign: "right",
      width: "100%",
    },
    languageMiniLabel: {
      flex: 1,
      fontSize: 11,
      fontWeight: "700",
      color: t.colors.textMuted,
      textTransform: "uppercase",
      letterSpacing: 0.5,
    },

    recentCard: {
      marginTop: 0,
      padding: 16,
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
    },
    recentTitle: {
      fontSize: 15,
      fontWeight: "800",
      color: t.colors.text,
    },
    recentMeta: {
      marginTop: 4,
      fontSize: 12,
      fontWeight: "600",
      color: t.colors.textMuted,
    },
    recentScoreWrap: {
      alignItems: "flex-end",
      minWidth: 60,
    },
    recentScore: {
      fontSize: 20,
      fontWeight: "900",
    },
    recentScoreLabel: {
      marginTop: 2,
      fontSize: 11,
      fontWeight: "700",
      color: t.colors.textMuted,
    },

    emptyCard: {
      alignItems: "center",
      paddingVertical: 28,
      paddingHorizontal: 20,
    },
    emptyTitle: {
      marginTop: 10,
      fontSize: 17,
      fontWeight: "800",
      color: t.colors.text,
    },
    emptyText: {
      marginTop: 6,
      fontSize: 13,
      fontWeight: "600",
      color: t.colors.textMuted,
      textAlign: "center",
      lineHeight: 20,
    },
  });
}
