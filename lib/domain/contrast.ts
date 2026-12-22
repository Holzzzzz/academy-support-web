function normalizeHex(hex: string): string {
  return hex.replace("#", "").trim();
}

/** Относительная яркость sRGB по WCAG. */
export function hexLuminance(hex: string): number {
  const value = normalizeHex(hex);
  if (!/^[0-9a-fA-F]{6}$/.test(value)) return 0.5;
  const channels = [0, 2, 4].map((offset) => {
    const channel = parseInt(value.slice(offset, offset + 2), 16) / 255;
    return channel <= 0.03928
      ? channel / 12.92
      : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return (
    0.2126 * (channels[0] ?? 0) +
    0.7152 * (channels[1] ?? 0) +
    0.0722 * (channels[2] ?? 0)
  );
}

export function contrastRatio(foreground: string, background: string): number {
  const first = hexLuminance(foreground);
  const second = hexLuminance(background);
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
}

export function plaqueInk(hex: string): "dark" | "light" {
  return hexLuminance(hex) > 0.2 ? "dark" : "light";
}

export function plaqueInkColor(hex: string): string {
  return plaqueInk(hex) === "dark" ? "#10151d" : "#ffffff";
}

export function plaqueMetaInk(hex: string): "dark" | "light" {
  return plaqueInk(hex);
}
