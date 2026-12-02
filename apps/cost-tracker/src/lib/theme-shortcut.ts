"use client";

import { useSyncExternalStore } from "react";

export const themeShortcutKey = "d";

const storageKey = "cost-tracker:theme-shortcut";
const changeEvent = "cost-tracker:theme-shortcut-change";
let sessionPreference: boolean | undefined;

export function isThemeShortcutEnabled() {
  try {
    return sessionPreference ?? window.localStorage.getItem(storageKey) !== "off";
  } catch {
    return sessionPreference ?? true;
  }
}

function subscribe(onChange: () => void) {
  function onStorage(event: StorageEvent) {
    if (event.key === storageKey || event.key === null) onChange();
  }

  window.addEventListener(changeEvent, onChange);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(changeEvent, onChange);
    window.removeEventListener("storage", onStorage);
  };
}

function setThemeShortcutEnabled(enabled: boolean) {
  try {
    window.localStorage.setItem(storageKey, enabled ? "on" : "off");
    sessionPreference = undefined;
  } catch {
    // Keep the opt-out effective in this tab when storage is unavailable.
    sessionPreference = enabled;
  }
  window.dispatchEvent(new Event(changeEvent));
}

export function useThemeShortcutPreference() {
  const enabled = useSyncExternalStore(
    subscribe,
    isThemeShortcutEnabled,
    () => undefined,
  );
  return [enabled, setThemeShortcutEnabled] as const;
}
