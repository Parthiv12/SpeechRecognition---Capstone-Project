// Author: Angelo
// To make theme preference global
import React, { createContext, useContext, useEffect, useMemo, useState } from "react";
import { useColorScheme } from "react-native";
import * as SecureStore from "expo-secure-store";
import { darkTheme, lightTheme, Theme } from "./theme";

export type ThemePreference = "light" | "dark" | "system";

type ThemeContextValue = {
  theme: Theme;
  preference: ThemePreference;
  setPreference: (p: ThemePreference) => Promise<void>;
};

const THEME_PREF_KEY = "theme_preference";
const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const scheme = useColorScheme();
  const [preference, setPreferenceState] = useState<ThemePreference>("light");
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    const load = async () => {
      try {
        const saved = await SecureStore.getItemAsync(THEME_PREF_KEY);
        if (saved === "light" || saved === "dark" || saved === "system") {
          setPreferenceState(saved);
        }
      } catch {}
      setHydrated(true);
    };
    load();
  }, []);

  const setPreference = async (p: ThemePreference) => {
    setPreferenceState(p);
    try {
      await SecureStore.setItemAsync(THEME_PREF_KEY, p);
    } catch {}
  };

  const theme = useMemo(() => {
    if (!hydrated) return lightTheme;
    if (preference === "dark") return darkTheme;
    if (preference === "system") return scheme === "dark" ? darkTheme : lightTheme;
    return lightTheme;
  }, [preference, scheme, hydrated]);

  const value = useMemo(() => ({ theme, preference, setPreference }), [theme, preference]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): Theme {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useTheme must be used within ThemeProvider");
  return ctx.theme;
}

export function useThemePreference() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useThemePreference must be used within ThemeProvider");
  return { preference: ctx.preference, setPreference: ctx.setPreference };
}