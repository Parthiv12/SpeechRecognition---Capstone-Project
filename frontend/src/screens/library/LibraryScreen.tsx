import React, { useCallback, useMemo, useState } from "react";
import {
  View,
  Text,
  Pressable,
  FlatList,
  StyleSheet,
  TextInput,
  Alert,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "@react-navigation/native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { AuthStackParams } from "../../navigation/types";
import { PassageAttempt } from "../../navigation/types";
import { useTheme } from "../../theme/useTheme";
import { api } from "../../api";

type LibraryScreenProps = NativeStackScreenProps<AuthStackParams, "Library">;

type Passage = {
  id: number;
  title: string;
  languageCode: string;
  reference_passage_id: number;
  source: string;
  difficulty: "easy" | "challenging";
  excerpt: string;
  reference_audio_uri?: string;
  fullText?: string;
  accuracy?: number; // Only set if there are attempts for this passage
};

type DifficultyFilter = "all" | "easy" | "challenging";

type LibraryPassageApi = {
  reference_passage_id: number;
  title: string;
  passage_text: string;
  language_code: string;
  source: string;
  audio_url?: string | null;
};

const difficultyStyleMap = {
  easy: "difficultyEasy",
  challenging: "difficultyChallenging",
} as const;

export default function LibraryScreen({ navigation, route }: LibraryScreenProps) {
  const t = useTheme();
  const styles = useMemo(() => makeStyles(t), [t]);

  const [searchQuery, setSearchQuery] = useState("");
  const [difficultyFilter, setDifficultyFilter] = useState<DifficultyFilter>("all");
  const [passagesFromApi, setPassagesFromApi] = useState<LibraryPassageApi[]>([]);
  const [isLoadingPassages, setIsLoadingPassages] = useState(false);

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

  const loadLibraryPassages = useCallback(async () => {
    setIsLoadingPassages(true);
    try {
      const res = await api.get("/reference_passages", {
        params: { session_id: sessionId },
      });
      setPassagesFromApi(res.data?.passages ?? []);
    } catch (err) {
      console.log("Failed to fetch library passages:", err);
      Alert.alert("Could not load passages", "Please try again.");
    } finally {
      setIsLoadingPassages(false);
    }
  }, [sessionId]);

  useFocusEffect(
    useCallback(() => {
      loadLibraryPassages();
    }, [loadLibraryPassages])
  );

  const navigateToRecord = (item: Passage) => {
    navigation.navigate("RecordingScreen", {
      title: item.title,
      text: item.fullText || item.excerpt,
      sessionId,
      durationMs,
      dateLabel: sessionDateLabel,
      reference_audio_uri: item.reference_audio_uri ?? "",
      passageAttemptList,
      languageCode,
      score,
      avgScorePercent,
      passageCount: passageCount + 1,
      reference_passage_id: item.reference_passage_id,
    });
  };

  const handleDeleteCustomPassage = (item: Passage) => {
    Alert.alert(
      "Delete custom passage",
      "This removes it from your library. It will still appear in past session history.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            try {
              await api.delete(`/reference_passages/${item.reference_passage_id}`);
              await loadLibraryPassages();
            } catch (err) {
              console.log("Failed to delete custom passage:", err);
              Alert.alert("Could not delete passage", "Please try again.");
            }
          },
        },
      ]
    );
  };

  const isUserUploadedPassage = (source: string) =>
    String(source || "").trim().toLowerCase() === "user";

  const handleDeleteCustomPassage = (item: Passage) => {
    Alert.alert(
      "Delete custom passage",
      "This removes it from your library. It will still appear in past session history.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            try {
              await api.delete(`/reference_passages/${item.reference_passage_id}`);
              await loadLibraryPassages();
            } catch (err) {
              console.log("Failed to delete custom passage:", err);
              Alert.alert("Could not delete passage", "Please try again.");
            }
          },
        },
      ]
    );
  };

  const isUserUploadedPassage = (source: string) =>
    String(source || "").trim().toLowerCase() === "user";

  const EASY_THRESHOLD = 80;

  const basePassages = useMemo(
    () => [
      {
        id: "p1",
        title: "The Gettysburg Address",
        languageCode: "EN",
        reference_passage_id: 2,
        excerpt:
          "Four score and seven years ago our fathers brought forth on this continent, a new nation, conceived in Liberty, and dedicated to the proposition that all men are created equal...",
        fullText:
          "Four score and seven years ago our fathers brought forth on this continent, a new nation, conceived in Liberty, and dedicated to the proposition that all men are created equal. Now we are engaged in a great civil war, testing whether that nation, or any nation so conceived and so dedicated, can long endure. We are met on a great battle-field of that war. We have come to dedicate a portion of that field, as a final resting place for those who here gave their lives that that nation might live. It is altogether fitting and proper that we should do this.",
      },
    ],
    []
  );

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

    return passagesFromApi.map((passage) => {
      const scoresForPassage = attemptsByTitle[passage.title] ?? [];
      const hasAttempts = scoresForPassage.length > 0;
      
      let difficulty: "easy" | "challenging";
      let accuracy: number | undefined;
      
      if (hasAttempts) {
        const performanceScore = 
          scoresForPassage.reduce((sum, value) => sum + value, 0) / scoresForPassage.length;
        accuracy = Math.round(performanceScore);
        difficulty = performanceScore >= EASY_THRESHOLD ? "easy" : "challenging";
      } else {
        // Default new passages to "challenging"
        difficulty = "challenging";
        accuracy = undefined;
      }

      return {
        id: passage.reference_passage_id,
        title: passage.title,
        languageCode: (passage.language_code || "").toUpperCase(),
        reference_passage_id: passage.reference_passage_id,
        source: passage.source,
        source: passage.source,
        excerpt: passage.passage_text,
        fullText: passage.passage_text,
        reference_audio_uri: passage.audio_url || "",
        difficulty,
        accuracy,
      };
    });
  }, [avgScorePercent, passageAttemptList, passagesFromApi]);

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
        <Text style={[styles.difficulty, styles[difficultyStyleMap[item.difficulty]]]}>
          {item.difficulty.charAt(0).toUpperCase() + item.difficulty.slice(1)}
        </Text>
        <Text style={[styles.difficulty, styles[difficultyStyleMap[item.difficulty]]]}>
          {item.difficulty.charAt(0).toUpperCase() + item.difficulty.slice(1)}
        </Text>
      </View>

      <Text style={styles.passageExcerpt} numberOfLines={2}>
        {item.excerpt}
      </Text>

      <View style={styles.passageFooter}>
        {isUserUploadedPassage(item.source) ? (
          <Pressable
            onPress={(event) => {
              event.stopPropagation();
              handleDeleteCustomPassage(item);
            }}
            style={({ pressed }) => [
              styles.trashIconBtn,
              pressed && { opacity: 0.7 },
            ]}
          >
            <Ionicons name="trash-outline" size={18} color={t.colors.text} />
          </Pressable>
        ) : null}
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
        keyExtractor={(item) => String(item.id)}
        renderItem={renderPassage}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        ItemSeparatorComponent={() => <View style={{ height: 8 }} />}
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Text style={styles.emptyText}>
              {isLoadingPassages ? "Loading passages..." : "No passages found"}
            </Text>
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
      alignItems: "center",
      marginBottom: 8,
    },
    passageTitle: { fontSize: 16, fontWeight: "600", color: t.colors.text, flex: 1, paddingRight: 10 },
    passageExcerpt: { fontSize: 13, color: t.colors.textMuted, lineHeight: 18, marginBottom: 12 },

    passageFooter: { flexDirection: "row", justifyContent: "flex-end" },
    trashIconBtn: {
      padding: 4,
      alignItems: "center",
      justifyContent: "center",
    },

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