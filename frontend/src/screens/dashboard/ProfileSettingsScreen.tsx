// This file renders the profile and settings screen for SpeechMatch.
//
// It is responsible for:
// - Displaying core account and profile settings for the signed-in user
// - Handling password change flows with shared frontend validation rules
// - Managing email visibility and related account preferences
// - Providing theme controls, including dark mode preference toggles
// - Supporting account deletion and other sensitive account actions
//
// Parthiv created the initial screen structure.
// Angelo added the password change flow, email visibility controls,
// dark mode toggles, and account deletion features.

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
  Modal,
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
  // Reflect the actual theme the app is using, even when the user toggles Match System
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

  const [showDeleteModal, setShowDeleteModal] = useState(false); // Added by Angelo
  const [deletePassword, setDeletePassword] = useState(""); // Added by Angelo
  const [deletePasswordError, setDeletePasswordError] = useState<string | null>(null); // Added by Angelo
  const [showDeletePassword, setShowDeletePassword] = useState(false); // Added by Angelo
  const [isDeletingAccount, setIsDeletingAccount] = useState(false); // Added by Angelo
  // Added by Angelo: force absolute backend URL
  const API_URL = useMemo(() => {
    const raw = process.env.EXPO_PUBLIC_API_URL || "";
    return raw.replace(/\/$/, "");
  }, []);

  useEffect(() => {
    let alive = true;

    (async () => {
      try {
        if (!API_URL) {
          Alert.alert("Config error", "EXPO_PUBLIC_API_URL is not set.");
          return;
        }

        const res = await api.get(`${API_URL}/auth/me`);
        console.log("GET /auth/me data:", res?.data);

        const e = res.data?.email;
        // Only commit the fetched email while the screen is still mounted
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

      const res = await api.post(url, {
        current_password: currentPassword,
        new_password: newPassword,
        pass2: confirmPassword,
      });

      console.log("change_password response:", res?.status, res?.data);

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
      // Clear both values and touched flags so the form returns to a clean state after a password change.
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
          navigation.navigate("Login");
        },
        style: "default",
      },
    ]);
  };

  const doDeleteAccount = async () => {
  if (!API_URL) {
    Alert.alert("Config error", "EXPO_PUBLIC_API_URL is not set.");
    return;
  }

  if (!deletePassword.trim()) {
    setDeletePasswordError("Enter your current password");
    return;
  }

  try {
    setIsDeletingAccount(true);

    const url = `${API_URL}/auth/delete_account`;
    console.log("POST delete_account ->", url);

    const res = await api.post(url, {
      current_password: deletePassword,
    });

    if (
      !res ||
      typeof res.data !== "object" ||
      !res.data ||
      typeof (res.data as any).message !== "string"
    ) {
      Alert.alert("Error", "Unexpected response from server.");
      return;
    }

    setShowDeleteModal(false);
    Alert.alert("Account Deleted", (res.data as any).message, [
      {
        text: "OK",
        onPress: () => {
          // TODO: Clear auth tokens/session
          navigation.navigate("Login");
        },
      },
    ]);
  } catch (err: any) {
    const status = err?.response?.status;
    const data = err?.response?.data;

    console.log("POST /auth/delete_account failed:", status, data ?? err?.message);

    if (status === 401) {
      setDeletePasswordError("Current password is incorrect.");
      return;
    }

    const msg =
      typeof data === "string"
        ? data
        : data?.detail || data?.message || "Delete account failed.";

    Alert.alert("Error", String(msg));
  } finally {
    setIsDeletingAccount(false);
  }
};
const handleDeleteAccount = () => {
  setDeletePassword("");
  setDeletePasswordError(null);
  setShowDeletePassword(false);
  // Open the modal in a clean state so an old failed attempt does not leak
  // old password text or validation back into the next try
  setShowDeleteModal(true); // Added by Angelo
};

const confirmDeleteAccount = () => {
  Alert.alert(
    "Delete Account",
    "This will permanently delete your account. This cannot be undone.",
    [
      { text: "Cancel", style: "cancel" },
      { text: "Delete", style: "destructive", onPress: doDeleteAccount },
    ]
  );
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
      <Modal
  visible={showDeleteModal}
  transparent
  animationType="fade"
  onRequestClose={() => !isDeletingAccount && setShowDeleteModal(false)}
>
  <Pressable
    style={styles.modalBackdrop}
    onPress={() => !isDeletingAccount && setShowDeleteModal(false)}
  >
    <Pressable style={styles.modalCard} onPress={() => {}}>
      <Text style={styles.modalTitle}>Delete account</Text>
      <Text style={styles.modalBody}>
        Enter your current password to confirm deletion.
      </Text>

      <TextField
        label="Current password"
        value={deletePassword}
        onChangeText={(text) => {
          setDeletePassword(text);
          if (deletePasswordError) setDeletePasswordError(null); // Added by Angelo
        }}
        placeholder="Enter current password"
        secureTextEntry={!showDeletePassword}
        rightIcon={
          <Pressable onPress={() => setShowDeletePassword((v) => !v)}>
            <Ionicons
              name={showDeletePassword ? "eye" : "eye-off"}
              size={20}
              color={t.colors.textMuted}
            />
          </Pressable>
        }
      />

      <FieldError msg={deletePasswordError} />

      <PrimaryButton
        title={isDeletingAccount ? "Deleting..." : "Delete Account"}
        onPress={confirmDeleteAccount}
      />

      <Pressable
        style={{ marginTop: 10, alignItems: "center" }}
        onPress={() => !isDeletingAccount && setShowDeleteModal(false)}
      >
        <Text style={{ fontWeight: "800", color: t.colors.textMuted }}>
          Cancel
        </Text>
      </Pressable>
    </Pressable>
  </Pressable>
</Modal>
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
    modalBackdrop: {
  flex: 1,
  backgroundColor: "rgba(0,0,0,0.55)", // Added by Angelo
  justifyContent: "center",
  padding: 16,
},
modalCard: {
  backgroundColor: t.colors.surface,
  borderRadius: 16,
  borderWidth: 1,
  borderColor: t.colors.border,
  padding: 14,
},
modalTitle: {
  fontSize: 16,
  fontWeight: "900",
  color: t.colors.text,
  marginBottom: 6,
},
modalBody: {
  fontSize: 12,
  fontWeight: "700",
  color: t.colors.textMuted,
  marginBottom: 10,
},
  });
}
