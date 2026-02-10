import React from "react";
import {
  View,
  Text,
  Pressable,
  ScrollView,
  StyleSheet,
} from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { AuthStackParams } from "../../navigation/types";

type PassageDetailScreenProps = NativeStackScreenProps<
  AuthStackParams,
  "PassageDetail"
>;

export default function PassageDetailScreen({
  navigation,
  route,
}: PassageDetailScreenProps) {
  const { passageId, title, languageCode, difficulty, excerpt, fullText } = route.params;

  return (
    <ScrollView style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <Pressable onPress={() => navigation.goBack()}>
          <Text style={styles.backButton}>← Back</Text>
        </Pressable>
        <Text style={styles.headerTitle}>{title}</Text>
      </View>

      {/* Passage Info */}
      <View style={styles.infoSection}>
        <View style={styles.badgeRow}>
          <View style={styles.languageBadge}>
            <Text style={styles.badgeText}>{languageCode}</Text>
          </View>
          <View style={[
            styles.difficultyBadge,
            difficulty === "easy" && styles.difficultyEasy,
            difficulty === "medium" && styles.difficultyMedium,
            difficulty === "hard" && styles.difficultyHard,
          ]}>
            <Text style={[
              styles.badgeText,
              difficulty === "easy" && styles.difficultyEasyText,
              difficulty === "medium" && styles.difficultyMediumText,
              difficulty === "hard" && styles.difficultyHardText,
            ]}>
              {difficulty}
            </Text>
          </View>
        </View>
      </View>

      {/* Passage Text */}
      <View style={styles.contentSection}>
        <Text style={styles.sectionTitle}>Passage</Text>
        <Text style={styles.passageText}>{excerpt || fullText}</Text>
      </View>

      {/* Start Practice Button */}
      <Pressable
        style={styles.startButton}
        onPress={() => {
          // TODO: Navigate to practice screen with selected passage
          // navigation.navigate("Practice", { passageId });
        }}
      >
        <Text style={styles.startButtonText}>🎙️ Start Practice</Text>
      </Pressable>

      <View style={{ height: 40 }} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#f5f5f5",
  },
  header: {
    paddingHorizontal: 16,
    paddingVertical: 16,
    backgroundColor: "#fff",
    borderBottomWidth: 1,
    borderBottomColor: "#eee",
  },
  backButton: {
    fontSize: 16,
    color: "#007AFF",
    fontWeight: "600",
    marginBottom: 12,
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: "700",
    color: "#000",
  },
  infoSection: {
    paddingHorizontal: 16,
    paddingVertical: 16,
    backgroundColor: "#fff",
    marginTop: 8,
  },
  badgeRow: {
    flexDirection: "row",
    gap: 8,
  },
  languageBadge: {
    backgroundColor: "#E0E7FF",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 6,
  },
  difficultyBadge: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 6,
  },
  difficultyEasy: {
    backgroundColor: "#d4edda",
  },
  difficultyMedium: {
    backgroundColor: "#fff3cd",
  },
  difficultyHard: {
    backgroundColor: "#f8d7da",
  },
  badgeText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#007AFF",
  },
  difficultyEasyText: {
    color: "#155724",
  },
  difficultyMediumText: {
    color: "#856404",
  },
  difficultyHardText: {
    color: "#721c24",
  },
  contentSection: {
    paddingHorizontal: 16,
    paddingVertical: 16,
    backgroundColor: "#fff",
    marginTop: 8,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#000",
    marginBottom: 12,
  },
  passageText: {
    fontSize: 14,
    lineHeight: 22,
    color: "#333",
  },
  startButton: {
    marginHorizontal: 16,
    marginTop: 24,
    backgroundColor: "#007AFF",
    borderRadius: 8,
    paddingVertical: 16,
    alignItems: "center",
  },
  startButtonText: {
    fontSize: 16,
    fontWeight: "600",
    color: "#fff",
  },
});
