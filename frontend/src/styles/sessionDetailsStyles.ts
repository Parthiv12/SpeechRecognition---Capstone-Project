// styles for the Session Details screen (theme-based)
// This file was coded by Angelo; converted to theme tokens for light now + dark later.
import { StyleSheet } from "react-native";
import type { Theme } from "../theme/theme";

export const makeSessionDetailsStyles = (t: Theme) =>
  StyleSheet.create({
    safe: { flex: 1, backgroundColor: t.colors.bg },
    container: { flex: 1, backgroundColor: t.colors.bg },
    content: { paddingHorizontal: t.spacing.screenX, paddingTop: 0, paddingBottom: 28 },

    // Added by Angelo: make top card match the dark "surface" cards (no bright primary slab)
    topCard: {
      borderRadius: 18,
      padding: 16,
      backgroundColor: t.colors.surface,
      borderWidth: 1,
      borderColor: t.colors.border,
      borderLeftWidth: 3,
      borderLeftColor: t.colors.primary,
      shadowColor: "#000",
      shadowOpacity: 0.06,
      shadowRadius: 14,
      elevation: 2,
    },
    topHeaderRow: { flexDirection: "row", alignItems: "center" },

    // Added by Angelo: remove hardcoded white text
    topSessionTitle: { color: t.colors.text, fontWeight: "900", fontSize: 16 },
    topDate: { color: t.colors.textMuted, marginTop: 4, fontSize: 12, fontWeight: "700" },

    // Added by Angelo: score should feel like part of the card, not a billboard
    topScore: { color: t.colors.text, fontWeight: "900", fontSize: 26 },
    topScoreLabel: { color: t.colors.textMuted, fontSize: 12, fontWeight: "800" },

    topStatsRow: { flexDirection: "row", gap: 10, marginTop: 14 },

    // Added by Angelo: mini stats now look like normal tiles (surface2 + border)
    miniStat: {
      flex: 1,
      borderRadius: 14,
      paddingVertical: 12,
      paddingHorizontal: 12,
      backgroundColor: t.colors.surface2,
      borderWidth: 1,
      borderColor: t.colors.border,
    },
    miniLabel: { color: t.colors.textMuted, fontSize: 12, fontWeight: "800" },
    miniValue: { color: t.colors.text, fontSize: 18, fontWeight: "900", marginTop: 6 },

    section: { marginTop: 18, fontSize: 16, fontWeight: "900", color: t.colors.text },

    emptyBox: { marginTop: 12, borderRadius: 16, padding: 14, backgroundColor: t.colors.surface2 },
    emptyTitle: { fontSize: 14, fontWeight: "900", color: t.colors.text },
    emptyText: { marginTop: 6, fontSize: 12, fontWeight: "700", color: t.colors.textMuted, lineHeight: 16 },

    passageCard: {
      marginTop: 12,
      borderRadius: 18,
      padding: 14,
      backgroundColor: t.colors.surface,
      shadowColor: "#000",
      shadowOpacity: 0.05,
      shadowRadius: 12,
      elevation: 2,
      borderWidth: 1,
      borderColor: t.colors.border,
    },
    passageHeader: { flexDirection: "row", gap: 10, alignItems: "center" },
    passageTitleRow: { flexDirection: "row", alignItems: "center", gap: 8 },

    indexBubble: {
      width: 26,
      height: 26,
      borderRadius: 13,
      backgroundColor: t.colors.primarySoft,
      alignItems: "center",
      justifyContent: "center",
    },
    indexText: { fontWeight: "900", color: t.colors.primary, fontSize: 12 },

    passageTitle: { fontSize: 14, fontWeight: "900", color: t.colors.text, flexShrink: 1 },
    langPill: { backgroundColor: t.colors.primarySoft, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 4 },
    langPillText: { fontSize: 11, fontWeight: "900", color: t.colors.primary },

    passageScore: { fontSize: 20, fontWeight: "900" },
    passageScoreLabel: { fontSize: 11, fontWeight: "800", color: t.colors.textMuted },

    row2: { flexDirection: "row", gap: 10, marginTop: 12 },
    statBox: { flex: 1, borderRadius: 14, padding: 12, backgroundColor: t.colors.surface2 },
    statBoxLabel: { fontSize: 11, fontWeight: "800", color: t.colors.textMuted },
    statBoxValue: { marginTop: 6, fontSize: 16, fontWeight: "900", color: t.colors.text },

    statBoxCorrect: { backgroundColor: "rgba(46,125,50,0.12)" },
    statLabelCorrect: { color: t.colors.success },
    statValueCorrect: { color: t.colors.success },

    breakdownTitle: { marginTop: 12, fontSize: 12, fontWeight: "900", color: t.colors.text },
    breakdownRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 10 },

    breakBox: { flexGrow: 1, minWidth: "47%", borderRadius: 14, padding: 8 },
    breakValue: { fontSize: 14, fontWeight: "900" },
    breakLabel: { marginTop: 4, fontSize: 11, fontWeight: "800" },

    toneMis: { backgroundColor: "rgba(210, 75, 75, 0.1)" },
    toneSkip: { backgroundColor: "rgba(216,107,0,0.10)" },
    toneAdd: { backgroundColor: "rgba(106,61,255,0.10)" },
    toneTime: { backgroundColor: "rgba(176,137,0,0.12)" },

    numMis: { color: t.colors.danger },
    numSkip: { color: t.colors.warning },
    numAdd: { color: "#6A3DFF" },
    numTime: { color: "#B08900" },

    toggle: { marginTop: 10, paddingVertical: 8 },
    toggleText: { fontSize: 12, fontWeight: "900", color: t.colors.primary },

    tokensWrap: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
    tokenChip: { borderRadius: 10, paddingHorizontal: 10, paddingVertical: 8 },
    tokenText: { fontSize: 12, fontWeight: "800", color: t.colors.text },

    // Added for user audio playback waveform
    waveForm: {
      flex: 1,
      flexDirection: "row",
      alignItems: "center",
      paddingVertical: 10,
      paddingHorizontal: 10,
      paddingLeft: 6,
      borderRadius: 12,
      backgroundColor: t.colors.surface2,
      borderWidth: 1,
      borderColor: t.colors.border,
      height: 48,
    },
    audioTime: {
      marginTop: 6,
      fontSize: 10,
      color: t.colors.primary,
      alignSelf: "flex-end",
    },
    playButton: {
      width: 34,
      height: 34,
      borderRadius: 22,
      backgroundColor: t.colors.primary,
      justifyContent: "center",
      alignItems: "center",
    },
    waveContainer: {
      flexDirection: "row",
      alignItems: "flex-end",
      flex: 1,
      marginLeft: 18,
    },
    waveBar: {
      width: 3,
      backgroundColor: t.colors.primary,
      marginHorizontal: 2,
      borderRadius: 2,
    },
  });