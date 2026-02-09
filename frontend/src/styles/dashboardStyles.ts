//styles for dashboard based on authStyles.ts
<<<<<<< HEAD
=======
//This file was coded by Angelo
>>>>>>> sarah-test-2
import { StyleSheet } from "react-native";

export const dashboardStyles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: 18,
    paddingTop: 70,
    backgroundColor: "#F6F8FF",
  },

  title: {
    fontSize: 24,
    fontWeight: "700",
  },

  subtitle: {
    marginTop: 6,
    color: "#666",
  },

  sectionTitle: {
    marginTop: 18,
    marginBottom: 10,
    fontSize: 16,
    fontWeight: "700",
    color: "#222",
  },

  card: {
    backgroundColor: "#fff",
    borderRadius: 16,
    padding: 18,
    shadowColor: "#000",
    shadowOpacity: 0.06,
    shadowRadius: 10,
    elevation: 2,
  },

  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },

  label: {
    fontSize: 14,
    fontWeight: "600",
    color: "#444",
  },

  helperText: {
    marginTop: 6,
    fontSize: 12,
    color: "#666",
  },

  link: {
    color: "#1E66F5",
    fontWeight: "600",
  },

  input: {
    marginTop: 10,
    borderWidth: 1,
    borderColor: "#E3E7F5",
    borderRadius: 12,
    backgroundColor: "#fff",
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },

  counterPill: {
    marginTop: 10,
    alignSelf: "flex-start",
    backgroundColor: "#EEF3FF",
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },

  counterText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#1E66F5",
  },
});