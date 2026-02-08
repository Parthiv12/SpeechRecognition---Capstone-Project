//Log in screen
import React, { useState } from "react";
import { StyleSheet, Text, View, Pressable } from "react-native";
import ACCESS_TOKEN from "../../api";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { AuthStackParams } from "../../navigation/types";
import { REFRESH_TOKEN } from "../../constants";

import TextField from "../../components/TextField";
import PrimaryButton from "../../components/PrimaryButton";
import { authStyles } from "../../styles/authStyles";

type LoginScreenProps = NativeStackScreenProps<AuthStackParams, "Login">;

export default function LoginScreen({ navigation }: LoginScreenProps) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  //post request to backend to verify credentials 
  const handleLogin = async () => {
  try {
    const res = await fetch("http://127.0.0.1:8000/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email,
        password,
      }),
    });

    if (!res.ok) {
      throw new Error("Login failed");
    }

    const data = await res.json();
    console.log("Login success:", data);
    await SecureStore.setItemAsync(ACCESS_TOKEN, data.access_token);
    await SecureStore.setItemAsync(REFRESH_TOKEN, data.refresh_token);
    

    // add code later to navigate to the dashboardScreen.tsx and load the user data
  } catch (err) {
    console.log("Login error:", err);
  }
};
//screen contents
  return (
    <View style={authStyles.container}>
      {/* TODO: Add our logo above the title */}
      <Text style={authStyles.appTitle}>SpeechMatch</Text>
      <Text style={loginStyles.subtitle}>Practice your pronunciation</Text>

      <View style={authStyles.card}>
        <Text style={authStyles.header}>Welcome back</Text>

        <TextField
          label="Email"
          value={email}
          onChangeText={setEmail}
          placeholder="Enter your email"
        />

        <TextField
          label="Password"
          value={password}
          onChangeText={setPassword}
          placeholder="Enter your password"
          secureTextEntry
        />

        <View style={loginStyles.row}>
          {/* replace and make navigatable when we complete password screen */}
          <Pressable onPress={() => console.log("ForgotPassword")}>
            <Text style={authStyles.link}>Forgot password?</Text>
          </Pressable>
        </View>

        <PrimaryButton title="Log In" onPress={handleLogin} />

        {/* DEV ONLY, REMOVE LATER: Quick login button for testing */}
        <Pressable
         style={{ marginTop: 12, alignSelf: "center"}}
         onPress={() => navigation.navigate("Dashboard")}
        >
          <Text style={authStyles.link}>Quick Login (Dev Only)</Text>
        </Pressable>


        <View style={authStyles.footerRow}>
          <Text style={authStyles.footerText}>Don't have an account? </Text>
          <Pressable onPress={() => navigation.navigate("Signup")}>
            <Text style={authStyles.link}>Sign up</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}
//style that isn't in the sign up screen
const loginStyles = StyleSheet.create({
  subtitle: {
    marginTop: 6,
    textAlign: "center",
    color: "#666",
  },
  row: {
    marginTop: 2,
    flexDirection: "row",
    justifyContent: "flex-end",
  },
});
