//Reusable input text field. Global for now until we customize fields on other screens. 
// Currently implemented for log in and sign up screens.
import React, { useMemo } from "react";
import { StyleSheet, Text, TextInput, View } from "react-native";
import { useTheme } from "../theme/useTheme";
import type { Theme } from "../theme/theme";

type TextFieldProps = {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  secureTextEntry?: boolean;

  rightIcon?: React.ReactNode; //password visibility toggle
  required?: boolean;          // for *
  
  labelRight?: React.ReactNode;  //info icon for password conditions
  onFocus?: () => void;
  onBlur?: () => void;
};

export default function TextField({
  label,
  value,
  onChangeText,
  placeholder,
  secureTextEntry,
  rightIcon,
  required,
  labelRight,
  onFocus,
  onBlur,
}: TextFieldProps) {
  const t = useTheme();
  const styles = useMemo(() => makeStyles(t), [t]);

  return (
    <View style={styles.wrapper}>
      <View style={styles.labelRow}>
        <View style={styles.labelInline}>
          <Text style={styles.label}>
            {label}
            {required ? <Text style={styles.required}>*</Text> : null}
          </Text>

          {labelRight ? <View style={styles.inlineIcon}>{labelRight}</View> : null}
        </View>
      </View>

      <View style={styles.inputContainer}>
        <TextInput
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={t.colors.textMuted}
          secureTextEntry={secureTextEntry}
          style={styles.input}
          autoCapitalize="none"
          onFocus={onFocus}
          onBlur={onBlur}
        />
        {rightIcon ? <View style={styles.rightIcon}>{rightIcon}</View> : null}
      </View>
    </View>
  );
}

function makeStyles(t: Theme) {
  return StyleSheet.create({
    //spacing between the text fields
    wrapper: {
      marginBottom: 14,
    },

    labelRow: {
      //flexDirection: "row",
      //alignItems: "center",
      //justifyContent: "space-between",
      marginBottom: 6,
    },

    labelInline: {
      flexDirection: "row",
      alignItems: "center",
    },

    inlineIcon: {
      marginLeft: 4,
    },

    label: {
      //marginBottom: 6,
      fontSize: 14,
      color: t.colors.textMuted,
      fontWeight: "600",
    },

    required: {
      color: t.colors.danger,
    },

    inputContainer: {
      flexDirection: "row",
      alignItems: "center",
      height: 44,
      borderWidth: 1,
      borderColor: t.colors.border,
      borderRadius: 10,
      backgroundColor: t.colors.surface,
    },

    input: {
      flex: 1,
      paddingHorizontal: 12,
      color: t.colors.text,
      backgroundColor: t.colors.surface,
    },

    //spacing for the hide password icon
    rightIcon: {
      paddingHorizontal: 12,
    },
  });
}