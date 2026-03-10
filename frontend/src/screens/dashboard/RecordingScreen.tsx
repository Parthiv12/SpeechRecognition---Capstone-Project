//Entire page is implemented by Ariq Chowdhury
// Angelo cleanup: playback/footer area styling + some small request/layout fixes

import React, { useEffect, useMemo, useRef, useState } from "react";
import { View, Text, ScrollView, StyleSheet, Pressable, Animated, Modal, ActivityIndicator, Alert } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import { AuthStackParams, PracticeSession } from '../../navigation/types';
import { MaterialIcons } from '@expo/vector-icons';
import LiveAudioStream from 'react-native-live-audio-stream';
import type { PassageAttempt } from '../../navigation/types';
import * as SecureStore from "expo-secure-store";
import { ACCESS_TOKEN } from "../../constants";
import { Buffer } from "buffer";
import {
    useAudioRecorder,
    AudioModule,
    RecordingPresets,
    setAudioModeAsync,
    useAudioRecorderState,
    useAudioPlayer
} from 'expo-audio';
import { Audio } from 'expo-av';

// progress bar 
import { BlurView } from 'expo-blur';
import type { Theme } from "../../theme/theme";
import { useTheme } from "../../theme/useTheme";

type NavigationProp = NativeStackScreenProps<
    AuthStackParams,
    "RecordingScreen"
>;


export default function RecordingScreen({navigation, route}: NavigationProp) {

    // Url to connect to backend
    const API_URL = process.env.EXPO_PUBLIC_API_URL;
    // parameters getting passed around from library to recording page to session details
    const { 
        title = "Testing title param", 
        text = "Testing passage text param", 
        reference_audio_uri = "",
        reference_passage_id = 0,
        durationMs = 0, 
        dateLabel = "", 
        passageCount = 0, 
        avgScorePercent = 0,
        score = [],
        sessionId = 0,
        languageCode = "EN",
    } = route.params!;
    const [amtMispronounced, setAmtMispronounced] = useState(0);
    const [correctWordAmt, setCorrectWordAmt] = useState(0);
    const [timingWordAmt, setTimingWordAmt] = useState(0);
    const [skippedWordAmt, setSkippedWordAmt] = useState(0);
    const [addedWordAmt, setAddedWordAmt] = useState(0);
    const [totalWords, setTotalWords] = useState(0);
    const [attemptScore, setAttemptScore] = useState(0);

    // use state for finished user pronounication evaluation
    const [doneEvaluation, setDoneEvaluation] = useState(false);


    //Session detail info needed
    const [avgScore, setAvgScore] = useState(0);
    const [passageAttemptList, setPassageAttemptList] = useState<PassageAttempt[]>(
        route.params?.passageAttemptList ?? []
    );
    const [attemptid, setAttemptid] = useState(0);
    
    // ensures there are no duplicates in passage summaries
    useEffect(() => {
        if (route.params?.passageAttemptList) {
            setPassageAttemptList(route.params.passageAttemptList);
        }
    }, [route.params?.passageAttemptList]);
    
    //score
    const [latestScore, setLatestScore] = useState<number[]>(
        route.params?.score ?? []
    );
    
    //total duration of session
    const [totalDuration, setDurationTotal] = useState(
        route.params?.durationMs ?? 0
    );

    //Avg score calculation
    useEffect(() => {
        if (latestScore.length === 0) {
          setAvgScore(0);
          return;
        }
      
        const total = latestScore.reduce((sum, num) => sum + num, 0);
        const average = total / latestScore.length;
        
        setAvgScore(average);
    }, [latestScore]);
    const lastScore = latestScore.at(-1) ?? 0;


    // Try another passage (navigate to library)
    const handleTryAnother = async () => {
        const attempt: PassageAttempt = {
          id: attemptid,
          title,
          languageTag: languageCode,
          scorePercent: attemptScore,
          accuracyPercent: attemptScore,
          wordsMatched: correctWordAmt,
          wordsTotal: totalWords,
          mispronounced: amtMispronounced,
          skipped: skippedWordAmt,
          added: addedWordAmt,
          timing: timingWordAmt,
        };

        navigation.navigate("Library", {
            sessionId: sessionId,
            durationMs: totalDuration,
            sessionDateLabel: dateLabel,
            passages: [...passageAttemptList, attempt],
            languageCode: languageCode,
            score: latestScore,
            avgScorePercent: avgScore,
            passageCount
        });
    };

    // Navigates to session details screen
    const handleEndSession = async () => {
        const attempt: PassageAttempt = {
            id: attemptid,
            title,
            languageTag: languageCode,
            scorePercent: attemptScore,
            accuracyPercent: attemptScore,
            wordsMatched: correctWordAmt,
            wordsTotal: totalWords,
            mispronounced: amtMispronounced,
            skipped: skippedWordAmt,
            added: addedWordAmt,
            timing: timingWordAmt,
            tokens: []
          };
        
        const finalPassages = [...passageAttemptList, attempt];
        
        const session: PracticeSession = {
            id: sessionId,
            dateLabel,
            durationMin: totalDuration,
            passagesCount: finalPassages.length,
            avgScorePercent: avgScore,
            languageTags: [languageCode],
            passages: finalPassages
        };

        
        
        navigation.navigate("SessionDetails", { session });
    };

    // Asks user if they want to save their attempt if they decide to press go back on this screen.
    const handleGoBack = () => {
        if (duration > 0) {
            Alert.alert(
                "Save Recording",
                "Do you want to save your recording before leaving the page",
                [
                    {
                        text: "Yes",
                        style: "default",
                        onPress: () => {
                            handleTryAnother();
                        }
                    },
                    {
                        text: "No",
                        style: "destructive",
                        onPress: () => {
                            navigation.goBack();
                        },
                    },
                ],
                { cancelable: true}
            );
        } else {
            navigation.goBack();
        }
    }


    // vosk live word highlighting (prototype 3)
    let spokenIndex = 0;
    const socketRef = useRef<WebSocket | null>(null);
    useEffect(() => {
        console.log("Title: ", title);
        console.log("Text: ", text);
        console.log("reference uri: ", reference_audio_uri);
        console.log("durationms: ", durationMs);
        console.log("reference_passage_id: ", reference_passage_id);
        console.log("Date: ", dateLabel);
        console.log("Passage c: ", passageCount);
        console.log("avgScore: ", avgScorePercent);
        console.log("Score: ", score);
        console.log("session id: ", sessionId);
        console.log("lang code: ", languageCode);
        console.log("Passage attempt: ", passageAttemptList)

        if (!API_URL) {
            throw new Error("API URL not configured, double check your frontend/.env");
        }
        const wsConnect = async () => {
            const token = await SecureStore.getItemAsync(ACCESS_TOKEN);
            if (!token) return;

            const socket = new WebSocket(
                `${API_URL.replace("http", "ws") + "/record/audio_stream"}?token=${token}`, 
            );

            socket.onopen = () => {
                console.log("WebSocket connected");
            };

            socket.onerror = (e) => {
                console.log("WebSocket error", e);
            };
            
            socket.onclose = () => {
                console.log("WebSocket closed");
            };

            socket.onmessage = (event) => {
                const data = JSON.parse(event.data);
                if (data.result) {
                    console.log("Result captured: ", data.result);

                } else if (data.partial) {
                    const partial = data.partial;
                    // console.log("VOSK:  ", partial);
                    const split_words = partial.split(" ");
                    console.log("Split words: ", split_words);
                    
                    console.log("last split: ", split_words[split_words.length - 1]);
                    if (split_words[split_words.length - 1] == words[spokenIndex] || split_words[split_words.length - 1] == "for") {
                        console.log("Word match");
                        console.log("Spoken index: ", spokenIndex);
                        setWordStatus((prev) => {
                            const copy = [...prev];
                            console.log("COPY: ", copy);
                            console.log("WORD: ", words[spokenIndex]);
                            copy[spokenIndex] = "active";
                            console.log("copy 0 : ", copy[spokenIndex]);
                            return copy;

                        });
                        spokenIndex++;
                    }
                       
                    

                }
                
                
                
            };

            socketRef.current = socket;

            LiveAudioStream.init({
                sampleRate: 16000,      
                channels: 1,            
                bitsPerSample: 16,      
                bufferSize: 4096,       
                audioSource: 6          
            });
    
        };
        wsConnect();
        
        LiveAudioStream.on("data", (data) => {
            const buffer = Buffer.from(data, "base64");
        
            if (
              socketRef.current &&
              socketRef.current.readyState === WebSocket.OPEN
            ) {
              socketRef.current.send(buffer);
            }
        });
        return () => {
            
            if (socketRef.current) {
                socketRef.current.close();
            }
            socketRef.current = null;
        };
        
    }, []);

    const t = useTheme();
    const styles = useMemo(() => makeStyles(t), [t]);

    const [sound, setSound] = useState<Audio.Sound | null>(null);
    const [duration, setDuration] = useState(0);
    const [minutes, setMinutes] = useState(0);
    const [seconds, setSeconds] = useState<string | null>(null);
    const [isPlayingUser, setIsPlayingUser] = useState(false);
    const [displaySeconds, setDisplaySeconds] = useState(0);
    const [displayMinutes, setDisplayMinutes] = useState(0);
    const [waveFill, setWaveFill] = useState(0);


    const audioRecorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
    const recorderState = useAudioRecorderState(audioRecorder);
    const [userAudioUri, setUserAudioUri] = useState<string | null>(null);

    
    const insets = useSafeAreaInsets();
    
    const [recording, setRecording] = useState(false);
    const [isPlaying, setIsPlaying] = useState(false);
    const [currentWord, setCurrentWord] = useState<number | null>(null);
    
    const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null); 
    const [isFinished, setIsFinished] = useState(false);


    const words = text.split(" ");
    type wordStatus = "pending" | "active" | "correct" | "partial" | "incorrect";
    const [wordStatus, setWordStatus] = useState<wordStatus[]>(
        words.map(() => "pending")
    );
    

    //Alert when user tries to delete their attempt
    const deleteAudioAlert = () => {
        Alert.alert(
            "Delete Recording",
            "Are you sure you want to delete and restart your attempt?",
            [
                {
                    text: "Cancel",
                    style: "cancel"
                },
                {
                    text: "Delete",
                    style: "destructive",
                    onPress: () => {
                        refresh();
                    },
                },
            ],
            { cancelable: true}
        );
    };
   
    // evaluates user pronounciation
    const errorEvaluation = async (uri: string) => {
        const formData = new FormData();

        if (!API_URL) {
            throw new Error("API URL not configured, double check your frontend/.env");
        }
        const token = await SecureStore.getItemAsync(ACCESS_TOKEN);
        if (!token) {
            console.log("token issue: ");
        }
        console.log("inside evaluation");
        

        formData.append("audio", {
            uri: uri,
            type: "audio/m4a",
            name: "user_recording.m4a",
        } as any);

        formData.append("language_code", languageCode);
        formData.append("passage_text", text);
        formData.append("session_id", String(sessionId));
        formData.append("reference_passage_id", String(reference_passage_id));

        const evaluation = await fetch(`${API_URL}/evaluate`, {
            method: "POST",
            body: formData, 
            headers: {
                "Content-Type": "multipart/form-data", Authorization: `Bearer ${token}`
            }
        });
        
        // Edited by Angelo
        if (!evaluation.ok) {
            let message = "Evaluation failed.";
            try {
                const errJson = await evaluation.json();
                message = errJson?.detail || message;
            } catch {
                const errText = await evaluation.text();
                if (errText) message = errText;
            }
            Alert.alert("Recording Error", message);
            
        }
        // ^^

        setDoneEvaluation(true);
    
        const data = await evaluation.json();
        console.log("error data: ", data.final_score);

        setAttemptid(data.final_score.attempt_id);
        setCorrectWordAmt(data.final_score.correct_words);
        setTimingWordAmt(data.final_score.timing_words);
        setSkippedWordAmt(data.final_score.skipped_words);
        setAddedWordAmt(data.final_score.added_words);
        setAmtMispronounced(data.final_score.mispronounced_words);
        setAttemptScore(Math.floor(data.final_score.overall_accuracy));
        setTotalWords(data.final_score.total_words);

        
        return;

    }
    

    
    // Lets user record their attempt
    const handleRecord = async () => {
        if (recording) {
            setRecording(false);
            stopAssess();
            
            await audioRecorder.stop();
            // Vosk
            // LiveAudioStream.stop();


            console.log("Stop recording");
            const uri = audioRecorder.uri;
            if (!uri) return;

            setAudioModeAsync({
                playsInSilentMode: true,
                allowsRecording: false,
            });

            setUserAudioUri(uri);
            const valid = await loadAudio(uri);
            if (!valid) {
                alert("Recording too short");
                return;
            }
            setIsFinished(true);
            setDoneEvaluation(false);
            await errorEvaluation(uri);
            setCurrentWord(null);
        } else {
            // setAudioModeAsync({
            //     playsInSilentMode: true,
            //     allowsRecording: true,
            //     shouldRouteThroughEarpiece: false,
            // });
            await audioRecorder.prepareToRecordAsync();
            setRecording(true);
            audioRecorder.record();
            //For vosk word highlighting

            // LiveAudioStream.start();
            // assessWords();
        }
    };


    //request recording permission
    useEffect(() => {
        (async () => {
            const status = await AudioModule.requestRecordingPermissionsAsync();
            if (!status.granted) {
                Alert.alert("Permission to access microphone was denied");
            }

            setAudioModeAsync({
                playsInSilentMode: true,
                allowsRecording: true,
                shouldRouteThroughEarpiece: false,
            });
        })();
    }, []);

    // loads user audio
    const loadAudio = async (uri: string): Promise<boolean> => {
        console.log("Inside load audio");
        setAudioModeAsync({
            playsInSilentMode: true,
            allowsRecording: false,
            shouldRouteThroughEarpiece: false,
        });
        const { sound: newSound } = await Audio.Sound.createAsync(
            { uri },
            { shouldPlay: false }
        );
        setSound(newSound);
        const status = await newSound.getStatusAsync();

        if (status.isLoaded && status.durationMillis) {
            const duration = status.durationMillis;

            const minutes = Math.floor(duration / 60000); 
            const seconds = Math.floor((duration % 60000) / 1000); 
            setMinutes(minutes); 
            setSeconds(seconds < 10 ? "0" + seconds : seconds.toString());

            if (status.durationMillis < 1000) {
                console.log("recording duration before error: ", status.durationMillis);
                setAudioModeAsync({
                    playsInSilentMode: true,
                    allowsRecording: true,
                    shouldRouteThroughEarpiece: false,
                });
                stopAssess();
                setSound(null);
                setWaveFill(0);
                setDuration(0);
                setUserAudioUri(null);
                setMinutes(0);
                setSeconds(null);
                setDisplayMinutes(0);
                setDisplaySeconds(0);
                setRecording(false);
                setCurrentWord(null);
                setWordStatus(words.map(() => "pending" as wordStatus));
                setIsPlaying(false);
                setIsPlayingUser(false);
                setState(initialScreen);
                setIsFinished(false);
                return false;
            }
            setDurationTotal(prev => prev + duration);
            console.log("real duration: ", status.durationMillis);
            return true;
        }
        return false;
        
    }

    //plays user audio
    const playUserAudio = async () => {
        
        setIsPlayingUser(true);
        const status = await sound?.getStatusAsync();
        if (!status?.isLoaded) return;
        if (status.isPlaying) {
            await sound?.pauseAsync();
            setIsPlayingUser(false);
        } else {
            if (status.durationMillis != null && status.positionMillis >= status.durationMillis) {
                await sound?.replayAsync();
                setDisplayMinutes(0);
                setDisplaySeconds(0);
            }
            
            if (intervalRef.current) {
                clearInterval(intervalRef.current);
                intervalRef.current = null;
            }
            intervalRef.current = setInterval(() => {
                setDisplaySeconds(prev => {
                    if (prev === 59) {
                        setDisplayMinutes(m => m + 1);
                        return 0;
                    } 
                    return prev + 1;
                });
            }, 1000);
            await sound?.playAsync();

            sound?.setOnPlaybackStatusUpdate((status) => {
                if (!status.isLoaded || !status.durationMillis) return;
                const p = status.positionMillis / status.durationMillis;
                setWaveFill(p);
                if (status.isLoaded && status.didJustFinish) {
                    console.log("Finshed");
                    setIsPlayingUser(false);
                    stopTimer();
                    
                }
            });
            
            setIsPlayingUser(true);
        }
            
        
    }

    // stops playback timer when listening to user audio
    const stopTimer = () => {
        if (intervalRef.current) {
            clearInterval(intervalRef.current);
            intervalRef.current = null;
        }
    }
    // allows user to pause user audio playback
    const pauseUserAudio = async () => {
        if (isPlayingUser) {
            await sound?.pauseAsync();
            stopTimer();
            setIsPlayingUser(false);
        }
    }

    // Plays reference audio
    const handlePlayAudio = async () => {
        if (isPlaying || !reference_audio_uri) return;
        setIsPlaying(true);
        
        const uri =  `${API_URL}${reference_audio_uri}`
        const { sound } = await Audio.Sound.createAsync({ uri: uri });
        const status = await sound.getStatusAsync();
        
        
        sound.setOnPlaybackStatusUpdate((status) => {
            if (status.isLoaded && status.didJustFinish) {
                setIsPlaying(false);
            }
        });
        await sound.playAsync();
        

    }

    // Termination of assessing words
    const stopAssess = () => {
        if (intervalRef.current) {
            clearInterval(intervalRef.current);
            intervalRef.current = null;
        }
    }

    // Function to assess each word read by user
    // const assessWords = () => {
    //     setCurrentWord(0);
    //     let index = 0;
    //     setWordStatus((prev) => {
    //         const copy = [...prev];
    //         copy[0] = "active";
    //         return copy;
    //     });
    //     intervalRef.current = setInterval(() => {
    //         setWordStatus((prev) => {
    //             const copy = [...prev];
            
    //         if (index >= 0) {
    //             copy[index] = randStatus();
    //         }
    //         index += 1;
    //         setCurrentWord(index);

    //         if (index < copy.length) {
    //             copy[index] = "active";
    //         } else {
    //             stopAssess();
    //         }

    //         return copy;
    //     });
    //         if (index >= words.length - 1) {
    //             stopAssess();
    //         }
    //     }, 400);
    // };

    // Screen state when this screen is first loaded in
    const initialScreen = {
        recording: false,
        audioUri: null,
        transcript: "",
        score: null,
    };
    const [state, setState] = useState(initialScreen);

    // Refresh function, activated when a user deletes their attempt
    const refresh = async () => {
        setAudioModeAsync({
            playsInSilentMode: true,
            allowsRecording: true,
            shouldRouteThroughEarpiece: false,
        });
        stopAssess();
        setSound(null);
        setWaveFill(0);
        setDuration(0);
        setUserAudioUri(null);
        setMinutes(0);
        setSeconds(null);
        setDisplayMinutes(0);
        setDisplaySeconds(0);
        setRecording(false);
        setCurrentWord(null);
        setWordStatus(words.map(() => "pending" as wordStatus));
        setIsPlaying(false);
        setIsPlayingUser(false);
        setState(initialScreen);
        setIsFinished(false);
    };



    return (
        <>
        <View style={{ flex: 1}}>
            <SafeAreaView style={styles.container} edges={[]}>
                <View style={styles.scrollFix}>
                    <ScrollView
                    style={styles.scroll}
                    contentContainerStyle={styles.scrollContent}
                    showsVerticalScrollIndicator={false}
                    >   
                        {/* Error mapping for each word in passage as user reads it */}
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
                        {isFinished && doneEvaluation && (
                            <>
                            {/* User Score */}
                            <View style={styles.resultBody}>
                                <Text style={styles.resultHead}>{attemptScore}%</Text>
                                <Text style={styles.resultText}>{correctWordAmt} out of {totalWords} words correct</Text>
                            </View>
                            {/* Error Breakdown */}
                            <View style={styles.errorBreakdown}>
                                <Text style={styles.errorTitle}>Error Breakdown</Text>
                                <View style={styles.grid}>
                                    <View style={[styles.stats, styles.correct]}>
                                        <Text style={styles.label}>Correct</Text>
                                        <Text style={styles.valueCorrect}>{correctWordAmt}</Text>
                                    </View>
                                
                                    <View style={[styles.stats, styles.mispronounced]}>
                                        <Text style={styles.label}>Mispronounced</Text>
                                        <Text style={styles.valueRed}>{amtMispronounced}</Text>
                                    </View>

                                    <View style={[styles.stats, styles.skipped]}>
                                        <Text style={styles.label}>Skipped</Text>
                                        <Text style={styles.valueOrange}>{skippedWordAmt}</Text>
                                    </View>

                                    <View style={[styles.stats, styles.timing]}>
                                        <Text style={styles.label}>Timing</Text>
                                        <Text style={styles.valueYellow}>{timingWordAmt}</Text>
                                    </View>
                                </View>
                            </View>
                            </>)}
                            { isFinished && !doneEvaluation && (
                            <>
                            <Modal transparent animationType="fade">
                                <BlurView intensity={40} style={styles.overlay}>
                                    <View style={styles.evaluationView}>
                                        <ActivityIndicator size="large" color={t.colors.primary} />
                                    
                                        <Text style={{marginTop: 15, fontSize: 16}}>Evaluating...</Text>
                                    </View>  
                                </BlurView>
                            </Modal>
                            </>)}
                        </ScrollView>
                    </View>
                </SafeAreaView>
                    {isFinished && (
                    <>
                        {/* footerAudioRow styling implemented by Angleo */}
                        <View style={[styles.footerAudioRow, {paddingTop: insets.bottom, paddingBottom: 10}]}>
                            {/* Trash can icon, lets user delete attempt and restart passage */}
                            <Pressable
                            style={styles.deleteAudio}
                            onPress={deleteAudioAlert}
                            >
                                <MaterialIcons name='delete' size={16} color={t.colors.danger} />
                            </Pressable>
                           {/* Static  audio waveform, shows user audio */}

                           {/* audioCard and audioCardTop styling implemented by Angelo */}
                           <View style={styles.audioCard}>
                            <View style={styles.audioCardTop}>
                                {!isPlayingUser && (
                                    <Pressable 
                                        style={styles.playButton}
                                        onPress={playUserAudio}
                                    >
                                        <MaterialIcons name="play-arrow" size={28} color="#fff" />
                                    </Pressable>
                                )}
                                {isPlayingUser && (
                                    <Pressable 
                                    style={styles.playButton}
                                    onPress={pauseUserAudio}
                                    >
                                        <MaterialIcons name="pause" size={28} color="#fff" />
                                    </Pressable>
                                )}
                                <View style={styles.audioMeta}>
                                    <Text style={styles.audioLabel}>Your Recording</Text>
                                    <View style={styles.waveContainer}>
                                        {[8,14,10,18,6,16,12,9,20,7,15,11,13,6,17,8,14,10,18,6,16,12,9,20,7,15,11,13,6,17,20,7,15,11,13,6,17].map((h, i, arr) => {
                                            const threshold = (i + 1) / arr.length;
                                            
                                            return (
                                                <View key={i} style={[styles.waveBar, { height: h }, {backgroundColor: waveFill >= threshold ? "#065cdc": "#507fc4"}]} />
                                            );
                                        })}
                                        
                                    </View>
                                </View>
                            </View>
                            {/* Angelo */}
                            <View style={styles.audioBottomRow}>
                                <Text style={styles.audioHint}>{isPlayingUser ? "Playing preview..." : "Tap play to preview"}</Text>
                                <Text style={styles.audioTime}>{displayMinutes}:{displaySeconds.toString().padStart(2, "0")} / {minutes}:{seconds}</Text>
                            {/* ^^^^ */}
                            </View>
                          </View>
                        </View>
                                    
                        {/* footerButtonsRow style by Angelo */}
                        <View style={[styles.footerButtonsRow, {paddingTop: insets.bottom + 10}]}>
                            {/* Allows user to try a different passage, attempt stored in db */}
                            {/* Call backend to save attempt info if either of these buttons are clicked */}
                                <Pressable
                                style={[styles.tryAnother, styles.footerButtons]}
                                onPress={handleTryAnother}
                                >
                                    <Text style={styles.tryAnotherText}>
                                        Try Another Passage
                                    </Text>
                                </Pressable>
                                {/* Ends current session, shows session details and stores in db */}
                                <Pressable
                                style={[styles.endSession, styles.footerButtons]}
                                onPress={handleEndSession}
                                >
                                    <Text style={styles.endSessionText}>
                                        End Session
                                    </Text>
                                </Pressable>
                        </View>
                </>)}
            
            {/* Buttons at the bottom that appear before a user starts recording */}
            {!isFinished && (
                <View style={[styles.footer, {paddingTop: insets.bottom}]}>
                    {/* Reference Audio Button */}
                    {!isPlaying && (
                       <Pressable
                    style={styles.backButton}
                    onPress={handlePlayAudio}
                    disabled={isPlaying}
                    >
                        <Text style={styles.playAudio}>
                            ▶  Play Reference Audio
                        </Text>
                    </Pressable> 
                    )}
                    { isPlaying && (
                           <Pressable
                           style={[styles.backButton, { width: 360}]}
                           onPress={handlePlayAudio}
                           disabled={isPlaying}
                           >
                               <Text style={styles.playAudio}>
                                    Playing Reference Audio
                               </Text>
                           </Pressable>
                    )}
                    
                    {/* 2 state button, either a user has the option to record or stop recording */}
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


// Stlying
function makeStyles(t: Theme) {
  return StyleSheet.create({
      container: {
          flex: 1,
          backgroundColor: t.colors.surface2,
          justifyContent: "flex-start",
          padding: 16
      },
      audioCard: {
        flex: 1,
        backgroundColor: t.colors.surface,
        borderWidth: 1,
        borderColor: t.colors.border,
        borderRadius: 16,
        paddingHorizontal: 14,
        paddingVertical: 12,
      },
      audioCardTop: {
        flexDirection: "row",
        alignItems: "center",
      },
      audioMeta: {
        flex: 1,
        marginLeft: 12,
      },
      audioLabel: {
        fontSize: 13,
        fontWeight: "700",
        color: t.colors.textMuted,
        marginBottom: 8,
      },
      audioBottomRow: {
        marginTop: 10,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
      },
      audioHint: {
        fontSize: 12,
        color: t.colors.textMuted,
        fontWeight: "600",
      },
      footerButtonsRow: {
        flexDirection: "row",
        gap: 12,
        paddingHorizontal: 12,
        paddingTop: 8,
        backgroundColor: t.colors.surface,
      },
      footerAudioRow: {
        flexDirection: "row",
        alignItems: "center",
        paddingHorizontal: 12,
        backgroundColor: t.colors.surface,
        borderTopWidth: 1,
        borderTopColor: t.colors.border,
      },
      overlay: {
        flex: 1,
        justifyContent: "center",
        alignItems: "center"
      },
      evaluationView: {
        backgroundColor: "white",
        alignItems: "center",
        padding: 40,
        borderRadius: 12,
        paddingVertical: 30,
        marginTop: 5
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
      tryAnother: {
          paddingVertical: 18,
          flex: 1,
          justifyContent: "center",
          alignItems: "center"
          // width: "100%"
      },
      deleteAudio: {
        width: 47,
        height: 47,
        backgroundColor: "rgba(210,75,75,0.12)",
        borderRadius: 16,
        marginRight: 12,
        padding: 4,
        alignItems: "center",
        justifyContent: "center",
      },
      waveForm: {
          flex: 1,                 
          flexDirection: "row",
          alignItems: "center",
          paddingVertical: 12,
          paddingHorizontal: 14,
          borderRadius: 14,
          backgroundColor: t.colors.surface,
          borderWidth: 1,
          borderColor: t.colors.border,
      },
      audioTime: {
          marginTop: 50,
          marginRight: 230,
          fontSize: 10,
          color: t.colors.primary
      },
      playButton: {
          width: 34,
          height: 34,
          borderRadius: 17,
          backgroundColor: t.colors.primary,
          justifyContent: "center",
          alignItems: "center",
      },
      waveContainer: {
          flexDirection: "row",
          alignItems: "flex-end",
          flex: 1,
          marginLeft: 12,
      },

      waveBar: {
          width: 3,
          backgroundColor: t.colors.primary,
          marginHorizontal: 2,
          borderRadius: 2,
      },

      playUserAudio: {
          width: "80%",
          paddingHorizontal: 6
      },
      tryAnotherText: {
          backgroundColor: t.colors.primary,
          padding: 16,
          borderRadius: 12,
          color: "#fff"
      },
      endSession: {
          backgroundColor: t.colors.textMuted,
          marginRight: 8,
          marginTop: 17,
          marginBottom: 17,
          borderRadius: 12,
          justifyContent: "center",
          alignItems: "center",
          flex: 1,
      },
      endSessionText: {
          color: "#fff"
      },
      errorTitle: {
          fontSize: 18,
          fontWeight: "600",
          marginBottom: 6,
          color: t.colors.text,
      },
      errorBreakdown: {
          marginTop: 12,
          backgroundColor: t.colors.surface,
          padding: 16,
          borderRadius: 12,
          borderWidth: 1,
          borderColor: t.colors.border,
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
          marginBottom: 6,
          color: t.colors.textMuted,
          fontWeight: "700",
      },
      correct: {
          backgroundColor: "rgba(46,125,50,0.12)"
      },
      mispronounced: {
          backgroundColor: "rgba(210,75,75,0.12)"
      },
      skipped: {
          backgroundColor: "rgba(216,107,0,0.12)"
      },
      timing: {
          backgroundColor: "rgba(176,137,0,0.14)"
      },
      footerButtons: {
          width: "48%"
      },
      resultBody: {
          marginTop: 12,
          flexDirection: "column",
          backgroundColor: t.colors.primary,
          borderRadius: 12,
          padding: 12,
          alignItems: "center"
      },
      valueCorrect: {
          fontSize: 22,
          fontWeight: "700",
          color: t.colors.success,
      },
      valueRed: {
          fontSize: 22,
          fontWeight: "700",
          color: t.colors.danger,
      },
      valueOrange: {
          fontSize: 22,
          fontWeight: "700",
          color: t.colors.warning,
      },
      valueYellow: {
          fontSize: 22,
          fontWeight: "700",
          color: t.colors.warning,
      },
      resultHead: {
          fontSize: 24,
          color: "#fff"
      },
      resultText: {
          color: "#fff",
          fontSize: 12,
          fontWeight: "700",
      },
      playAudio: {
          backgroundColor: t.colors.surface2,
          padding: 12,
          borderRadius: 12,
          paddingHorizontal: 70,
          marginBottom: 12,
          fontSize: 18,
          color: t.colors.primary,
          fontWeight: "800",
      },
      stopRecordAudio: {
          backgroundColor: t.colors.textMuted,
          padding: 12,
          paddingTop: 16,
          paddingBottom: 16,
          marginBottom: 4,
          borderRadius: 12,
          paddingHorizontal: 100,
          paddingVertical: 8,
      },
      wordActive: {
          backgroundColor: "rgba(176,137,0,0.20)", 
      },
      wordCorrect: {
          backgroundColor: "rgba(46,125,50,0.18)", 
      },
      wordPartial: {
          backgroundColor: "rgba(216,107,0,0.18)", 
      },
      wordIncorrect: {
          backgroundColor: "rgba(210,75,75,0.18)", 
      },
      recordText: {
          color: "#fff",
          fontSize: 17,
          fontWeight: "800",
      },
      recordAudio: {
          backgroundColor: t.colors.danger,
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
          backgroundColor: t.colors.surface,
          padding: 16,
          overflow: "hidden",
          borderWidth: 1,
          borderColor: t.colors.border,
      },
      word: {
          marginRight: 12,
          fontSize: 16,
          lineHeight: 30,
          borderRadius: 6,
          padding: 4,
          marginBottom: 8,
          color: t.colors.text,
      },
      header: {
          flexDirection: "row",
          alignItems: "center",
          paddingHorizontal: 16,
          paddingVertical: 12,
          backgroundColor: t.colors.surface,
          borderBottomWidth: 1,
          borderBottomColor: t.colors.border,
      },
      footer: {
          backgroundColor: t.colors.surface,
          paddingBottom: 20,
          flexDirection: "column",
          alignItems: "center",
          borderTopWidth: 1,
          borderTopColor: t.colors.border,
      },
      footerRow1: {
          flexDirection: "row",
          alignItems: "center",
          paddingLeft: 12,
          marginBottom: -20,
          marginTop: -30
      },
      footerRow: {
          flexDirection: "row",
          justifyContent: "space-between",
          marginBottom: 30,
          paddingLeft: 12
      },
      title: {
          flex: 1,
          textAlign: "center",
          fontSize: 16,
          fontWeight: "600",
          paddingHorizontal: 18,
          color: t.colors.text,
      },
      backButton: {
          paddingVertical: 8,
      },
      backButtonText: {
          fontSize: 16,
          color: t.colors.textMuted,
          fontWeight: "600",
      },
      headerTitle: {
          flex: 1,
          fontSize: 18,
          fontWeight: "700",
          color: t.colors.text,
          marginLeft: 12,
      },
      accuracyDisplay: {
          fontSize: 16,
          fontWeight: "700",
          color: t.colors.primary,
          paddingHorizontal: 12,
          paddingVertical: 6,
          backgroundColor: t.colors.surface2,
          borderRadius: 8,
      },

  });
}