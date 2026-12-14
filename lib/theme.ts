export type Theme = "light" | "dark";

export const THEME_STORAGE_KEY = "academy-theme";

export const THEME_COLORS: Record<Theme, string> = {
  light: "#f4f1ea",
  dark: "#070c15",
};
