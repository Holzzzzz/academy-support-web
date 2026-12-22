export type Theme = "light" | "dark";

export const THEME_STORAGE_KEY = "academy-theme";
export const MAP_PALETTE_STORAGE_KEY = "academy-map-palette";

export const THEME_COLORS: Record<Theme, string> = {
  light: "#f5f4ef",
  dark: "#0a0e13",
};
