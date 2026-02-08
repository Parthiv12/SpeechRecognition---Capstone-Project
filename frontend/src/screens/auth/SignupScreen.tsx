//sign up screen
import React, { useState } from "react";
import { StyleSheet, Text, View, Pressable } from "react-native";

import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { AuthStackParams } from "../../navigation/types";

import TextField from "../../components/TextField";
import PrimaryButton from "../../components/PrimaryButton";
import { authStyles } from "../../styles/authStyles";

type SignupScreenProps = NativeStackScreenProps<AuthStackParams, "Signup">;

export default function SignupScreen({ navigation }: SignupScreenProps) {
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
//add simple error checking later for inputs, make sure email format has @.com .. 
//show error before submitting sign up
//add astericks for mandatory fields on login and sign up
//enter password twice 
//add error checking later for if username or email already exists
//post request to create new user in the database
//first name, last name instead of just name
  const handleSignup = async () => {
    if (password !== confirmPassword){
      console.log("Passwords do not match");
      return;
    }
 
    try {
    const res = await fetch("http://127.0.0.1:8000/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        first_name: firstName,
        last_name: lastName,
        email: email,
        password: password,
        pass2: confirmPassword
      }),
    });

    if (!res.ok) {
      throw new Error("Signup failed");
    }

    const data = await res.json();
    console.log("Signup success:", data);

    navigation.navigate("Login");
  } catch (err) {
    console.log("Signup error:", err);
  }
};
//screen contents
  return (
    <View style={authStyles.container}>
       {/* TODO: Add our logo above the title */}
      <Text style={authStyles.appTitle}>SpeechMatch</Text>

      <View style={authStyles.card}>
        <Text style={authStyles.header}>Create account</Text>

         <TextField
          label="First Name"
          value={firstName}
          onChangeText={setFirstName}
          placeholder="Enter your first name"
        />

        <TextField
          label="Last Name"
          value={lastName}
          onChangeText={setLastName}
          placeholder="Enter your last name"
        />
        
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
          placeholder="Create a password"
          secureTextEntry
        />

        <TextField
          label="Confirm Password"
          value={confirmPassword}
          onChangeText={setConfirmPassword}
          placeholder="Re-enter your password"
          secureTextEntry
        />

        <PrimaryButton title="Sign Up" onPress={handleSignup} />

        <View style={authStyles.footerRow}>
          <Text style={authStyles.footerText}>Already have an account? </Text>
          <Pressable onPress={() => navigation.navigate("Login")}>
            <Text style={authStyles.link}>Log in</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

