"use client";

import { useTheme } from "next-themes";

import { useHydrated } from "@/hooks/use-hydrated";
import { isThemeValue, type ThemeValue } from "@/lib/themes";

export type ThemeChoice = ThemeValue | "system";

function selectedTheme(theme: string | undefined): ThemeChoice {
  // next-themes also accepts the aliases used by the D shortcut.
  if (theme === "light") return "theme-erasmus-light";
  if (theme === "dark") return "theme-erasmus-dark";
  return isThemeValue(theme) ? theme : "system";
}

export function useThemePreference() {
  const hydrated = useHydrated();
  const { theme, setTheme, systemTheme } = useTheme();
  return {
    hydrated,
    theme: hydrated ? selectedTheme(theme) : null,
    systemTheme,
    setTheme: (choice: string) => {
      if (choice === "system" || isThemeValue(choice)) setTheme(choice);
    },
  };
}
