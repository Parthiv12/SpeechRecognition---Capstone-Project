import "dotenv/config";

export default {
  expo: {
    name: "SpeechMatch",
    slug: "speechmatch",
    extra: {
      API_URL: process.env.EXPO_PUBLIC_API_URL,
    },
    plugins: ["expo-secure-store", "expo-audio"],
    "android": {
      "package": "com.anonymous.speechmatch"
    },
    
    "ios": {
      bundleIdentifier: "com.anonymous.speechmatch",
      //change to infoPlist if ios crashes when asking for microphone permission in the future
      infoPlaylist: {
        NSMicrophoneUsageDescription: "We need your permission to use the microphone to record attempts."
      }
    },
  },
};

