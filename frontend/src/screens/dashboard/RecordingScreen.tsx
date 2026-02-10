//Written by Ariq Chowdhury

import React, { useRef, useState } from 'react';
import { View, Text, ScrollView, StyleSheet, Pressable } from 'react-native';
import { SafeAreaView } from "react-native-safe-area-context";
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import { AuthStackParams, WordStatus } from '../../navigation/types';
import { MaterialIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

type UploadCustomScreenProps = NativeStackScreenProps<
    AuthStackParams,
    "RecordingScreen"
>;



export default function RecordingScreen({navigation, }: UploadCustomScreenProps) {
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
        <SafeAreaView style={styles.container}>
            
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
            {/* {isFinished && (
                <View>
                    <Text style={styles.result}></Text>
                </View>
            )} */}
        </SafeAreaView>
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
        
        </>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: "#f5f5f5",
        justifyContent: "flex-start",
        padding: 16,
    },
    result: {
        color: "#0b0b0b"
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
