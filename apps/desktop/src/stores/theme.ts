import { create } from "zustand";

export type Theme = "dark" | "light";

const STORAGE_KEY = "finsight_theme";

function readStoredTheme(): Theme {
  try {
    return window.localStorage.getItem(STORAGE_KEY) === "light" ? "light" : "dark";
  } catch {
    return "dark";
  }
}

function applyTheme(theme: Theme): void {
  document.documentElement.dataset.theme = theme;
}

const initial = readStoredTheme();
applyTheme(initial);

export const useTheme = create<{ theme: Theme; toggle: () => void }>((set, get) => ({
  theme: initial,
  toggle: () => {
    const theme: Theme = get().theme === "dark" ? "light" : "dark";
    // Атрибут виставляється до оновлення стану, щоб графіки прочитали вже нові кольори.
    applyTheme(theme);
    try {
      window.localStorage.setItem(STORAGE_KEY, theme);
    } catch {
      // Сховище недоступне: тема діятиме лише до перезапуску.
    }
    set({ theme });
  },
}));
