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
        placeholderTextColor="#9CA3AF"
        secureTextEntry={secureTextEntry}
        style={styles.input}
        autoCapitalize="none"
        onFocus={onFocus}
        onBlur={onBlur}
      />
      {rightIcon ? (
        <View style={styles.rightIcon}>
            {rightIcon}</View>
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
    color: "#4B5563" 
    },
  
   required: {
    color: "#324969",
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