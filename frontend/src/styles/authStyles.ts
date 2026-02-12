//Shared styles for the Login and Sign up screens
import {StyleSheet} from "react-native";

export const authStyles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: 18,
    paddingTop: 70,
    backgroundColor: "#F6F8FF",
  },

  logoContainer: {
    alignItems: "center",
    marginBottom: 16,
  },

  logo: {
    width: 200,
    height: 200,
    marginBottom: -10,
  },

  tagLine: {
    marginTop:4,
    fontSize: 14,
    color: "#666",
    marginBottom: 10,
  },

  appTitle: {
    fontSize: 24,
    fontWeight: "700",
    textAlign: "center",
    marginTop: -30,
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
  scrollContent: {
    flexGrow: 1,
  }
});