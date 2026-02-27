// AuthStack.tsx
import React, { useMemo } from "react";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { Pressable, Text } from "react-native";
import { useTheme } from "../theme/useTheme";

import type { AuthStackParams } from "./types";
import LoginScreen from "../screens/auth/LoginScreen";
import SignupScreen from "../screens/auth/SignupScreen";
import ForgotPasswordScreen from "../screens/auth/ForgotPasswordScreen";
import DashboardScreen from "../screens/dashboard/DashboardScreen";
import ProfileSettingsScreen from "../screens/dashboard/ProfileSettingsScreen";
import SessionDetailsScreen from "../screens/dashboard/SessionDetailsScreen";
import LibraryScreen from "../screens/library/LibraryScreen";
import UploadCustomScreen from "../screens/library/UploadCustomScreen";
import PassageDetailScreen from "../screens/library/PassageDetailScreen";
import ProgressAnalyticsScreen from "../screens/dashboard/ProgressAnalyticsScreen";
import RecordingScreen from "../screens/dashboard/RecordingScreen";
import NewSessionSetupScreen from "../screens/session-create/NewSessionSetupScreen";

const Stack = createNativeStackNavigator<AuthStackParams>();

export default function AuthStack() {
  const t = useTheme();

  const screenOptions = useMemo(
    () => ({
      headerStyle: { backgroundColor: t.colors.surface },
      headerTintColor: t.colors.text, // back arrow + back title
      headerTitleStyle: { color: t.colors.text }, // title
      headerShadowVisible: true,
      contentStyle: { backgroundColor: t.colors.bg },
    }),
    [t]
  );

  return (
    <Stack.Navigator screenOptions={screenOptions}>
      {/* Hide header for the auth screens */}
      <Stack.Screen name="Login" component={LoginScreen} options={{ headerShown: false }} />
      <Stack.Screen name="Signup" component={SignupScreen} options={{ headerShown: false }} />
      <Stack.Screen name="ForgotPassword" component={ForgotPasswordScreen} options={{ headerShown: false }} />

      {/* Dashboard already has header */}
      <Stack.Screen name="Dashboard" component={DashboardScreen} options={{ headerShown: false }} />

      {/* Library screens */}
      {/* The Library, UploadCustom, and PassageDetail screens will show a header with a back button to return to the Dashboard */}
      <Stack.Screen
        name="Library"
        component={LibraryScreen}
        options={({ navigation }) => ({
          headerShown: true,
          title: "Select Passage",
          headerLeft: () => (
            <Pressable onPress={() => navigation.popToTop()} style={{ paddingHorizontal: 8 }}>
              <Text style={{ fontSize: 16, color: t.colors.text }}>← Back</Text>
            </Pressable>
          ),
        })}
      />

      <Stack.Screen
        name="UploadCustom"
        component={UploadCustomScreen}
        options={({ navigation }) => ({
          headerShown: true,
          title: "Upload Custom",
          headerLeft: () => (
            <Pressable onPress={() => navigation.popToTop()} style={{ paddingHorizontal: 8 }}>
              <Text style={{ fontSize: 16, color: t.colors.text }}>← Back</Text>
            </Pressable>
          ),
        })}
      />

      <Stack.Screen
        name="PassageDetail"
        component={PassageDetailScreen}
        options={({ navigation }) => ({
          headerShown: true,
          title: "Passage Details",
          headerLeft: () => (
            <Pressable onPress={() => navigation.popToTop()} style={{ paddingHorizontal: 8 }}>
              <Text style={{ fontSize: 16, color: t.colors.text }}>← Back</Text>
            </Pressable>
          ),
        })}
      />

      <Stack.Screen
        name="RecordingScreen"
        component={RecordingScreen}
        options={{
          headerShown: true,
          title: "Passage",
          headerBackTitle: "Back",
        }}
      />

      {/* SessionDetails SHOULD show header */}
      <Stack.Screen
        name="SessionDetails"
        component={SessionDetailsScreen}
        options={{
          headerShown: true,
          title: "Session Details",
          headerBackTitle: "Back",
        }}
      />

      {/* ProgressAnalytics SHOULD show header */}
      <Stack.Screen
        name="ProgressAnalytics"
        component={ProgressAnalyticsScreen}
        options={{
          headerShown: true,
          title: "Progress Analytics",
          headerBackTitle: "Back",
        }}
      />

      {/* NewSessionSetup SHOULD show header */}
      <Stack.Screen
        name="NewSessionSetup"
        component={NewSessionSetupScreen}
        options={{
          headerShown: true,
          title: "New Session Setup",
          headerBackTitle: "Back",
        }}
      />

      <Stack.Screen
        name="ProfileSettings"
        component={ProfileSettingsScreen}
        options={{
          headerShown: true,
          title: "Settings",
          headerBackTitle: "Back",
        }}
      />
    </Stack.Navigator>
  );
}