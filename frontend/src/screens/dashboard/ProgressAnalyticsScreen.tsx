import React, { useMemo } from "react";
import { View, Text, StyleSheet, ScrollView } from "react-native";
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

  // Added by Angelo: receive full session data so analytics can be more detailed
  const sessions = route.params?.sessions ?? [];

  // Added by Angelo: flatten all passage attempts across sessions
  const allPassages = useMemo(() => {
    return sessions.flatMap((session) => session.passages ?? []);
  }, [sessions]);

  // Added by Angelo: overall stats
  const overallStats = useMemo(() => {
    const totalSessions = sessions.length;

    const totalPracticeMinutes = sessions.reduce(
      (sum, session) => sum + (session.durationMin ?? 0),
      0
    );

    const totalPassages =
      allPassages.length > 0
        ? allPassages.length
        : sessions.reduce((sum, session) => sum + (session.passagesCount ?? 0), 0);

    const overallAvgScore =
      allPassages.length > 0
        ? Math.round(
            allPassages.reduce((sum, passage) => sum + (passage.scorePercent ?? 0), 0) /
              allPassages.length
          )
        : totalSessions > 0
        ? Math.round(
            sessions.reduce((sum, session) => sum + (session.avgScorePercent ?? 0), 0) /
              totalSessions
          )
        : 0;

    const bestScore =
      allPassages.length > 0
        ? Math.max(...allPassages.map((passage) => passage.scorePercent ?? 0))
        : totalSessions > 0
        ? Math.max(...sessions.map((session) => session.avgScorePercent ?? 0))
        : 0;

    return {
      totalSessions,
      totalPracticeMinutes,
      totalPassages,
      overallAvgScore,
      bestScore,
      languageCount: buildLanguageStats(sessions).length,
    };
  }, [sessions, allPassages]);

  // Added by Angelo: score bands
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

  // Added by Angelo: analytics per language
  const languageStats = useMemo(() => {
    return buildLanguageStats(sessions);
  }, [sessions]);

  // Added by Angelo: recent sessions quick view
  const recentSessions = useMemo(() => {
    return sessions.slice(0, 5);
  }, [sessions]);

  // changed total session time duration format -sarah
  // shows whole minutes/seconds instead of decimal minute values
  const minutes = Math.floor(overallStats.totalPracticeMinutes);
  const seconds = Math.round(
    (overallStats.totalPracticeMinutes - minutes) * 60
  );

  const formattedDuration =
    minutes > 0
      ? `${minutes} min${seconds > 0 ? ` ${seconds} sec` : ""}`
      : `${seconds} sec`;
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
            icon="analytics-outline"
            label="Overall Avg Score"
            value={`${overallStats.overallAvgScore}%`}
            bubbleStyle={styles.iconBubbleSuccess}
          />

          <AnalyticsCard
            styles={styles}
            t={t}
            icon="book-outline"
            label="Total Passages"
            value={String(overallStats.totalPassages)}
            bubbleStyle={styles.iconBubblePrimary}
          />

          <AnalyticsCard
            styles={styles}
            t={t}
            icon="calendar-outline"
            label="Total Sessions"
            value={String(overallStats.totalSessions)}
            bubbleStyle={styles.iconBubblePrimary}
          />

          <AnalyticsCard
            styles={styles}
            t={t}
            icon="trophy-outline"
            label="Best Score"
            value={`${overallStats.bestScore}%`}
            bubbleStyle={styles.iconBubbleWarning}
          />

          <AnalyticsCard
            styles={styles}
            t={t}
            icon="time-outline"
            label="Practice Time"
            //value={`${overallStats.totalPracticeMinutes} min`} old decimal display
            value={formattedDuration}
            bubbleStyle={styles.iconBubbleMuted}
          />

          <AnalyticsCard
            styles={styles}
            t={t}
            icon="language-outline"
            label="Languages Practiced"
            value={String(overallStats.languageCount)}
            bubbleStyle={styles.iconBubblePrimary}
          />
        </View>

        <Text style={dashboardStyles.sectionTitle}>Score Breakdown</Text>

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
                <Text style={styles.languageTitle}>{lang.language}</Text>
                <Text style={styles.languageAvg}>{lang.avgScore}% avg</Text>
              </View>

              <View style={styles.languageStatRow}>
                <MiniLanguageStat
                  styles={styles}
                  label="Passages"
                  value={String(lang.totalPassages)}
                />
                <MiniLanguageStat
                  styles={styles}
                  label="Sessions"
                  value={String(lang.sessionCount)}
                />
                <MiniLanguageStat
                  styles={styles}
                  label="Best"
                  value={`${lang.bestScore}%`}
                />
                <MiniLanguageStat
                  styles={styles}
                  label="Time"
                  //value={String(lang.totalDurationMin)}
                  value={lang.totalDurationMin} //sarah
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
                <Text style={styles.recentScoreLabel}>Avg</Text>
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
  bubbleStyle,
}: {
  styles: ReturnType<typeof makeStyles>;
  t: Theme;
  icon: React.ComponentProps<typeof Ionicons>["name"];
  label: string;
  value: string;
  bubbleStyle: object;
}) {
  return (
    <View style={styles.statCard}>
      <View style={[styles.iconBubble, bubbleStyle]}>
        <Ionicons name={icon} size={18} color={t.colors.textMuted} />
      </View>

      <View style={{ flex: 1 }}>
        <Text style={styles.value}>{value}</Text>
        <Text style={styles.label}>{label}</Text>
      </View>
    </View>
  );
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
  label,
  value,
}: {
  styles: ReturnType<typeof makeStyles>;
  label: string;
  value: string;
}) {
  return (
    <View style={styles.languageMiniStat}>
      <Text style={styles.languageMiniValue}>{value}</Text>
      <Text style={styles.languageMiniLabel}>{label}</Text>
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

// Added by Angelo: build analytics grouped by language
function buildLanguageStats(sessions: PracticeSession[]) {
  const languageMap = new Map<string, LanguageStats>();

  sessions.forEach((session) => {
    const fallbackLanguage =
      session.languageTags?.[0] ?? session.passages?.[0]?.languageTag ?? "Unknown";

    const passages = Array.isArray(session.passages) ? session.passages : [];

    if (passages.length > 0) {
      passages.forEach((passage) => {
        const lang = passage.languageTag || fallbackLanguage;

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

        // Added by Angelo: only add session duration once per language per session
        if (!entry.sessionIds.has(session.id)) {
          entry.sessionIds.add(session.id);
          entry.totalDurationMin += session.durationMin ?? 0;
        }
      });
    } else {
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
      entry.totalScore += (session.avgScorePercent ?? 0) * fallbackPassageCount;
      entry.bestScore = Math.max(entry.bestScore, session.avgScorePercent ?? 0);

      if (!entry.sessionIds.has(session.id)) {
        entry.sessionIds.add(session.id);
        entry.totalDurationMin += session.durationMin ?? 0;
      }
    }
  });

//  return Array.from(languageMap.values())   commented out in case we aren't happy with the changes
//    .map((entry) => ({
//      language: entry.language,
//      totalPassages: entry.totalPassages,
//      avgScore:
//        entry.totalPassages > 0
//          ? Math.round(entry.totalScore / entry.totalPassages)
//          : 0,
//      bestScore: entry.bestScore,
//      totalDurationMin: entry.totalDurationMin,
//      sessionCount: entry.sessionIds.size,
//    }))
//    .sort((a, b) => b.totalPassages - a.totalPassages);
//}

  return Array.from(languageMap.values())
    .map((entry) => {
      //adjusted to format each language's accumulated practice time
      //to match the same min/sec display as the rest of the analytics page 
      const minutes = Math.floor(Number(entry.totalDurationMin));
      const seconds = Math.round((Number(entry.totalDurationMin) - minutes) * 60);

      const formattedDuration =
        minutes > 0
          ? `${minutes} min${seconds > 0 ? ` ${seconds} sec` : ""}`
          : `${seconds} sec`;

      return {
        language: getLanguageName(entry.language),
        totalPassages: entry.totalPassages,
        avgScore:
          entry.totalPassages > 0
            ? Math.round(entry.totalScore / entry.totalPassages)
            : 0,
        bestScore: entry.bestScore,
        totalDurationMin: formattedDuration,
        sessionCount: entry.sessionIds.size,
      };
    })
    .sort((a, b) => b.totalPassages - a.totalPassages);
  }


function scoreColor(score: number, t: Theme) {
  if (score >= 90) return { color: t.colors.success };
  if (score >= 75) return { color: t.colors.primary };
  return { color: t.colors.warning };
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
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
    },

    iconBubble: {
      width: 42,
      height: 42,
      borderRadius: 21,
      alignItems: "center",
      justifyContent: "center",
    },
    iconBubbleSuccess: {
      backgroundColor: "rgba(46,125,50,0.12)",
    },
    iconBubblePrimary: {
      backgroundColor: t.colors.primarySoft,
    },
    iconBubbleWarning: {
      backgroundColor: "rgba(176,137,0,0.14)",
    },
    iconBubbleMuted: {
      backgroundColor: t.colors.surface2,
    },

    value: {
      fontSize: 22,
      fontWeight: "900",
      color: t.colors.text,
    },
    label: {
      marginTop: 2,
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
      //backgroundColor: t.colors.success,
      backgroundColor: "rgba(46,125,50,0.15)",
    },
    breakdownGood: {
      //backgroundColor: t.colors.warning,
      backgroundColor: "rgba(245,158,11,0.15)",
    },
    breakdownNeedsWork: {
      //backgroundColor: t.colors.danger,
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
      padding: 10,
    },
    languageHeaderRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
    },
    languageTitle: {
      fontSize: 18,
      fontWeight: "800",
      color: t.colors.text,
    },
    languageAvg: {
      fontSize: 15,
      fontWeight: "800",
      color: t.colors.primary,
    },
    languageStatRow: {
      marginTop: 14,
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 10,
    },
    languageMiniStat: {
      flex: 1,
      minWidth: 70,
      backgroundColor: t.colors.surface2,
      borderRadius: 12,
      paddingVertical: 10,
      paddingHorizontal: 10,
      alignItems: "center",
    },
    languageMiniValue: {
      fontSize: 16,
      fontWeight: "900",
      color: t.colors.text,
    },
    languageMiniLabel: {
      marginTop: 3,
      fontSize: 11,
      fontWeight: "700",
      color: t.colors.textMuted,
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
