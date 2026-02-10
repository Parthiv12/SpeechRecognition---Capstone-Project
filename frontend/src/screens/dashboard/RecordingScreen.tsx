//Written by Ariq Chowdhury

import React, { useRef, useState } from 'react';
import { View, Text, ScrollView, StyleSheet, Pressable } from 'react-native';
import { SafeAreaView } from "react-native-safe-area-context";
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import { AuthStackParams, WordStatus } from '../../navigation/types';
import { MaterialIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PracticeSession } from '../../navigation/types';


type NavigationProp = NativeStackScreenProps<
    AuthStackParams,
    "RecordingScreen"
>;


export default function RecordingScreen({navigation, }: NavigationProp) {
    const insets = useSafeAreaInsets();
    const [recording, setRecording] = useState(false);
    const [isPlaying, setIsPlaying] = useState(false);
    const [currentWord, setCurrentWord] = useState<number | null>(null);
    const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null); 
    const [isFinished, setIsFinished] = useState(false);

    const text = "Four score and seven years ago our fathers brought forth on this continent"; 
    const words = text.split(" ");

    type wordStatus = "pending" | "active" | "correct" | "partial" | "incorrect";
    const [wordStatus, setWordStatus] = useState<wordStatus[]>(
        words.map(() => "pending")
    );
    const session: PracticeSession = {
        id: "sess1",
        dateLabel: "February 05, 2026",
        durationMin:5,
        passagesCount: 1,
        avgScorePercent: 66,
        languageTags: ["EN"],
        passages: [],
    };
   
   
    const randStatus = (): wordStatus => {
        const random = Math.random();
        if (random < 0.25) return "incorrect";
        if (random < 0.55) return "partial";
        return "correct";
    }

    

    const handleRecord = async () => {
        if (recording) {
            setRecording(false);
            stopAssess();
            setCurrentWord(null);
        } else {
            setRecording(true);
            assessWords();
        }
    };

    const handlePlayAudio = async () => {
        if (isPlaying) return;
        setIsPlaying(true);
    }

    const stopAssess = () => {
        if (intervalRef.current) {
            clearInterval(intervalRef.current);
            intervalRef.current = null;
        }
        setIsFinished(true);
    }

    const assessWords = () => {
        setCurrentWord(0);
        let index = 0;
        setWordStatus((prev) => {
            const copy = [...prev];
            copy[0] = "active";
            return copy;
        });
        intervalRef.current = setInterval(() => {
            setWordStatus((prev) => {
                const copy = [...prev];
            
            if (index >= 0) {
                copy[index] = randStatus();
            }
            index += 1;
            setCurrentWord(index);

            if (index < copy.length) {
                copy[index] = "active";
            } else {
                stopAssess();
            }

            return copy;
        });
            if (index >= words.length - 1) {
                stopAssess();
                setRecording(false);
                setIsFinished(true);
            }
        }, 400);
    };

    const initialScreen = {
        recording: false,
        audioUri: null,
        transcript: "",
        score: null,
    };
    const [state, setState] = useState(initialScreen);

    const refresh = async () => {
        stopAssess();
        setRecording(false);
        setCurrentWord(null);
        setWordStatus(words.map(() => "pending" as wordStatus));
        setIsPlaying(false);
        setState(initialScreen);
        setIsFinished(false);
    };

    return (
        <>
        <View style={{ flex: 1}}>
            <View style={[styles.header, {paddingTop: insets.top}]}>
                <Pressable
                style={styles.backButton}
                onPress={() => navigation.goBack()}
                >
                    <Text style={styles.backButtonText}>←</Text>
                </Pressable>
                <Text style={styles.title}>The Gettysburg Address</Text>
                <Pressable
                style={styles.backButton}
                onPress={() => refresh()}
                >
                    <MaterialIcons name='refresh' size={24} color={"#585858"} />
                </Pressable>
            </View>
            <SafeAreaView style={styles.container} edges={[]}>
                <View style={styles.scrollFix}>
                    <ScrollView
                    style={styles.scroll}
                    contentContainerStyle={styles.scrollContent}
                    showsVerticalScrollIndicator={false}
                    >
                        <View style={styles.passage}>
                            {words.map((word, i) => (
                                <Text key={i} style={[
                                    styles.word,
                                    wordStatus[i] === "active" && styles.wordActive,
                                    wordStatus[i] === "correct" && styles.wordCorrect,
                                    wordStatus[i] === "partial" && styles.wordPartial,
                                    wordStatus[i] === "incorrect" && styles.wordIncorrect,
                                ]}>
                                    {word}
                                </Text>
                            ))}
                        </View>
                        {isFinished && (
                            <>
                            <View style={styles.resultBody}>
                                <Text style={styles.resultHead}>66%</Text>
                                <Text style={styles.resultText}>20 out of 30 words correct</Text>
                            </View>
                            <View style={styles.errorBreakdown}>
                                <Text style={styles.errorTitle}>Error Breakdown</Text>
                                <View style={styles.grid}>
                                    <View style={[styles.stats, styles.correct]}>
                                        <Text style={styles.label}>Correct</Text>
                                        <Text style={styles.valueCorrect}>20</Text>
                                    </View>
                                
                                    <View style={[styles.stats, styles.mispronounced]}>
                                        <Text style={styles.label}>Mispronounced</Text>
                                        <Text style={styles.valueRed}>7</Text>
                                    </View>

                                    <View style={[styles.stats, styles.skipped]}>
                                        <Text style={styles.label}>Skipped</Text>
                                        <Text style={styles.valueOrange}>2</Text>
                                    </View>

                                    <View style={[styles.stats, styles.timing]}>
                                        <Text style={styles.label}>Timing</Text>
                                        <Text style={styles.valueYellow}>1</Text>
                                    </View>
                                </View>
                            </View>
                            </>)}
                        </ScrollView>
                    </View>
                </SafeAreaView>
                    {isFinished && (
                    <>
                    <View style={[styles.footerDone, {paddingTop: insets.bottom}]}>
                        <Pressable
                        style={styles.backButton}
                        onPress={() => navigation.goBack()}
                        >
                            <Text style={styles.tryAnotherText}>
                                Try Another Passage
                            </Text>
                        </Pressable>
                        <Pressable
                        style={styles.endSession}
                        onPress={() => navigation.navigate("SessionDetails", {session})}
                        >
                            <Text style={styles.endSessionText}>
                                End Session
                            </Text>
                        </Pressable>
                    </View>
                </>)}
            
            {!isFinished && (
                <View style={[styles.footer, {paddingTop: insets.bottom}]}>
                    <Pressable
                    style={styles.backButton}
                    onPress={handlePlayAudio}
                    disabled={isPlaying}
                    >
                        <Text style={styles.playAudio}>
                            ▶  Play Reference Audio
                        </Text>
                    </Pressable>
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

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: "#f5f5f5",
        justifyContent: "flex-start",
        padding: 16
    },
    scroll: {
        flex: 1
    },
    scrollFix: {
        flex: 1
    },
    scrollContent: {
        paddingBottom: 1
    },
    tryAnotherText: {
        backgroundColor: "#065cdc",
        paddingVertical: 18,
        marginBottom: 4,
        padding: 12,
        borderRadius: 12,
        paddingHorizontal: 84,
        color: "#fff"
    },
    endSession: {
        backgroundColor: "#585858",
        padding: 12,
        paddingTop: 16,
        paddingBottom: 16,
        marginBottom: 4,
        borderRadius: 12,
        paddingHorizontal: 120,
        paddingVertical: 8,
    },
    endSessionText: {
        color: "#fff"
    },
    errorTitle: {
        fontSize: 18,
        fontWeight: "600",
        marginBottom: 6
    },
    errorBreakdown: {
        marginTop: 12,
        backgroundColor: "#fff",
        padding: 16,
        borderRadius: 12
    },
    grid: {
        flexDirection: "row",
        flexWrap: "wrap",
        justifyContent: "space-between",
        gap: 12
    },
    stats: {
        width: "48%",
        borderRadius: 14,
        padding: 16
    },
    label: {
        fontSize: 14,
        marginBottom: 6
    },
    correct: {
        backgroundColor: "#ECFDF3"
    },
    mispronounced: {
        backgroundColor: "#FEF2F2"
    },
    skipped: {
        backgroundColor: "#FFF7ED"
    },
    timing: {
        backgroundColor: "#FEFCE8"
    },
    resultBody: {
        marginTop: 12,
        flexDirection: "column",
        backgroundColor: "#065cdc",
        borderRadius: 12,
        padding: 12,
        alignItems: "center"
    },
    valueCorrect: {
        fontSize: 22,
        fontWeight: "700",
        color: "#16A34A",
    },
    valueRed: {
        fontSize: 22,
        fontWeight: "700",
        color: "#DC2626",
    },
    valueOrange: {
        fontSize: 22,
        fontWeight: "700",
        color: "#EA580C",
    },
    valueYellow: {
        fontSize: 22,
        fontWeight: "700",
        color: "#CA8A04",
    },
    resultHead: {
        fontSize: 24,
        color: "#fff"
    },
    resultText: {
        color: "#fff",
        fontSize: 12
    },
    playAudio: {
        backgroundColor: "#f5f5f5",
        padding: 12,
        borderRadius: 12,
        paddingHorizontal: 70,
        marginBottom: 12,
        fontSize: 18
    },
    stopRecordAudio: {
        backgroundColor: "#585858",
        padding: 12,
        paddingTop: 16,
        paddingBottom: 16,
        marginBottom: 4,
        borderRadius: 12,
        paddingHorizontal: 100,
        paddingVertical: 8,
    },
    wordActive: {
        backgroundColor: "#fff59d", 
    },
    wordCorrect: {
        backgroundColor: "#c8e6c9", 
    },
    wordPartial: {
        backgroundColor: "#ffe0b2", 
    },
    wordIncorrect: {
        backgroundColor: "#ffcdd2", 
    },
    recordText: {
        color: "#fff",
        fontSize: 17,
    },
    recordAudio: {
        backgroundColor: "#f70707",
        paddingVertical: 8,
        marginBottom: 4,
        padding: 12,
        borderRadius: 12,
        paddingHorizontal: 84
    },
    passage: {
        borderRadius: 12,
        flexDirection: "row",
        flexWrap: "wrap",
        backgroundColor: "#fff",
        padding: 16,
        overflow: "hidden"
    },
    word: {
        marginRight: 12,
        fontSize: 16,
        lineHeight: 30,
        borderRadius: 6,
        padding: 4,
        marginBottom: 8
    },
    header: {
        flexDirection: "row",
        alignItems: "center",
        paddingHorizontal: 16,
        paddingVertical: 12,
        backgroundColor: "#fff",
        borderBottomWidth: 1,
        borderBottomColor: "#eee",
    },
    footer: {
        backgroundColor: "#fff",
        paddingBottom: 20,
        flexDirection: "column",
        alignItems: "center"
    },
    footerDone: {
        backgroundColor: "#fff",
        paddingBottom: 20,
        flexDirection: "column",
        alignItems: "center"
    },
    title: {
        flex: 1,
        textAlign: "center",
        fontSize: 16,
        fontWeight: "600",
        paddingHorizontal: 18
    },
    backButton: {
        paddingVertical: 8,
    },
    backButtonText: {
        fontSize: 16,
        color: "#585858",
        fontWeight: "600",
    },

});
