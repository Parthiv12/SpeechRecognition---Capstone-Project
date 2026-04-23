// ForgotPasswordScreen.tsx
// Handles the forgot password flow by validating the user's email,
// Submitting a reset request to the backend, and showing non-revealing status feedback.
//
// Added by Sarah: implemented forgot password UI, validation, submission handling,
// and safe user-facing messaging.
// Angelo: added backend call to forgot password and implemented the backend forgot password
// Angelo also added the dark theme to all screens

import React, { useMemo, useState } from "react";
import { KeyboardAvoidingView, Platform, Text, View, Pressable } from "react-native";
import { Ionicons } from "@expo/vector-icons";

import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { AuthStackParams } from "../../navigation/types";

import TextField from "../../components/TextField";
import PrimaryButton from "../../components/PrimaryButton";
import { useTheme } from "../../theme/useTheme";
import { makeAuthStyles } from "../../styles/authStyles";

import { validateEmail } from "./validation";

type Props = NativeStackScreenProps<AuthStackParams, "ForgotPassword">;

export default function ForgotPasswordScreen({ navigation }: Props) {
  const t = useTheme();
  const styles = useMemo(() => makeAuthStyles(t), [t]);

  // Email field is initially "untouched"
  const [email, setEmail] = useState("");
  const [emailTouched, setEmailTouched] = useState(false);
 
  // For live feedback
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [hasSubmitted, setHasSubmitted] = useState(false);

  // Show live feedback afer the user has interacted with the field
  const emailError = useMemo(() => {
    if (!emailTouched) return "";
    return validateEmail(email) ?? "";
  }, [email, emailTouched]);

  // Disable button if invalid format
  const canSubmit = useMemo(() => {
    const err = validateEmail(email);
    return !err && email.trim().length > 0 && !isSubmitting && !hasSubmitted ;
  }, [email, isSubmitting, hasSubmitted]);
  
  const onSubmit = async () => {
  setEmailTouched(true);
  setStatusMessage(null);

  const emailFinal = email.trim().toLowerCase();
  const err = validateEmail(emailFinal);
  if (err) return;

  try {
    setIsSubmitting(true);

    const API_URL = process.env.EXPO_PUBLIC_API_URL;
    if (!API_URL) {
      throw new Error("API URL not configured, double check your frontend/.env");
    }

    const res = await fetch(`${API_URL}/auth/forgot_password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: emailFinal }),
    });

    const text = await res.text();

    if (!res.ok) {
      throw new Error(text || "Failed to send reset email");
    }

    setStatusMessage("If an account exists for that email, you'll receive a reset link.");
    setHasSubmitted(true);
  } catch (err) {
    console.log("Forgot password error:", err);
    setStatusMessage("If an account exists for that email, you'll receive a reset link.");
  } finally {
    setIsSubmitting(false);
  }
};

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <View style={styles.container}>
        {/* Back arrow */}
        <View style={{ width: "100%", marginBottom: 12 }}>
          <Pressable
            onPress={() => navigation.goBack()}
            style={{ flexDirection: "row", alignItems: "center", gap: 8 }}
          >
            <Ionicons name="chevron-back" size={22} color={t.colors.text} />
            <Text style={{ fontSize: 16, color: t.colors.text, fontWeight: "700" }}>Log in</Text>
          </Pressable>
        </View>
        
        <View style={styles.card}>
          <Text style={styles.header}>Reset password</Text>
          <Text style={styles.tagLine}>
            Enter your email to receive a reset link:
          </Text>

          <TextField
            label="Email"
            value={email}
            onChangeText={(text) => {
              setEmail(text);
              if (!emailTouched) setEmailTouched(true);
              if (statusMessage) setStatusMessage(null);
              if (hasSubmitted) setHasSubmitted(false);
            }}
            placeholder="Enter your email"
          />

          {!!emailError && (
            <Text style={{ color: t.colors.danger, marginTop: 6, fontWeight: "600" }}>
              {emailError}
            </Text>
          )}

          <View style={{ marginTop: 14 }}>
            <PrimaryButton
              title={isSubmitting ? "Submitting..." : hasSubmitted ? "Submitted" : "Submit"}
              onPress={onSubmit}
              disabled={!canSubmit}
            />
          </View>

          {!!statusMessage && (
            <Text style={{ marginTop: 12, color: t.colors.textMuted, fontWeight: "600" }}>
              {statusMessage}
            </Text>
          )}
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}