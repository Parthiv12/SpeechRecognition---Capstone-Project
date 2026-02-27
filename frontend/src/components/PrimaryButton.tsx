//Reusable "action" button. Global for now until we customize buttons on other screens. 
//Currently implemented for log in and sign up screens.
import React, { useMemo } from "react";
import { Pressable, StyleSheet, Text } from "react-native";
import { useTheme } from "../theme/useTheme";
import type { Theme } from "../theme/theme";

type PrimaryButtonProps = {
  title: string;
  onPress: () => void;
  disabled?: boolean; //added this to make it quicker to disable buttons
};

//to trigger the primary action on the screen
export default function PrimaryButton({ title, onPress, disabled }: PrimaryButtonProps) {
  const t = useTheme();
  const styles = useMemo(() => makeStyles(t), [t]);

  return (
    <Pressable
      style={({ pressed }) => [
        styles.button,
        pressed && !disabled ? styles.pressed : null,
        disabled ? styles.disabledButton : null,
      ]}
      onPress={onPress}
      disabled={!!disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
    >
      <Text style={styles.text}>{title}</Text>
    </Pressable>
  );
}

function makeStyles(t: Theme) {
  return StyleSheet.create({
    button: {
      height: 50,
      borderRadius: 12,
      backgroundColor: t.colors.primary,
      alignItems: "center",
      justifyContent: "center",
      marginTop: 8,
    },

    pressed: {
      opacity: 0.92,
    },

    disabledButton: {
      opacity: 0.6,
    },

    //button text style
    text: { color: "#fff", fontSize: 16, fontWeight: "600" },
  });
}