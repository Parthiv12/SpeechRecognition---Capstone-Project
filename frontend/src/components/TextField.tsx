//Reusable input text field. Global for now until we customize fields on other screens. 
// Currently implemented for log in and sign up screens.
import React from "react";
import {StyleSheet, Text, TextInput, View} from "react-native";

type TextFieldProps = {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  secureTextEntry?: boolean;

  rightIcon?: React.ReactNode; //password visibility toggle
};

export default function TextField({
  label,
  value,
  onChangeText,
  placeholder,
  secureTextEntry,
  rightIcon,
}: TextFieldProps) {
  return (
    <View style={styles.wrapper}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.inputContainer}>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor="#9CA3AF"
        secureTextEntry={secureTextEntry}
        style={styles.input}
        autoCapitalize="none"
      />
      {rightIcon ? (
        <View style={styles.rightIcon}>
            {rightIcon}
        </View>
      ) : null}
    </View>
    </View>
  );
}

const styles = StyleSheet.create({
 //spacing between the text fields
 wrapper: { 
    marginBottom: 14 
    },
  
 label: { 
    marginBottom: 6, 
    fontSize: 14, 
    color: "#4B5563" 
    },

 inputContainer: {
    flexDirection: "row",
    alignItems: "center",
    height: 44,   
    borderWidth: 1, 
    borderColor: "#ddd", 
    borderRadius: 10,    
    backgroundColor: "#fff",
 },

 input: {
    flex: 1,
    paddingHorizontal: 12,
    backgroundColor: "#fff"
  },

  //spacing for the hide password icon
  rightIcon: {
    paddingHorizontal: 12,
  },  
});