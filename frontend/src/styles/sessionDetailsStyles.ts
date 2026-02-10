// styles for the Session Details screen, based on dashboardStyles.ts and authStyles.ts
// This file was coded by Angelo
import { StyleSheet } from "react-native";

export const sessionDetailsStyles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#fff" },
  container: { flex: 1, backgroundColor: "#fff" },
  content: { paddingHorizontal: 18, paddingTop: 0, paddingBottom: 28 },

  topCard: { borderRadius: 18, padding: 16, backgroundColor: "#1E66F5" },
  topHeaderRow: { flexDirection: "row", alignItems: "center" },
  topSessionTitle: { color: "#fff", fontWeight: "900", fontSize: 16 },
  topDate: { color: "rgba(255,255,255,0.85)", marginTop: 4, fontSize: 12, fontWeight: "700" },
  topScore: { color: "#fff", fontWeight: "900", fontSize: 28 },
  topScoreLabel: { color: "rgba(255,255,255,0.85)", fontSize: 12, fontWeight: "700" },

  topStatsRow: { flexDirection: "row", gap: 10, marginTop: 14 },
  miniStat: { flex: 1, borderRadius: 14, paddingVertical: 12, paddingHorizontal: 12, backgroundColor: "rgba(255,255,255,0.14)" },
  miniLabel: { color: "rgba(255,255,255,0.9)", fontSize: 12, fontWeight: "800" },
  miniValue: { color: "#fff", fontSize: 18, fontWeight: "900", marginTop: 6 },

  section: { marginTop: 18, fontSize: 16, fontWeight: "900", color: "#111" },

  emptyBox: { marginTop: 12, borderRadius: 16, padding: 14, backgroundColor: "#F6F7FB" },
  emptyTitle: { fontSize: 14, fontWeight: "900", color: "#111" },
  emptyText: { marginTop: 6, fontSize: 12, fontWeight: "700", color: "#6B7280", lineHeight: 16 },

  passageCard: {
    marginTop: 12,
    borderRadius: 18,
    padding: 14,
    backgroundColor: "#fff",
    shadowColor: "#000",
    shadowOpacity: 0.05,
    shadowRadius: 12,
    elevation: 2,
  },
  passageHeader: { flexDirection: "row", gap: 10, alignItems: "center" },
  passageTitleRow: { flexDirection: "row", alignItems: "center", gap: 8 },

  indexBubble: { width: 26, height: 26, borderRadius: 13, backgroundColor: "#EEF3FF", alignItems: "center", justifyContent: "center" },
  indexText: { fontWeight: "900", color: "#1E66F5", fontSize: 12 },

  passageTitle: { fontSize: 14, fontWeight: "900", color: "#111", flexShrink: 1 },
  langPill: { backgroundColor: "#EEF3FF", borderRadius: 999, paddingHorizontal: 8, paddingVertical: 4 },
  langPillText: { fontSize: 11, fontWeight: "900", color: "#1E66F5" },

  passageScore: { fontSize: 20, fontWeight: "900" },
  passageScoreLabel: { fontSize: 11, fontWeight: "800", color: "#666" },

  row2: { flexDirection: "row", gap: 10, marginTop: 12 },
  statBox: { flex: 1, borderRadius: 14, padding: 12, backgroundColor: "#F6F7FB" },
  statBoxLabel: { fontSize: 11, fontWeight: "800", color: "#666" },
  statBoxValue: { marginTop: 6, fontSize: 16, fontWeight: "900", color: "#111" },

  breakdownTitle: { marginTop: 12, fontSize: 12, fontWeight: "900", color: "#111" },
  breakdownRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 8 },

  breakBox: { flexGrow: 1, minWidth: "47%", borderRadius: 14, padding: 10 },
  breakValue: { fontSize: 14, fontWeight: "900" },
  breakLabel: { marginTop: 4, fontSize: 11, fontWeight: "800" },

  toneMis: { backgroundColor: "#FCEEEE" },
  toneSkip: { backgroundColor: "#FFF6E3" },
  toneAdd: { backgroundColor: "#F2ECFF" },
  toneTime: { backgroundColor: "#FFF8D9" },

  numMis: { color: "#D24B4B" },
  numSkip: { color: "#D86B00" },
  numAdd: { color: "#6A3DFF" },
  numTime: { color: "#B08900" },

  toggle: { marginTop: 10 },
  toggleText: { fontSize: 12, fontWeight: "900", color: "#1E66F5" },

  tokensWrap: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  tokenChip: { borderRadius: 10, paddingHorizontal: 10, paddingVertical: 8 },
  tokenText: { fontSize: 12, fontWeight: "800", color: "#111" },

  legendTitle: { fontSize: 12, fontWeight: "900", color: "#111" },
  legendRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 6 },
  legendPill: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6 },
  legendPillText: { fontSize: 12, fontWeight: "800", color: "#666" },
});