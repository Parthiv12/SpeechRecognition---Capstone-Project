// AuthStack.tsx
// Defines the main navigation stack for the SpeechMatch app using React Navigation.
// Handles routing between authentication, dashboard, session, and library screens,
// and customizes headers and back navigation behavior across screens.
// Includes custom back navigation logic to return users to the Dashboard
// and prevent accidental loss of session progress.

import React, { useMemo } from "react";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { Pressable, Text, Alert } from "react-native";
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
import { Ionicons } from "@expo/vector-icons";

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

  const confirmDashboardBack = (navigation: any) => {
    Alert.alert(
      "Go back to Dashboard?",
      "You can continue this practice session later from Session History.",
      [
        {
          text: "Cancel",
          style: "cancel",
        },
        {
          text: "Go Back",
          style: "destructive",
          onPress: () =>
            navigation.reset({
              index: 0,
              routes: [{ name: "Dashboard" }],
            }),
        },
      ]
    );
  }

  // component for screens that should show a back button to return to the Dashboard
  const dashboardBackIcon =
  (navigation: any) =>
  () => (
    <Pressable
      onPress={() =>
        navigation.reset({
          index: 0,
          routes: [{ name: "Dashboard" }],
        })
      }
      hitSlop={10}
      style={{ paddingHorizontal: 8, paddingVertical: 4 }}
    >
      <Ionicons name="arrow-back" size={26} color={t.colors.text} />
    </Pressable>
  );

  const dashboardBackWithConfirm =
  (navigation: any) =>
  () => (
    <Pressable
      onPress={() => confirmDashboardBack(navigation)}
      hitSlop={10}
      style={{ paddingHorizontal: 8, paddingVertical: 4 }}
    >
      <Ionicons name="arrow-back" size={26} color={t.colors.text} />
    </Pressable>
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
              title: "Library",
              headerBackVisible: false,
              gestureEnabled: false,
              headerLeft: dashboardBackWithConfirm(navigation),
            })}
          />

          <Stack.Screen
            name="UploadCustom"
            component={UploadCustomScreen}
            options={({ navigation }) => ({
              headerShown: true,
              title: "Upload Custom",
              headerBackVisible: false,
              gestureEnabled: false,
              headerLeft: dashboardBackWithConfirm(navigation),
            })}
          />

        <Stack.Screen
          name="SessionDetails"
          component={SessionDetailsScreen}
          options={({ navigation }) => ({
            headerShown: true,
            title: "Session Details",
            headerBackVisible: false,
            gestureEnabled: false,
            headerLeft: dashboardBackIcon(navigation),
          })}
        />

      <Stack.Screen
        name="PassageDetail"
        component={PassageDetailScreen}
        options={{
          headerShown: true,
          title: "Passage Details",
          headerBackTitle: "Back",
        }}
      />

      <Stack.Screen
      name="RecordingScreen"
      component={RecordingScreen}
      options={({ route }) => ({
        headerShown: true,
        title: route.params?.title ?? "Passage", // Added by Angelo
        headerBackTitle: "Back",
    })}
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