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
    },
  },
};

