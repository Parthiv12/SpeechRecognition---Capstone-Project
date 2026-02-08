//Reusable "action" button. Global for now until we customize buttons on other screens. 
//Currently implemented for log in and sign up screens.
import React from "react";
import { Pressable, StyleSheet, Text } from "react-native";

type PrimaryButtonProps = {
  title: string;
  onPress: () => void;
  disabled?: boolean; //added this to make it quicker to disable buttons
};

//to trigger the primary action on the screen
export default function PrimaryButton({ title, onPress }: PrimaryButtonProps) {
  return (
    <Pressable style={styles.button} onPress={onPress}>
      <Text style={styles.text}>{title}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    height: 50,
    borderRadius: 12,
    backgroundColor: "#1E66F5",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 8,
  },

  //button text style
  text: { color: "#fff", fontSize: 16, fontWeight: "600" },
});