//This is the sign up screen by Sarah.
// Functions for validation are on the validation.ts file. Styles shared between 
//log in and sign up styles are on the authStyles.ts file. 
import React, { useMemo, useState } from "react";
import { Alert, KeyboardAvoidingView, Platform, ScrollView, View, Text, Image, Pressable } from "react-native";

import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { AuthStackParams } from "../../navigation/types";

import TextField from "../../components/TextField";
import PrimaryButton from "../../components/PrimaryButton";
import { useTheme } from "../../theme/useTheme";
import { makeAuthStyles } from "../../styles/authStyles";

import {validateFirstName, validateLastName, validateEmail,  
        validatePassword, validateConfirmPassword,}
        from "./validation";

import { TouchableOpacity } from "react-native";
import { Ionicons } from "@expo/vector-icons";

type SignupScreenProps = NativeStackScreenProps<AuthStackParams, "Signup">;

export default function SignupScreen({ navigation }: SignupScreenProps) {
  const t = useTheme();
  const styles = useMemo(() => makeAuthStyles(t), [t]);
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  //To apply the backend driven error that was implemented by Ariq
  const [emailExistsError, setEmailExistsError] = useState<string | null>(null);

  //For toggling password visibility 
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [showPasswordInfo, setShowPasswordInfo] = useState(false); //for info icon

  //to track if the user interacted with the field yet, for field errors
  const [touched, setTouched] = useState({
    firstName: false,
    lastName: false,
    email: false,
    password: false,
    confirmPassword: false,
  });
  
  //for the live field validation
  const errors = useMemo(() => {
    return{
      firstName: validateFirstName(firstName), //validation.ts already trims and allows for empty field
      lastName: validateLastName(lastName), //validation.ts already trims and allows for empty field
      email: validateEmail(email),
      password: validatePassword(password),
      confirmPassword: validateConfirmPassword(password, confirmPassword),
    };
  }, [firstName, lastName, email, password, confirmPassword]);

  //User can't submit if there's any error
  const hasError =
    !!errors.firstName || !!errors.lastName || !!errors.email ||
    !!errors.password || !!errors.confirmPassword || !!emailExistsError;

  //added startedTyping and canSubmit for button disabling when 
  //the user starts typing but didnt complete the form requirements 
  const startedTyping =
    touched.firstName ||
    touched.lastName ||
    touched.email ||
    touched.password ||
    touched.confirmPassword;
  
  const canSubmit =
    startedTyping &&
    !hasError;

  const FieldError = ({ msg }: { msg: string | null}) =>
    msg ? (
      <Text style ={{ marginTop: -6, marginBottom: 10, fontSize: 12, color: t.colors.danger, fontWeight: "600" }}>
        {msg}
      </Text>
    ) : null;

const handleSignup = async () => {

  
    setTouched((prev) => ({
      ...prev,
      firstName: true, //reincluded first and last name to show format errors
      lastName: true,  //IF the user fills in the optional fields
      email: true,
      password: true,
      confirmPassword: true,
    }));

    setEmailExistsError(null);

    if (hasError) {
      console.log("Fix validation errors before signing up.");
      return;
    }

    try {
    const API_URL = process.env.EXPO_PUBLIC_API_URL;
    if (!API_URL) {
      throw new Error("API URL not configured, double check your frontend/.env");
    }

    const res = await fetch(`${API_URL}/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        first_name: firstName.trim(),
        last_name: lastName.trim(),
        email: email.trim().toLowerCase(),
        password: password,
        pass2: confirmPassword
      }),
    });

    if (!res.ok) {
      if (res.status === 409) {
      setEmailExistsError("An account with this email already exists."); 
      setTouched((prev) => ({ ...prev, email: true })); //show this error right after the user attempts to sign up with a pre-existing email
      return;
      }
      const errText = await res.text();
      throw new Error(errText || "Signup failed");
    }

    // Lines 117-130 implemented by Ariq Chowdhury
    const emailRes = await fetch(`${API_URL}/email_verification`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: email.trim().toLowerCase(),
      }),
    });

    if (!emailRes.ok) {
      throw new Error("Sending verification link failed");
    }

    const data = await res.json();
    console.log("Signup success:", data);

  Alert.alert( 
    "Account created",
    "Your account was created successfully. Please check your email for verification.",
    [{ text: "OK", onPress: () => navigation.navigate("Login") }]
  );

  } catch (err) {
    console.log("Signup error:", err);
  }
};
//screen contents
  return (
  //slides the screen up so IOS keyboard doesn't block the text fields when typing
  <KeyboardAvoidingView
    style={{ flex: 1 }}
    behavior={Platform.OS == "ios" ? "padding" : undefined}
  >
    <ScrollView
      contentContainerStyle={styles.scrollContent}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
      >
    <View style={[styles.container, { paddingTop: 10}]}>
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
        <Text style={styles.header}>Create account</Text> 
         <TextField
          label="First Name"
          value={firstName}
          onChangeText={(text) => {
            setFirstName(text);
            if (!touched.firstName) setTouched((p) => ({ ...p, firstName: true})); 
          }}
          placeholder="Enter your first name"
        />
        <FieldError msg={touched.firstName ? errors.firstName : null} />
        
        <TextField
          label="Last Name"
          value={lastName}
          onChangeText={(text) => {
            setLastName(text);
            if (!touched.lastName) setTouched((p) => ({ ...p, lastName: true})); 
          }}
          placeholder="Enter your last name"
        />
        <FieldError msg={touched.lastName ? errors.lastName : null} />

        <TextField
          label="Email"
          required
          value={email}
          onChangeText={(text) => {
            setEmail(text);
            setEmailExistsError(null); //to clear the email exists error as they edit it
            if (!touched.email) setTouched((p) => ({ ...p, email: true}));
          }}
          placeholder="Enter your email"
        />
        <FieldError msg={touched.email ? errors.email : null} />
        <FieldError msg={emailExistsError} />

        <TextField
          label="Password"
          required
          onFocus={() => setShowPasswordInfo(true)}
          onBlur={() => {}}
          labelRight={
            <TouchableOpacity 
            onPress={() => setShowPasswordInfo((v) => !v)} 
            hitSlop={10}>
              <Ionicons name="information-circle-outline" size={16} color={t.colors.textMuted} />
            </TouchableOpacity>
          }
          value={password}
          onChangeText={(text) => {
            setPassword(text);
            if (!touched.password) setTouched((p) => ({ ...p, password: true})); 
          }} 
          placeholder="Create a password"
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
        {showPasswordInfo && (
          <Pressable
            onPress={() => setShowPasswordInfo(false)}
            style={{
              backgroundColor: t.colors.surface2,
              borderWidth: 1,
              borderColor: t.colors.border,
              borderRadius: 10,
              padding: 10,
              marginTop: 4,
              marginBottom: 8,
              borderLeftWidth: 3,
              borderLeftColor: t.colors.textMuted,
            }}
          >
           <Text style={{ fontSize: 12, color: t.colors.text, lineHeight: 18 }}>
            • 8–20 characters{"\n"}
            • At least 1 uppercase letter{"\n"}
            • At least 1 lowercase letter{"\n"}
            • At least 1 number{"\n"}
            • At least 1 special character{"\n"}
            • No spaces
           </Text>
         </Pressable>
        )}
        <FieldError msg={touched.password ? errors.password : null} />

        <TextField
          label="Confirm Password"
          required
          value={confirmPassword}
          onChangeText={(text) => {
            setConfirmPassword(text);
            if (!touched.confirmPassword) setTouched((p) => ({ ...p, confirmPassword: true}));
          }}
          placeholder="Re-enter your password"
          secureTextEntry={!showConfirmPassword}
          rightIcon={
            <TouchableOpacity onPress={() => setShowConfirmPassword((v) => !v)}>
              <Ionicons
                name={showConfirmPassword ? "eye" : "eye-off"}
                size={20}
                color={t.colors.textMuted}
              />
            </TouchableOpacity>
          }
        />
        <FieldError msg={touched.confirmPassword ? errors.confirmPassword : null} />

        <PrimaryButton title="Sign Up" onPress={handleSignup} disabled={!canSubmit} />

        <View style={styles.footerRow}>
          <Text style={styles.footerText}>Already have an account? </Text>
          <Pressable onPress={() => navigation.navigate("Login")}>
            <Text style={styles.link}>Log in</Text>
          </Pressable>
        </View>
      </View>
    </View>
    </ScrollView>
  </KeyboardAvoidingView>
  );
}