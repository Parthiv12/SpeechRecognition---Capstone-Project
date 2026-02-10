// forgot password screen by Sarah
import React, { useMemo, useState } from "react";
import { KeyboardAvoidingView, Platform, Text, View, Pressable } from "react-native";
import { Ionicons } from "@expo/vector-icons";

import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { AuthStackParams } from "../../navigation/types";

import TextField from "../../components/TextField";
import PrimaryButton from "../../components/PrimaryButton";
import { authStyles } from "../../styles/authStyles";

import { validateEmail } from "./validation";

type Props = NativeStackScreenProps<AuthStackParams, "ForgotPassword">;

export default function ForgotPasswordScreen({ navigation }: Props) {
  //email field is initially "untouched"
  const [email, setEmail] = useState("");
  const [emailTouched, setEmailTouched] = useState(false);
 
  //for live feedback
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  //show live feedback afer the user has interacted with the field
  const emailError = useMemo(() => {
    if (!emailTouched) return "";
    return validateEmail(email) ?? "";
  }, [email, emailTouched]);

  //disable button if invalid format
  const canSubmit = useMemo(() => {
    const err = validateEmail(email);
    return !err && email.trim().length > 0 && !isSubmitting;
  }, [email, isSubmitting]);
  
  const onSubmit = async () => {
    //clear old status messages and trigger validation display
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
      //replaced hard coded URL
      await fetch(`${API_URL}/auth/forgot-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: emailFinal }),
      });

      setStatusMessage("If an account exists for that email, you'll receive a reset link.");
    } catch {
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
      <View style={authStyles.container}>
        {/* Back arrow */}
        <View style={{ width: "100%", marginBottom: 12 }}>
          <Pressable
            onPress={() => navigation.goBack()}
            style={{ flexDirection: "row", alignItems: "center", gap: 8 }}
          >
            <Ionicons name="chevron-back" size={22} />
            <Text style={{ fontSize: 16 }}>Log in</Text>
          </Pressable>
        </View>
        
        <View style={authStyles.card}>
          <Text style={authStyles.header}>Reset password</Text>
          <Text style={authStyles.tagLine}>
            Enter your email to receive a reset link:
          </Text>

          <TextField
            label="Email"
            required
            value={email}
            onChangeText={(text) => {
              setEmail(text);
              if (!emailTouched) setEmailTouched(true);
              if (statusMessage) setStatusMessage(null);
            }}
            placeholder="Enter your email"
          />

          {!!emailError && (
            <Text style={{ color: "#D32F2F", marginTop: 6 }}>
              {emailError}
            </Text>
          )}

          <View style={{ marginTop: 14 }}>
            <PrimaryButton
              title={isSubmitting ? "Submitting..." : "Submit"}
              onPress={onSubmit}
              disabled={!canSubmit}
            />
          </View>

          {!!statusMessage && (
            <Text style={{ marginTop: 12, color: "#444" }}>
              {statusMessage}
            </Text>
          )}
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}