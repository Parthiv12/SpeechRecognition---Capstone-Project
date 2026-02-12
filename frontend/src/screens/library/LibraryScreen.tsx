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

type LibraryScreenProps = NativeStackScreenProps<
  AuthStackParams,
  "Library"
>;

type Passage = {
  id: string;
  title: string;
  languageCode: string;
  difficulty: "easy" | "medium" | "hard";
  excerpt: string;
  fullText?: string;
};

const difficultyStyleMap = {
  easy: "difficultyEasy",
  medium: "difficultyMedium",
  hard: "difficultyHard",
} as const;

//export default function LibraryScreen({ navigation }: LibraryScreenProps) {
export default function LibraryScreen({ navigation, route }: LibraryScreenProps) { //added-sarah
  const [searchQuery, setSearchQuery] = useState("");
  const selectedLanguage = route.params?.languageCode; //added-sarah

  const allPassages: Passage[] = useMemo(
    () => [
      {
        id: "p1",
        title: "The Gettysburg Address",
        languageCode: "EN",
        difficulty: "medium",
        excerpt:
          "Four score and seven years ago our fathers brought forth on this continent, a new nation, conceived in Liberty, and dedicated to the proposition that all men are created equal...",
      },
      {
        id: "p2",
        title: "El Quijote (fragmento)",
        languageCode: "ES",
        difficulty: "hard",
        excerpt:
          "En un lugar de la Mancha de cuyo nombre no quiero acordarme, no ha mucho tiempo que vivía un hidalgo de los de lanza en astillero, adarga antigua, rocín flaco y galgo corredor...",
      },
      {
        id: "p3",
        title: "Le Petit Prince",
        languageCode: "FR",
        difficulty: "medium",
        excerpt:
          "Lorsque j'avais six ans, j'ai vu, une fois, une magnifique image, dans un livre sur la Forêt Vierge qui s'appelait 'Histoires Vécues'...",
      },
      {
        id: "p4",
        title: "论语选段",
        languageCode: "ZH",
        difficulty: "hard",
        excerpt:
          "子曰：学而时习之，不亦说乎？有朋自远方来，不亦乐乎？人不知而不愠，不亦君子乎？",
      },
      {
        id: "p5",
        title: "Die Verwandlung",
        languageCode: "DE",
        difficulty: "medium",
        excerpt:
          "Als Gregor Samsa eines Morgens aus unruhigen Träumen erwachte, fand er sich in seinem Bett zu einem ungeheuren Ungeziefer verwandelt...",
      },
      {
        id: "p6",
        title: "Haiku by Matsuo Basho",
        languageCode: "JA",
        difficulty: "easy",
        excerpt: "古池や蛙飛び込む水の音",
      },
      {
        id: "p7",
        title: "قصيدة للمتنبي",
        languageCode: "AR",
        difficulty: "hard",
        excerpt:
          "الخيل والليل والبيداء تعرفني والسيف والرمح والقرطاس والقلم",
      },
      {
        id: "p8",
        title: "I Have a Dream (excerpt)",
        languageCode: "EN",
        difficulty: "medium",
        excerpt:
          "I have a dream that one day this nation will rise up and live out the true meaning of its creed: 'We hold these truths to be self-evident, that all men are created equal.'",
      },
    ],
    []
  );

  const filteredPassages = useMemo(() => { 
    //edited to inclue language selection from previous screen -sarah
    //if (!searchQuery.trim()) return allPassages; 

    //const query = searchQuery.toLowerCase();
    //return allPassages.filter(
    //  (p) =>
    //    p.title.toLowerCase().includes(query) ||
    //    p.excerpt.toLowerCase().includes(query)
    //);

    //Starting with all passages
    let list = allPassages;

    //Filter with the language the user selected in New session setup
    if (selectedLanguage) {
      list = list.filter((p) => p.languageCode === selectedLanguage);
    }

    const query = searchQuery.trim().toLowerCase();
    if (!query) return list;
    return list.filter(
      (p) =>
        p.title.toLowerCase().includes(query) ||
        p.excerpt.toLowerCase().includes(query)
    );
  //}, [searchQuery, allPassages]);
  }, [searchQuery, allPassages, selectedLanguage]);

  const renderPassage = ({ item }: { item: Passage }) => (
    <Pressable
      style={({ pressed }) => [
        styles.passageCard,
        pressed && styles.passageCardPressed,
      ]}
      onPress={() => navigation.navigate("RecordingScreen")}
      //onPress={() => {
        //navigation.navigate("PassageDetail", {  
          //passageId: item.id,
          //title: item.title,
          //languageCode: item.languageCode,
          //difficulty: item.difficulty,
          //excerpt: item.excerpt,
          //fullText: item.fullText || item.excerpt,
      //   });
     //  }}
    >
      <View style={styles.passageHeader}>
        <Text style={styles.passageTitle}>{item.title}</Text>
        {/*
        <View style={styles.languageBadge}>
          <Text style={styles.languageBadgeText}>{item.languageCode}</Text>
        </View>
        */}
      </View>

      <Text style={styles.passageExcerpt} numberOfLines={2}>
        {item.excerpt}
      </Text>

      <View style={styles.passageFooter}>
        <Text
          style={[
            styles.difficulty,
            styles[difficultyStyleMap[item.difficulty]],
          ]}
        >
          {item.difficulty}
        </Text>
      </View>
    </Pressable>
  );

  return (
    <View style={styles.container}>
      <View style={styles.buttonRow}>
        <Pressable style={[styles.topButton, styles.activeButton]}>
          <Text style={styles.topButtonText}> Library</Text>
        </Pressable>
        <Pressable style={styles.topButton} onPress={() => navigation.navigate("UploadCustom")}>
          <Text style={styles.topButtonText}> Upload Custom</Text>
        </Pressable>
      </View>

      <TextInput
        style={styles.searchBar}
        placeholder="Search passages..."
        placeholderTextColor="#999"
        value={searchQuery}
        onChangeText={setSearchQuery}
      />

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

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#f5f5f5",
  },
  header: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: "#fff",
    borderBottomWidth: 1,
    borderBottomColor: "#eee",
  },
  backButton: {
    paddingVertical: 8,
  },
  backButtonText: {
    fontSize: 16,
    color: "#007AFF",
    fontWeight: "600",
  },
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
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: "#ddd",
    alignItems: "center",
  },
  topButtonText: {
    fontSize: 16,
    fontWeight: "600",
    color: "#007AFF",
  },
  activeButton: {
    backgroundColor: "#fff",
    borderColor: "#007AFF",
  },
  listContent: {
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  searchBar: {
    marginHorizontal: 16,
    marginVertical: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 8,
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: "#ddd",
    fontSize: 16,
  },
  passageCard: {
    backgroundColor: "#fff",
    borderRadius: 12,
    padding: 16,
    borderWidth: 2,
    borderColor: "#1E66F5",
    shadowColor: "#000",
    shadowOpacity: 0.08,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  passageCardPressed: {
    backgroundColor: "#E8F1FF",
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
  passageTitle: {
    fontSize: 16,
    fontWeight: "600",
    color: "#000",
    flex: 1,
  },
  languageBadge: {
    backgroundColor: "#e8e8e8",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 4,
    marginLeft: 8,
  },
  languageBadgeText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#666",
  },
  passageExcerpt: {
    fontSize: 13,
    color: "#666",
    lineHeight: 18,
    marginBottom: 12,
  },
  passageFooter: {
    flexDirection: "row",
    justifyContent: "flex-end",
  },
  difficulty: {
    fontSize: 12,
    fontWeight: "600",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 4,
  },
  difficultyEasy: {
    backgroundColor: "#d4edda",
    color: "#155724",
  },
  difficultyMedium: {
    backgroundColor: "#fff3cd",
    color: "#856404",
  },
  difficultyHard: {
    backgroundColor: "#f8d7da",
    color: "#721c24",
  },
  emptyContainer: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 40,
  },
  emptyText: {
    fontSize: 16,
    color: "#999",
  },
});
