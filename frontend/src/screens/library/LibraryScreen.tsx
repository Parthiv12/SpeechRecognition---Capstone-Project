// LibraryScreen.tsx
import React, { useMemo, useState } from "react";
import {
  View,
  Text,
  Pressable,
  FlatList,
  StyleSheet,
  TextInput,
} from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { AuthStackParams } from "../../navigation/types";
import { PassageAttempt } from "../../navigation/types";
import { useTheme } from "../../theme/useTheme";

type LibraryScreenProps = NativeStackScreenProps<AuthStackParams, "Library">;

type Passage = {
  id: string;
  title: string;
  languageCode: string;
  reference_passage_id: number;
  difficulty: "easy" | "challenging";
  excerpt: string;
  fullText?: string;
};

type DifficultyFilter = "all" | "easy" | "challenging";

const difficultyStyleMap = {
  easy: "difficultyEasy",
  challenging: "difficultyChallenging",
} as const;

export default function LibraryScreen({ navigation, route }: LibraryScreenProps) {
  const t = useTheme();
  const styles = useMemo(() => makeStyles(t), [t]);

  const [searchQuery, setSearchQuery] = useState("");
  const [difficultyFilter, setDifficultyFilter] = useState<DifficultyFilter>("all");

  const {
    sessionDateLabel = "",
    durationMs = 0,
    passageCount = 1,
    avgScorePercent = 0,
    score = [],
    sessionId,
    languageCode,
  } = route.params!;

  const [passageAttemptList] = useState<PassageAttempt[]>(
    route.params?.passages ?? []
  );

  const selectedLanguage = languageCode;

  const navigateToRecord = (item: Passage) => {
    navigation.navigate("RecordingScreen", {
      title: item.title,
      text: item.excerpt,
      sessionId,
      durationMs,
      dateLabel: sessionDateLabel,
      reference_audio_uri: "",
      passageAttemptList,
      languageCode,
      score,
      avgScorePercent,
      passageCount: passageCount + 1,
      reference_passage_id: item.reference_passage_id,
    });
  };

  const basePassages = useMemo(
    () => [
      {
        id: "p1",
        title: "The Gettysburg Address",
        languageCode: "EN",
        reference_passage_id: 2,
        excerpt:
          "Four score and seven years ago our fathers brought forth on this continent, a new nation, conceived in Liberty, and dedicated to the proposition that all men are created equal...",
      },
      {
        id: "p2",
        title: "El Quijote (fragmento)",
        languageCode: "ES",
        reference_passage_id: 2,
        excerpt:
          "En un lugar de la Mancha de cuyo nombre no quiero acordarme, no ha mucho tiempo que vivía un hidalgo de los de lanza en astillero, adarga antigua, rocín flaco y galgo corredor...",
      },
      {
        id: "p3",
        title: "Le Petit Prince",
        languageCode: "FR",
        reference_passage_id: 2,
        excerpt:
          "Lorsque j'avais six ans, j'ai vu, une fois, une magnifique image, dans un livre sur la Forêt Vierge qui s'appelait 'Histoires Vécues'...",
      },
      {
        id: "p4",
        title: "论语选段",
        languageCode: "ZH",
        reference_passage_id: 2,
        excerpt:
          "子曰：学而时习之，不亦说乎？有朋自远方来，不亦乐乎？人不知而不愠，不亦君子乎？",
      },
      {
        id: "p5",
        title: "Die Verwandlung",
        languageCode: "DE",
        reference_passage_id: 2,
        excerpt:
          "Als Gregor Samsa eines Morgens aus unruhigen Träumen erwachte, fand er sich in seinem Bett zu einem ungeheuren Ungeziefer verwandelt...",
      },
      {
        id: "p6",
        title: "Haiku by Matsuo Basho",
        languageCode: "JA",
        reference_passage_id: 2,
        excerpt: "古池や蛙飛び込む水の音",
      },
      {
        id: "p7",
        title: "قصيدة للمتنبي",
        languageCode: "AR",
        reference_passage_id: 2,
        excerpt:
          "الخيل والليل والبيداء تعرفني والسيف والرمح والقرطاس والقلم",
      },
      {
        id: "p8",
        title: "I Have a Dream (excerpt)",
        languageCode: "EN",
        reference_passage_id: 2,
        excerpt:
          "I have a dream that one day this nation will rise up and live out the true meaning of its creed: 'We hold these truths to be self-evident, that all men are created equal.'",
      },
    ],
    []
  );

  const EASY_THRESHOLD = 80;

  const allPassages: Passage[] = useMemo(() => {
    const attemptsByTitle = passageAttemptList.reduce<Record<string, number[]>>(
      (acc, attempt) => {
        if (!acc[attempt.title]) {
          acc[attempt.title] = [];
        }
        acc[attempt.title].push(attempt.scorePercent);
        return acc;
      },
      {}
    );

    return basePassages.map((passage) => {
      const scoresForPassage = attemptsByTitle[passage.title] ?? [];
      const performanceScore =
        scoresForPassage.length > 0
          ? scoresForPassage.reduce((sum, value) => sum + value, 0) /
            scoresForPassage.length
          : avgScorePercent;

      return {
        ...passage,
        difficulty:
          performanceScore >= EASY_THRESHOLD ? "easy" : "challenging",
      };
    });
  }, [avgScorePercent, basePassages, passageAttemptList]);

  const filteredPassages = useMemo(() => {
    let list = allPassages;

    if (selectedLanguage) {
      list = list.filter((p) => p.languageCode === selectedLanguage);
    }

    if (difficultyFilter !== "all") {
      list = list.filter((p) => p.difficulty === difficultyFilter);
    }

    const query = searchQuery.trim().toLowerCase();
    if (!query) return list;
    return list.filter(
      (p) =>
        p.title.toLowerCase().includes(query) ||
        p.excerpt.toLowerCase().includes(query)
    );
  }, [searchQuery, allPassages, selectedLanguage, difficultyFilter]);

  const difficultyOptions: DifficultyFilter[] = ["all", "easy", "challenging"];

  const renderPassage = ({ item }: { item: Passage }) => (
    <Pressable
      style={({ pressed }) => [
        styles.passageCard,
        pressed && styles.passageCardPressed,
      ]}
      onPress={() => navigateToRecord(item)}
    >
      <View style={styles.passageHeader}>
        <Text style={styles.passageTitle}>{item.title}</Text>
      </View>

      <Text style={styles.passageExcerpt} numberOfLines={2}>
        {item.excerpt}
      </Text>

      <View style={styles.passageFooter}>
        <Text style={[styles.difficulty, styles[difficultyStyleMap[item.difficulty]]]}>
          {item.difficulty.charAt(0).toUpperCase() + item.difficulty.slice(1)}
        </Text>
      </View>
    </Pressable>
  );

  return (
    <View style={styles.container}>
      <View style={styles.buttonRow}>
        <Pressable style={[styles.topButton, styles.activeButton]}>
          <Text style={[styles.topButtonText, styles.activeButtonText]}> Library</Text>
        </Pressable>

        <Pressable
          style={styles.topButton}
          onPress={() => navigation.navigate("UploadCustom", { sessionId, languageCode })}
        >
          <Text style={styles.topButtonText}> Upload Custom</Text>
        </Pressable>
      </View>

      <TextInput
        style={styles.searchBar}
        placeholder="Search by passage or passage title..."
        placeholderTextColor={t.colors.textMuted}
        value={searchQuery}
        onChangeText={setSearchQuery}
      />

      <View style={styles.filterRow}>
        {difficultyOptions.map((difficulty) => {
          const active = difficultyFilter === difficulty;

          const getFilterStyle = () => {
            if (difficulty === "all") return active ? styles.filterAllActive : styles.filterBase;
            if (difficulty === "easy") return active ? styles.filterEasyActive : styles.filterEasy;
            return active ? styles.filterChallengingActive : styles.filterChallenging;
          };

          return (
            <Pressable
              key={difficulty}
              style={getFilterStyle()}
              onPress={() => setDifficultyFilter(difficulty)}
            >
              <Text style={[styles.filterButtonText, active && styles.filterButtonTextActive]}>
                {difficulty.charAt(0).toUpperCase() + difficulty.slice(1)}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <FlatList
        data={filteredPassages}
        keyExtractor={(item) => item.id}
        renderItem={renderPassage}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        ItemSeparatorComponent={() => <View style={{ height: 8 }} />}
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Text style={styles.emptyText}>No passages found</Text>
          </View>
        }
      />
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
    topButtonText: { fontSize: 16, fontWeight: "600", color: t.colors.primary },
    activeButton: { backgroundColor: t.colors.primary, borderColor: t.colors.primary },
    activeButtonText: { color: "#fff" },

    listContent: { paddingHorizontal: 16, paddingVertical: 8 },

    searchBar: {
      marginHorizontal: 16,
      marginVertical: 8,
      paddingHorizontal: 12,
      paddingVertical: 10,
      borderRadius: 8,
      backgroundColor: t.colors.surface,
      borderWidth: 1,
      borderColor: t.colors.border,
      fontSize: 16,
      color: t.colors.text,
    },

    passageCard: {
      backgroundColor: t.colors.surface,
      borderRadius: 12,
      padding: 16,
      borderWidth: 1,
      borderColor: t.colors.border,
      shadowColor: "#000",
      shadowOpacity: 0.08,
      shadowRadius: 4,
      shadowOffset: { width: 0, height: 2 },
      elevation: 2,
    },
    passageCardPressed: {
      backgroundColor: t.colors.primarySoft,
      transform: [{ scale: 0.98 }],
      shadowOpacity: 0.15,
      elevation: 4,
    },

    passageHeader: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "flex-start",
      marginBottom: 8,
    },
    passageTitle: { fontSize: 16, fontWeight: "600", color: t.colors.text, flex: 1 },
    passageExcerpt: { fontSize: 13, color: t.colors.textMuted, lineHeight: 18, marginBottom: 12 },

    passageFooter: { flexDirection: "row", justifyContent: "flex-end" },

    difficulty: {
      fontSize: 12,
      fontWeight: "600",
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: 4,
    },
    difficultyEasy: { backgroundColor: "rgba(34,197,94,0.18)", color: t.colors.text },
    difficultyChallenging: { backgroundColor: "rgba(239,68,68,0.18)", color: t.colors.text },

    emptyContainer: { alignItems: "center", justifyContent: "center", paddingVertical: 40 },
    emptyText: { fontSize: 16, color: t.colors.textMuted },

    filterRow: {
      flexDirection: "row",
      paddingHorizontal: 16,
      paddingVertical: 8,
      gap: 8,
    },
    filterBase: {
      flex: 1,
      paddingVertical: 8,
      borderRadius: 6,
      backgroundColor: t.colors.surface,
      borderWidth: 1,
      borderColor: t.colors.border,
      alignItems: "center",
    },
    filterAllActive: {
      flex: 1,
      paddingVertical: 8,
      borderRadius: 6,
      backgroundColor: t.colors.primary,
      borderWidth: 1,
      borderColor: t.colors.primary,
      alignItems: "center",
    },
    filterEasy: {
      flex: 1,
      paddingVertical: 8,
      borderRadius: 6,
      backgroundColor: "rgba(34,197,94,0.12)",
      borderWidth: 1,
      borderColor: "rgba(34,197,94,0.22)",
      alignItems: "center",
    },
    filterEasyActive: {
      flex: 1,
      paddingVertical: 8,
      borderRadius: 6,
      backgroundColor: "rgba(34,197,94,0.26)",
      borderWidth: 1,
      borderColor: "rgba(34,197,94,0.45)",
      alignItems: "center",
    },
    filterChallenging: {
      flex: 1,
      paddingVertical: 8,
      borderRadius: 6,
      backgroundColor: "rgba(239,68,68,0.12)",
      borderWidth: 1,
      borderColor: "rgba(239,68,68,0.22)",
      alignItems: "center",
    },
    filterChallengingActive: {
      flex: 1,
      paddingVertical: 8,
      borderRadius: 6,
      backgroundColor: "rgba(239,68,68,0.26)",
      borderWidth: 1,
      borderColor: "rgba(239,68,68,0.45)",
      alignItems: "center",
    },
    filterButtonText: { fontSize: 12, fontWeight: "600", color: t.colors.textMuted },
    filterButtonTextActive: { color: t.colors.text },
  });
}
