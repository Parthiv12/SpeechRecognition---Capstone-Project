// Initially setup for testing in browser but didn't end up using it. Implemented by Parthiv.
import { Platform } from "react-native";
import * as SecureStore from "expo-secure-store";

export async function setToken(key: string, value: string) {
  // Web: localStorage
  if (Platform.OS === "web") {
    localStorage.setItem(key, value);
    return;
  }
  // Native: SecureStore
  await SecureStore.setItemAsync(key, value);
}

export async function getToken(key: string) {
  if (Platform.OS === "web") return localStorage.getItem(key);
  return await SecureStore.getItemAsync(key);
}

export async function deleteToken(key: string) {
  if (Platform.OS === "web") {
    localStorage.removeItem(key);
    return;
  }
  await SecureStore.deleteItemAsync(key);
}
