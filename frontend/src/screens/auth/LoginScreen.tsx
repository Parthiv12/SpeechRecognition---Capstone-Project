//Log in screen by Sarah
//log in and sign up styles are on the authStyles.ts file. 
import React, { useMemo, useState } from "react";
import { KeyboardAvoidingView, Platform, StyleSheet, Text, View, Pressable, Image } from "react-native";

import { ACCESS_TOKEN, REFRESH_TOKEN } from "../../constants"; 
// import * as SecureStore from "expo-secure-store";
// Parthiv: made for dual web and phone compatability.
import { setToken } from "../../utils/tokenStorage"; 
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { AuthStackParams } from "../../navigation/types";

import TextField from "../../components/TextField";
import PrimaryButton from "../../components/PrimaryButton";
import { authStyles } from "../../styles/authStyles";

import { validateEmail, validateLoginPassword } from "./validation";

import { TouchableOpacity } from "react-native";
import { Ionicons } from "@expo/vector-icons";


type LoginScreenProps = NativeStackScreenProps<AuthStackParams, "Login">;

export default function LoginScreen({ navigation }: LoginScreenProps) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  //for incorrect or non existing email/password
  const [loginError, setLoginError] = useState<string | null>(null);

  //toggling password visibility
  const [showPassword, setShowPassword] = useState(false);
  
  //to track if the user interacted with the field yet, for field errors
  const [touched, setTouched] = useState({
      email: false,
      password: false,
    });
  
  //for the live field validation
  const errors = useMemo(() => {
      return{
        email: validateEmail(email),
        password: validateLoginPassword(password),
      };
    }, [email, password]);

  //Tracking if the user is logging in
  const [isLoading, setIsLoading] = useState(false);
  
  //The user can't submit if there's an error
  const hasError = !!errors.email || !!errors.password;

  const FieldError = ({ msg }: { msg: string | null}) =>
      msg ? (
        <Text style ={{ marginTop: -6, marginBottom: 10, fontSize: 12, color: "#B00020"}}>
          {msg}
        </Text>
      ) : null;
  // TO DO: add astericks to required fields
  // TO DO: wait to add email does not exist live check until backend is set up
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
    //start loading the "logging in" text on the log in button
    setIsLoading(true);

    try {
    const API_URL = process.env.EXPO_PUBLIC_API_URL;
    if (!API_URL) {
      throw new Error("API URL not configured, double check your frontend/.env");
    }
  
    const res = await fetch(`${API_URL}/auth/login`, { //make it dynamic
    //const res = await fetch("http://127.0.0.1:8000/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: email.trim().toLowerCase(),
        password,
      }),
    });

    if (!res.ok) {
      //throw invalid email or password error code
      if (res.status === 401) {
        setLoginError("Invalid email or password.");
        return;
      }
      //If the backend didn't send a specific error, throw default error msg
      const errText = await res.text();
      throw new Error(errText || "Login failed");
    }
  
    const data = await res.json();
    console.log("Login success:", data);

    // await SecureStore.setItemAsync(ACCESS_TOKEN, data.access_token);     
    // await SecureStore.setItemAsync(REFRESH_TOKEN, data.refresh_token);   
    // Parthiv: 
    await setToken(ACCESS_TOKEN, data.access_token);
    await setToken(REFRESH_TOKEN, data.refresh_token);
    // for now we are using "replace" not navigate, so the user cant just click
    // back and go back to log in without signing out
    // until we load user info and have a log out option:
    navigation.replace("Dashboard");
  } catch (err) {
    console.log("Login error:", err);
  } finally {
    //stop loading the "logging in" state
    setIsLoading(false);
  }
};
//screen contents
  return (
  //slides the screen up so IOS keyboard doesn't block the text fields when typing
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS == "ios" ? "padding" : undefined}
    >
    <View style={authStyles.container}>
      <View style={authStyles.logoContainer}>
        <Image
        source={require("../../../assets/SpeechMatchLogo.png")}
        style={authStyles.logo}
        resizeMode="contain"
        />
        <Text style={authStyles.appTitle}>SpeechMatch</Text>
        <Text style={authStyles.tagLine}>Practice your pronunciation</Text>
      </View>
      
      <View style={authStyles.card}>
      <Text style={authStyles.header}>Welcome back</Text>

        <TextField
          label="Email"
          value={email}
          onChangeText={(text) => {
            setEmail(text);
            setLoginError(null);
            if (!touched.email) setTouched((p) => ({ ...p, email: true}));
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
            if (!touched.password) setTouched((p) => ({ ...p, password: true})); 
          }} 
          placeholder="Enter your password"
          secureTextEntry={!showPassword}
          rightIcon={
            <TouchableOpacity onPress={() => setShowPassword((v) => !v)}>
              <Ionicons
                name={showPassword ? "eye" : "eye-off"}
                size={20}
                color="#6B7280"
              />
            </TouchableOpacity>
          }
        />
        <FieldError msg={touched.password ? errors.password : null} />

        <View style={loginStyles.row}>
          <Pressable onPress={() => navigation.navigate("ForgotPassword")}>   
            <Text style={authStyles.link}>Forgot password?</Text>
          </Pressable>
        </View>
        
        {loginError && (
          <Text
            style={{
            marginTop: 6,
            marginBottom: 10,
            fontSize: 13,
            color: "#B00020",
            textAlign: "center",
            }}
          >
            {loginError}
          </Text>   
        )}

        <PrimaryButton title={isLoading ? "Logging in..." : "Log In"} //dynamic label
         onPress={handleLogin} 
         disabled={isLoading}
         />

        <View style={authStyles.footerRow}>
          <Text style={authStyles.footerText}>Don't have an account? </Text>
          <Pressable onPress={() => navigation.navigate("Signup")}>
            <Text style={authStyles.link}>Sign up</Text>
          </Pressable>
        </View>
      </View>
    </View>
  </KeyboardAvoidingView>
  );
}
//style that isn't in the sign up screen
const loginStyles = StyleSheet.create({
  row: {
    marginTop: 2,
    flexDirection: "row",
    justifyContent: "flex-end",
  },
});