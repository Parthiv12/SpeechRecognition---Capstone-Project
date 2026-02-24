import "dotenv/config";

export default {
  expo: {
    name: "SpeechMatch",
    slug: "speechmatch",
    extra: {
      API_URL: process.env.EXPO_PUBLIC_API_URL,
    },
    plugins: ["expo-secure-store"],
    "android": {
      "package": "com.anonymous.speechmatch"
    },
    "ios": {
      bundleIdentifier: "com.anonymous.speechmatch",
      infoPlaylist: {
        NSMicrophoneUsageDescription: "We need your permission to use the microphone to record attempts."
      }
    },
  },
};

