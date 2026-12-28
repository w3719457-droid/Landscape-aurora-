// Design tokens for Aurora: Keshav's Story (dark game HUD theme).
import { useMemo } from "react";
import { Appearance, StyleSheet, useColorScheme } from "react-native";

export type ColorScheme = "light" | "dark";

const light = {
  surface: "#0B0F14",
  onSurface: "#F2F4F7",
  surfaceSecondary: "#151B23",
  onSurfaceSecondary: "#D5DBE3",
  surfaceTertiary: "#1F2731",
  onSurfaceTertiary: "#A7B0BC",
  surfaceInverse: "#F2F4F7",
  onSurfaceInverse: "#0B0F14",
  muted: "#8A94A3",

  brand: "#FF2E7E",
  onBrand: "#FFFFFF",
  brandPrimary: "#FF2E7E",
  onBrandPrimary: "#FFFFFF",
  brandSecondary: "#2FD6FF",
  onBrandSecondary: "#0B0F14",
  brandTertiary: "#3A1F2E",
  onBrandTertiary: "#FFC2D9",

  success: "#3DDC84",
  onSuccess: "#06210F",
  warning: "#FFD23F",
  onWarning: "#1E1600",
  error: "#E5383B",
  onError: "#FFFFFF",
  info: "#2FD6FF",
  onInfo: "#0B0F14",

  border: "rgba(255,255,255,0.18)",
  borderStrong: "rgba(255,255,255,0.45)",
  divider: "rgba(255,255,255,0.12)",

  // game HUD
  hud: "rgba(12,18,26,0.55)",
  hudStrong: "rgba(12,18,26,0.82)",
  onHud: "#FFFFFF",
  scrim: "rgba(0,0,0,0.6)",
  mapWater: "#2b6f9e",
  mapLand: "#5f8f3e",
  mapForest: "#3e6b2c",
  mapMountain: "#9a958d",
  mapDesert: "#d69a5a",
  mapCity: "#8d8f86",
  mapRoad: "#d8d8d0",
  mapBuilding: "#3c4450",
};

export type ThemeColors = typeof light;

export const defaultScheme = "light" satisfies ColorScheme;

export const themes: { light: ThemeColors; dark?: ThemeColors } = { light };

export function setColorScheme(scheme: ColorScheme | null) {
  Appearance.setColorScheme?.(scheme ?? "unspecified");
}

setColorScheme?.(themes.dark ? null : defaultScheme);

export function useTheme(): { scheme: ColorScheme; colors: ThemeColors } {
  const system = useColorScheme();
  const scheme: ColorScheme = system && themes[system] ? system : defaultScheme;
  return { scheme, colors: themes[scheme] ?? themes.light };
}

export const colors = light;

export function makeStyles<T extends StyleSheet.NamedStyles<T> | StyleSheet.NamedStyles<any>>(
  factory: (colors: ThemeColors) => T & StyleSheet.NamedStyles<any>,
): () => T {
  return function useStyles(): T {
    const { colors } = useTheme();
    return useMemo(() => StyleSheet.create(factory(colors)), [colors]);
  };
}
