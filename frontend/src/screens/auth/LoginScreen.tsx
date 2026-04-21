// LoginScreen.tsx
// Handles user authentication, including login validation, error handling,
// and token storage. Uses shared auth styles and integrates with backend login API.
// Entire file by Sarah
// Modified by Angelo to fix imports and use a global theme, and implement dark mode
// Parthiv added a token storage import

import React, { useMemo, useState } from "react";
import { KeyboardAvoidingView, Platform, StyleSheet, Text, View, ScrollView, Pressable, Image } from "react-native";

import { ACCESS_TOKEN, REFRESH_TOKEN } from "../../constants";
import { setToken } from "../../utils/tokenStorage";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { AuthStackParams } from "../../navigation/types";

import TextField from "../../components/TextField";
import PrimaryButton from "../../components/PrimaryButton";
import { useTheme } from "../../theme/useTheme";
import { makeAuthStyles } from "../../styles/authStyles";

import { validateEmail, validateLoginPassword } from "./validation";

import { TouchableOpacity } from "react-native";
import { Ionicons } from "@expo/vector-icons";


type LoginScreenProps = NativeStackScreenProps<AuthStackParams, "Login">;

export default function LoginScreen({ navigation }: LoginScreenProps) {
  const t = useTheme();
  const styles = useMemo(() => makeAuthStyles(t), [t]);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  // For incorrect or non existing email/password
  const [loginError, setLoginError] = useState<string | null>(null);

  // Toggling password visibility
  const [showPassword, setShowPassword] = useState(false);

  // To track if the user interacted with the field yet, for field errors
  const [touched, setTouched] = useState({
    email: false,
    password: false,
  });

  // For the live field validation
  const errors = useMemo(() => {
    return {
      email: validateEmail(email),
      password: validateLoginPassword(password),
    };
  }, [email, password]);

  // Tracking if the user is logging in
  const [isLoading, setIsLoading] = useState(false);

  // Track when the user started typing
  const startedTyping = touched.email || touched.password;

  // The user can't submit if there's an error
  const hasError = !!errors.email || !!errors.password;

  const FieldError = ({ msg }: { msg: string | null }) =>
    msg ? (
      <Text style={{ marginTop: -6, marginBottom: 10, fontSize: 12, color: t.colors.danger, fontWeight: "600" }}>
        {msg}
      </Text>
    ) : null;

  const handleLogin = async () => {

    setTouched({
      email: true,
      password: true,
    });

    setLoginError(null);

    if (hasError) {
      console.log("Fix errors before logging in.");
      return;
    }
    // Start loading the "logging in" text on the log in button
    setIsLoading(true);

    try {
      const API_URL = process.env.EXPO_PUBLIC_API_URL;
      if (!API_URL) {
        throw new Error("API URL not configured, double check your frontend/.env");
      }

      const res = await fetch(`${API_URL}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          password,
        }),
      });

      if (!res.ok) {
        // Throw invalid email or password error code 
        // for if email does not exist or if password is incorrect
        if (res.status === 401) {
          setLoginError("Invalid email or password.");
          return;
        }
        // Implemented specific email not verified error. 
        if (res.status === 403) {
          setLoginError("Please verify your email before logging in.");
          return;
        }
        // If the backend didn't send a specific error, throw default error msg
        const errText = await res.text();
        throw new Error(errText || "Login failed");
      }

      const data = await res.json();
      console.log("Login success:", data);

      // Parthiv: 
      await setToken(ACCESS_TOKEN, data.access_token);
      await setToken(REFRESH_TOKEN, data.refresh_token);

      navigation.replace("Dashboard");
    } catch (err) {
      console.log("Login error:", err);
    } finally {
      // Stop loading the "logging in" state
      setIsLoading(false);
    }
  };
  return (
    // slides the screen up so IOS keyboard doesn't block the text fields when typing
    // added scrollview to log in as well so that keyboard avoiding view works
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS == "ios" ? "padding" : "height"}
    >
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.container}>
          <View style={styles.logoContainer}>
            <Image
              source={require("../../../assets/SpeechMatchLogo.png")}
              style={styles.logo}
              resizeMode="contain"
            />
            <Text style={styles.appTitle}>SpeechMatch</Text>
            <Text style={styles.tagLine}>Practice your pronunciation</Text>
          </View>

          <View style={styles.card}>
            <Text style={styles.header}>Welcome back</Text>

            <TextField
              label="Email"
              value={email}
              onChangeText={(text) => {
                setEmail(text);
                setLoginError(null);
                if (!touched.email) setTouched((p) => ({ ...p, email: true }));
              }}
              placeholder="Enter your email"
            />
            <FieldError msg={touched.email ? errors.email : null} />

            <TextField
              label="Password"
              value={password}
              onChangeText={(text) => {
                setPassword(text);
                setLoginError(null);
                if (!touched.password) setTouched((p) => ({ ...p, password: true }));
              }}
              placeholder="Enter your password"
              secureTextEntry={!showPassword}
              rightIcon={
                <TouchableOpacity onPress={() => setShowPassword((v) => !v)}>
                  <Ionicons
                    name={showPassword ? "eye" : "eye-off"}
                    size={20}
                    color={t.colors.textMuted}
                  />
                </TouchableOpacity>
              }
            />
            <FieldError msg={touched.password ? errors.password : null} />

            <View style={loginStyles.row}>
              <Pressable onPress={() => navigation.navigate("ForgotPassword")}>
                <Text style={styles.link}>Forgot password?</Text>
              </Pressable>
            </View>

            {loginError && (
              <Text
                style={{
                  marginTop: 6,
                  marginBottom: 10,
                  fontSize: 13,
                  color: t.colors.danger,
                  textAlign: "center",
                  fontWeight: "600",
                }}
              >
                {loginError}
              </Text>
            )}

            <PrimaryButton title={isLoading ? "Logging in..." : "Log In"}
              onPress={handleLogin}
              disabled={isLoading || (startedTyping && (hasError || !!loginError))}
            />

            <View style={styles.footerRow}>
              <Text style={styles.footerText}>Don't have an account? </Text>
              <Pressable onPress={() => navigation.navigate("Signup")}>
                <Text style={styles.link}>Sign up</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
// Style that isn't in the sign up screen
const loginStyles = StyleSheet.create({
  row: {
    marginTop: 2,
    flexDirection: "row",
    justifyContent: "flex-end",
  },
});