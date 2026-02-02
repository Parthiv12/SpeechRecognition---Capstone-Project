//Shared styles for the Login and Sign up screens
import {StyleSheet} from "react-native";

export const authStyles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: 18,
    paddingTop: 70,
    backgroundColor: "#F6F8FF",
  },

  appTitle: {
    fontSize: 24,
    fontWeight: "700",
    textAlign: "center",
  },

  card: {
    marginTop: 26,
    backgroundColor: "#fff",
    borderRadius: 16,
    padding: 18,
    shadowColor: "#000",
    shadowOpacity: 0.06,
    shadowRadius: 10,
    elevation: 2,
  },

  header: {
    fontSize: 20,
    fontWeight: "700",
    marginBottom: 14,
  },

  link: {
    color: "#1E66F5",
    fontWeight: "600",
  },

  footerRow: {
    flexDirection: "row",
    justifyContent: "center",
    marginTop: 14,
  },

  footerText: {
    color: "#444",
  },
});