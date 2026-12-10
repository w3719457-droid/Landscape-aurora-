import MaterialDesignIcons from "@react-native-vector-icons/material-design-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { Pressable, Text, View } from "react-native";
import Animated, { FadeIn, FadeInLeft, FadeInRight } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { SaveData } from "@/src/game/engine";
import { loadSave } from "@/src/game/save";
import { sound } from "@/src/game/sound";
import { MISSIONS } from "@/src/game/story";
import { makeStyles, useTheme } from "@/src/theme";

export default function Menu() {
  const styles = useStyles();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const [save, setSave] = useState<SaveData | null>(null);
  const [showControls, setShowControls] = useState(false);

  useFocusEffect(
    useCallback(() => {
      loadSave().then(setSave);
    }, []),
  );

  const chapter = save ? (save.missionIdx >= MISSIONS.length ? "Free Roam" : MISSIONS[save.missionIdx].title) : "";

  return (
    <View style={styles.root} testID="main-menu">
      <LinearGradient colors={["#0B0F14", "#1a1030", "#3a1f2e"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.bg} />
      <View style={[styles.content, { paddingLeft: insets.left + 40, paddingRight: insets.right + 40, paddingTop: insets.top + 24, paddingBottom: insets.bottom + 24 }]}>
        <Animated.View entering={FadeInLeft.duration(500)} style={styles.left}>
          <Text style={styles.kicker}>AURORA GAME COMPANY</Text>
          <Text style={styles.title} testID="game-title">AURORA</Text>
          <Text style={styles.subtitle}>{"Keshav's Story · Chapter 1"}</Text>
          <Text style={styles.tag}>An offline open-world island adventure</Text>
          <View style={styles.badges}>
            {["EXPLORE", "FIGHT", "STORY"].map((b) => (
              <View key={b} style={styles.badge}>
                <Text style={styles.badgeText}>{b}</Text>
              </View>
            ))}
          </View>
        </Animated.View>

        <Animated.View entering={FadeInRight.duration(500).delay(150)} style={styles.right}>
          {save ? (
            <Pressable testID="continue-button" style={({ pressed }) => [styles.primary, pressed && styles.pressed]} onPress={() => {
              sound.init();
              sound.startMusic();
              router.push("/game?mode=continue");
            }}>
              <MaterialDesignIcons name="play" size={22} color={colors.onBrandPrimary} />
              <View>
                <Text style={styles.primaryText}>CONTINUE</Text>
                <Text style={styles.primarySub}>{chapter} · ₹{save.money.toLocaleString("en-IN")}</Text>
              </View>
            </Pressable>
          ) : null}
          <Pressable
            testID="new-game-button"
            style={({ pressed }) => [save ? styles.secondary : styles.primary, pressed && styles.pressed]}
            onPress={() => {
              sound.init();
              sound.startMusic();
              router.push("/game?mode=new");
            }}
          >
            <MaterialDesignIcons name={save ? "restart" : "play"} size={22} color={save ? colors.onSurface : colors.onBrandPrimary} />
            <Text style={save ? styles.secondaryText : styles.primaryText}>NEW GAME</Text>
          </Pressable>
          <Pressable testID="controls-button" style={({ pressed }) => [styles.secondary, pressed && styles.pressed]} onPress={() => setShowControls(true)}>
            <MaterialDesignIcons name="gamepad-variant" size={22} color={colors.onSurface} />
            <Text style={styles.secondaryText}>CONTROLS</Text>
          </Pressable>
        </Animated.View>
      </View>

      {showControls ? (
        <Animated.View entering={FadeIn.duration(150)} style={styles.scrim} testID="controls-panel">
          <View style={styles.panel}>
            <Text style={styles.panelTitle}>How to play</Text>
            {[
              ["gesture-swipe", "Left stick: move Keshav"],
              ["gesture-swipe-horizontal", "Drag anywhere on the right: rotate camera"],
              ["hand-back-right", "Fist: punch  ·  Crosshair: shoot"],
              ["pistol", "Weapon button: open the weapon wheel"],
              ["chevron-double-up", "Jump  ·  Crouch  ·  Sprint toggle"],
              ["chat-processing", "Pink bubble: Keshav's story journal"],
            ].map(([i, t]) => (
              <View key={t} style={styles.row}>
                <MaterialDesignIcons name={i as any} size={18} color={colors.brandSecondary} />
                <Text style={styles.rowText}>{t}</Text>
              </View>
            ))}
            <Pressable testID="controls-close" style={[styles.primary, { marginTop: 12 }]} onPress={() => setShowControls(false)}>
              <Text style={styles.primaryText}>GOT IT</Text>
            </Pressable>
          </View>
        </Animated.View>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.surface },
  bg: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0 },
  content: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  left: { flex: 1 },
  kicker: { color: c.brandSecondary, fontSize: 11, fontWeight: "800", letterSpacing: 4 },
  title: { color: c.onSurface, fontSize: 64, fontWeight: "900", letterSpacing: 8, lineHeight: 70 },
  subtitle: { color: c.brandPrimary, fontSize: 18, fontWeight: "800", letterSpacing: 1 },
  tag: { color: c.muted, fontSize: 13, marginTop: 6 },
  badges: { flexDirection: "row", gap: 8, marginTop: 16 },
  badge: { borderWidth: 1, borderColor: c.border, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 4 },
  badgeText: { color: c.onSurfaceSecondary, fontSize: 10, fontWeight: "800", letterSpacing: 2 },
  right: { width: 280, gap: 12 },
  primary: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10, minHeight: 52, borderRadius: 26, backgroundColor: c.brandPrimary, paddingHorizontal: 20 },
  primaryText: { color: c.onBrandPrimary, fontWeight: "900", letterSpacing: 2, fontSize: 15 },
  primarySub: { color: c.onBrandPrimary, fontSize: 11, opacity: 0.85 },
  secondary: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10, minHeight: 52, borderRadius: 26, borderWidth: 1.5, borderColor: c.borderStrong, paddingHorizontal: 20 },
  secondaryText: { color: c.onSurface, fontWeight: "900", letterSpacing: 2, fontSize: 15 },
  pressed: { transform: [{ scale: 0.97 }], opacity: 0.9 },
  scrim: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: c.scrim, alignItems: "center", justifyContent: "center" },
  panel: { width: 420, maxWidth: "85%", padding: 20, borderRadius: 16, backgroundColor: c.surfaceSecondary, borderWidth: 1, borderColor: c.border },
  panelTitle: { color: c.onSurface, fontSize: 18, fontWeight: "900", marginBottom: 8 },
  row: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 5 },
  rowText: { color: c.onSurfaceSecondary, fontSize: 13 },
}));
