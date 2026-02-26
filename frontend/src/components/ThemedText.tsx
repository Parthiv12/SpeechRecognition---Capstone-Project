// Authored by Angelo. ThemedText so default text color is standardized
import React from "react";
import { Text, TextProps } from "react-native";
import { useTheme } from "../theme/useTheme";

export function ThemedText(props: TextProps) {
  const t = useTheme();
  return (
    <Text
      {...props}
      style={[
        { color: t.colors.text },
        props.style,
      ]}
    />
  );
}