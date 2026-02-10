// AuthStack.tsx
import React from "react";
import { createNativeStackNavigator } from "@react-navigation/native-stack";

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

const Stack = createNativeStackNavigator<AuthStackParams>();

export default function AuthStack() {
  return (
    <Stack.Navigator>
      {/* Hide header for the auth screens */}
      <Stack.Screen name="Login" component={LoginScreen} options={{ headerShown: false }} />
      <Stack.Screen name="Signup" component={SignupScreen} options={{ headerShown: false }} />
      <Stack.Screen name="ForgotPassword" component={ForgotPasswordScreen} options={{ headerShown: false }} />

      {/* Dashboard already has header */}
      <Stack.Screen name="Dashboard" component={DashboardScreen} options={{ headerShown: false }} />
      <Stack.Screen name="ProfileSettings" component={ProfileSettingsScreen} options={{ headerShown: false }} />

      {/* Library screens */}
      <Stack.Screen name="Library" component={LibraryScreen} options={{ headerShown: false }} />
      <Stack.Screen name="UploadCustom" component={UploadCustomScreen} options={{ headerShown: false }} />
      <Stack.Screen name="PassageDetail" component={PassageDetailScreen} options={{ headerShown: false }} />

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
    </Stack.Navigator>
  );
}
