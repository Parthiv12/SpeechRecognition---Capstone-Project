import React, { useMemo, useState } from "react";
import {
  View,
  Text,
  Pressable,
  ScrollView,
  StyleSheet,
  Alert,
  Switch,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { AuthStackParams } from "../../navigation/types";
import type { Theme } from "../../theme/theme";
import { useTheme, useThemePreference } from "../../theme/useTheme";

import TextField from "../../components/TextField";
import PrimaryButton from "../../components/PrimaryButton";

type ProfileSettingsScreenProps = NativeStackScreenProps<
  AuthStackParams,
  "ProfileSettings"
>;

export default function ProfileSettingsScreen({
  navigation,
}: ProfileSettingsScreenProps) {
  const t = useTheme();
  const styles = useMemo(() => makeStyles(t), [t]);

  const { preference, setPreference } = useThemePreference();
  const darkEnabled = preference === "dark";

  const [email] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const handleChangePassword = () => {
    // TODO: Validate and save to backend
    if (!currentPassword.trim()) {
      Alert.alert("Error", "Enter your current password");
      return;
    }
    if (!newPassword.trim()) {
      Alert.alert("Error", "Enter a new password");
      return;
    }
    if (newPassword !== confirmPassword) {
      Alert.alert("Error", "New passwords do not match");
      return;
    }

    Alert.alert("Success", "Password updated successfully");
    setCurrentPassword("");
    setNewPassword("");
    setConfirmPassword("");
  };

  const handleSignOut = () => {
    Alert.alert("Sign Out", "Are you sure you want to sign out?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Sign Out",
        onPress: () => {
          // TODO: Clear auth tokens/session
          navigation.navigate("Login");
        },
        style: "default",
      },
    ]);
  };

  const handleDeleteAccount = () => {
    Alert.alert("Delete Account", "Are you sure? This action cannot be undone.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        onPress: () => {
          // TODO: Call delete account endpoint
          Alert.alert("Account Deleted", "Your account has been deleted.");
          navigation.navigate("Login");
        },
        style: "destructive",
      },
    ]);
  };

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Account</Text>

          <View style={styles.row}>
            <View style={{ flex: 1 }}>
              <Text style={styles.rowLabel}>Email</Text>
              <Text style={styles.rowValue}>{email || "user@gmail.com"}</Text>
            </View>
            <Ionicons name="mail-outline" size={18} color={t.colors.textMuted} />
          </View>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Appearance</Text>

          <View style={styles.row}>
            <View style={{ flex: 1 }}>
              <Text style={styles.rowLabel}>Dark mode</Text>
              <Text style={styles.rowValue}>
                {darkEnabled ? "On" : "Off"}
              </Text>
            </View>

            <Switch
              value={darkEnabled}
              onValueChange={(v) => setPreference(v ? "dark" : "light")}
            />
          </View>

          <Pressable
            style={styles.row}
            onPress={() => setPreference("system")}
          >
            <View style={{ flex: 1 }}>
              <Text style={styles.rowLabel}>Match system</Text>
              <Text style={styles.rowValue}>
                {preference === "system" ? "On" : "Off"}
              </Text>
            </View>
            <Ionicons name="phone-portrait-outline" size={18} color={t.colors.textMuted} />
          </Pressable>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Change password</Text>

          <TextField
            label="Current password"
            value={currentPassword}
            onChangeText={setCurrentPassword}
            placeholder="Enter current password"
            secureTextEntry={!showCurrentPassword}
            rightIcon={
              <Pressable onPress={() => setShowCurrentPassword((v) => !v)}>
                <Ionicons
                  name={showCurrentPassword ? "eye" : "eye-off"}
                  size={20}
                  color={t.colors.textMuted}
                />
              </Pressable>
            }
          />

          <TextField
            label="New password"
            value={newPassword}
            onChangeText={setNewPassword}
            placeholder="Enter new password"
            secureTextEntry={!showNewPassword}
            rightIcon={
              <Pressable onPress={() => setShowNewPassword((v) => !v)}>
                <Ionicons
                  name={showNewPassword ? "eye" : "eye-off"}
                  size={20}
                  color={t.colors.textMuted}
                />
              </Pressable>
            }
          />

          <TextField
            label="Confirm new password"
            value={confirmPassword}
            onChangeText={setConfirmPassword}
            placeholder="Confirm new password"
            secureTextEntry={!showConfirmPassword}
            rightIcon={
              <Pressable onPress={() => setShowConfirmPassword((v) => !v)}>
                <Ionicons
                  name={showConfirmPassword ? "eye" : "eye-off"}
                  size={20}
                  color={t.colors.textMuted}
                />
              </Pressable>
            }
          />

          <PrimaryButton title="Update Password" onPress={handleChangePassword} />
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Security</Text>

          <Pressable style={styles.dangerRow} onPress={handleSignOut}>
            <Text style={styles.dangerText}>Sign Out</Text>
          </Pressable>

          <Pressable style={styles.dangerRow} onPress={handleDeleteAccount}>
            <Text style={[styles.dangerText, { color: t.colors.danger }]}>Delete Account</Text>
          </Pressable>
        </View>

        <View style={{ height: 24 }} />
      </ScrollView>
    </View>
  );
}

function makeStyles(t: Theme) {
  return StyleSheet.create({
    screen: {
      flex: 1,
      backgroundColor: t.colors.surface2,
    },
    header: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingHorizontal: 16,
      paddingVertical: 12,
      backgroundColor: t.colors.surface,
      borderBottomWidth: 1,
      borderBottomColor: t.colors.border,
    },
    backBtn: {
      width: 32,
      height: 32,
      alignItems: "center",
      justifyContent: "center",
    },
    headerTitle: {
      fontSize: 18,
      fontWeight: "800",
      color: t.colors.text,
    },
    content: {
      paddingHorizontal: 16,
      paddingTop: 14,
    },
    card: {
      backgroundColor: t.colors.surface,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: t.colors.border,
      padding: 14,
      marginBottom: 12,
    },
    cardTitle: {
      fontSize: 14,
      fontWeight: "900",
      color: t.colors.text,
      marginBottom: 10,
    },
    row: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingVertical: 12,
      borderTopWidth: 1,
      borderTopColor: t.colors.border,
    },
    rowLabel: {
      fontSize: 14,
      fontWeight: "800",
      color: t.colors.text,
    },
    rowValue: {
      marginTop: 4,
      fontSize: 12,
      fontWeight: "700",
      color: t.colors.textMuted,
    },
    dangerRow: {
      paddingVertical: 14,
      borderTopWidth: 1,
      borderTopColor: t.colors.border,
      alignItems: "center",
      justifyContent: "center",
    },
    dangerText: {
      fontSize: 14,
      fontWeight: "900",
      color: t.colors.text,
    },
  });
}