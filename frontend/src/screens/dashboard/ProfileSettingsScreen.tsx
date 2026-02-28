import React, { useMemo, useState, useEffect } from "react";
import {
  View,
  Text,
  Pressable,
  ScrollView,
  StyleSheet,
  Alert,
  Switch,
  useColorScheme,
} from "react-native";
import { api } from "../../api";
import { Ionicons } from "@expo/vector-icons";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { AuthStackParams } from "../../navigation/types";
import type { Theme } from "../../theme/theme";
import { useTheme, useThemePreference } from "../../theme/useTheme";

import TextField from "../../components/TextField";
import PrimaryButton from "../../components/PrimaryButton";

// Added by Angelo: reuse the same password validation rules as Signup
import { validatePassword, validateConfirmPassword } from "../auth/validation";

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

  const scheme = useColorScheme();
  const systemEnabled = preference === "system";
  const resolvedIsDark = systemEnabled ? scheme === "dark" : preference === "dark";

  const [email, setEmail] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [showNewPasswordInfo, setShowNewPasswordInfo] = useState(false);

  const [currentPasswordError, setCurrentPasswordError] = useState<string | null>(
    null
  );

  const [touched, setTouched] = useState({
    currentPassword: false,
    newPassword: false,
    confirmPassword: false,
  });

  const [isUpdatingPassword, setIsUpdatingPassword] = useState(false);

  // Added by Angelo: force absolute backend URL (prevents Metro/localhost “fake success”)
  const API_URL = useMemo(() => {
    const raw = process.env.EXPO_PUBLIC_API_URL || "";
    return raw.replace(/\/$/, ""); // remove trailing slash
  }, []);

  useEffect(() => {
    let alive = true;

    (async () => {
      try {
        if (!API_URL) {
          // Added by Angelo: if env var missing, don’t silently fail
          Alert.alert("Config error", "EXPO_PUBLIC_API_URL is not set.");
          return;
        }

        // Added by Angelo: use absolute URL so it actually hits FastAPI
        const res = await api.get(`${API_URL}/auth/me`);
        console.log("GET /auth/me data:", res?.data);

        const e = res.data?.email;
        if (alive && typeof e === "string" && e.trim()) setEmail(e.trim());
      } catch (err: any) {
        console.log(
          "GET /auth/me failed:",
          err?.response?.status,
          err?.response?.data ?? err?.message
        );
      }
    })();

    return () => {
      alive = false;
    };
  }, [API_URL]);

  const errors = useMemo(() => {
    return {
      currentPassword: !currentPassword.trim()
        ? "Current password is required."
        : null,
      newPassword: validatePassword(newPassword),
      confirmPassword: validateConfirmPassword(newPassword, confirmPassword),
    };
  }, [currentPassword, newPassword, confirmPassword]);

  // Added by Angelo: only validation errors here (backend error is separate)
  const hasValidationError =
    !!errors.currentPassword || !!errors.newPassword || !!errors.confirmPassword;

  const FieldError = ({ msg }: { msg: string | null }) =>
    msg ? (
      <Text
        style={{
          marginTop: -6,
          marginBottom: 10,
          fontSize: 12,
          color: t.colors.danger,
          fontWeight: "600",
        }}
      >
        {msg}
      </Text>
    ) : null;

  const handleChangePassword = async () => {
    setTouched({
      currentPassword: true,
      newPassword: true,
      confirmPassword: true,
    });

    // Added by Angelo: clear backend error before submit
    setCurrentPasswordError(null);

    if (!API_URL) {
      Alert.alert("Config error", "EXPO_PUBLIC_API_URL is not set.");
      return;
    }

    if (hasValidationError) {
      console.log("Fix validation errors before updating password.");
      return;
    }

    // Added by Angelo: trim compare to match backend .strip()
    if (currentPassword.trim() === newPassword.trim()) {
      Alert.alert("Error", "New password must be different from current password");
      return;
    }

    try {
      setIsUpdatingPassword(true);

      const url = `${API_URL}/auth/change_password`;
      console.log("POST change_password ->", url);

      // Added by Angelo: call absolute URL (still uses api interceptors for token)
      const res = await api.post(url, {
        current_password: currentPassword,
        new_password: newPassword,
        pass2: confirmPassword,
      });

      console.log("change_password response:", res?.status, res?.data);

      // Added by Angelo: don’t show success unless backend returns the expected JSON
      if (
        !res ||
        typeof res.data !== "object" ||
        !res.data ||
        typeof (res.data as any).message !== "string"
      ) {
        Alert.alert(
          "Error",
          "Unexpected response from server (not JSON). Check API_URL / backend routing."
        );
        return;
      }

      Alert.alert("Success", (res.data as any).message);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setTouched({
        currentPassword: false,
        newPassword: false,
        confirmPassword: false,
      });
      setShowNewPasswordInfo(false);
    } catch (err: any) {
      const status = err?.response?.status;
      const data = err?.response?.data;

      console.log("POST /auth/change_password failed:", status, data ?? err?.message);

      // Added by Angelo: wrong current password
      if (status === 401) {
        setCurrentPasswordError("Current password is incorrect.");
        return;
      }

      const msg =
        typeof data === "string"
          ? data
          : data?.detail || data?.message || "Updating password failed.";

      Alert.alert("Error", String(msg));
    } finally {
      setIsUpdatingPassword(false);
    }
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
              <Text style={styles.rowValue}>{resolvedIsDark ? "On" : "Off"}</Text>
            </View>

            <Switch value={resolvedIsDark} onValueChange={(v) => setPreference(v ? "dark" : "light")} />
          </View>

          <View style={styles.row}>
            <View style={{ flex: 1 }}>
              <Text style={styles.rowLabel}>Match system</Text>
              <Text style={styles.rowValue}>{systemEnabled ? "On" : "Off"}</Text>
            </View>

            <Switch
              value={systemEnabled}
              onValueChange={(v) => {
                if (v) setPreference("system");
                else setPreference(resolvedIsDark ? "dark" : "light");
              }}
            />
          </View>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Change password</Text>

          <TextField
            label="Current password"
            value={currentPassword}
            onChangeText={(text) => {
              setCurrentPassword(text);
              if (currentPasswordError) setCurrentPasswordError(null); // Added by Angelo
              if (!touched.currentPassword) setTouched((p) => ({ ...p, currentPassword: true })); // Added by Angelo
            }}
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
          <FieldError msg={touched.currentPassword ? errors.currentPassword : null} />
          <FieldError msg={currentPasswordError} />

          <TextField
            label="New password"
            value={newPassword}
            onChangeText={(text) => {
              setNewPassword(text);
              if (!touched.newPassword) setTouched((p) => ({ ...p, newPassword: true })); // Added by Angelo
            }}
            onFocus={() => setShowNewPasswordInfo(true)}
            labelRight={
              <Pressable onPress={() => setShowNewPasswordInfo((v) => !v)} hitSlop={10}>
                <Ionicons name="information-circle-outline" size={16} color={t.colors.textMuted} />
              </Pressable>
            }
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

          {showNewPasswordInfo && (
            <Pressable
              onPress={() => setShowNewPasswordInfo(false)}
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
          <FieldError msg={touched.newPassword ? errors.newPassword : null} />

          <TextField
            label="Confirm new password"
            value={confirmPassword}
            onChangeText={(text) => {
              setConfirmPassword(text);
              if (!touched.confirmPassword) setTouched((p) => ({ ...p, confirmPassword: true })); // Added by Angelo
            }}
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
          <FieldError msg={touched.confirmPassword ? errors.confirmPassword : null} />

          <PrimaryButton
            title={isUpdatingPassword ? "Updating..." : "Update Password"}
            onPress={handleChangePassword}
          />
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
    screen: { flex: 1, backgroundColor: t.colors.surface2 },
    content: { paddingHorizontal: 16, paddingTop: 14 },
    card: {
      backgroundColor: t.colors.surface,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: t.colors.border,
      padding: 14,
      marginBottom: 12,
    },
    cardTitle: { fontSize: 14, fontWeight: "900", color: t.colors.text, marginBottom: 10 },
    row: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingVertical: 12,
      borderTopWidth: 1,
      borderTopColor: t.colors.border,
    },
    rowLabel: { fontSize: 14, fontWeight: "800", color: t.colors.text },
    rowValue: { marginTop: 4, fontSize: 12, fontWeight: "700", color: t.colors.textMuted },
    dangerRow: {
      paddingVertical: 14,
      borderTopWidth: 1,
      borderTopColor: t.colors.border,
      alignItems: "center",
      justifyContent: "center",
    },
    dangerText: { fontSize: 14, fontWeight: "900", color: t.colors.text },
  });
}