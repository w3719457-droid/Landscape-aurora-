import MaterialDesignIcons from "@react-native-vector-icons/material-design-icons";
import { useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import Animated, { FadeIn, FadeInDown, FadeOut } from "react-native-reanimated";

import type { HudSnapshot } from "@/src/game/engine";
import { Line, MISSIONS } from "@/src/game/story";
import { HALF, LANDMARKS } from "@/src/game/layout";
import type { MapBuilding } from "@/src/game/world";
import { useLandscape } from "@/src/components/Landscape";
import { makeStyles, useTheme } from "@/src/theme";

import { Blips, MapLayer } from "./Minimap";

export function DialogueBox({ lines, title, onDone }: { lines: Line[]; title: string; onDone: () => void }) {
  const styles = useStyles();
  const [i, setI] = useState(0);
  const line = lines[i];
  return (
    <Pressable
      testID="dialogue-overlay"
      style={styles.dialogueScrim}
      onPress={() => (i + 1 < lines.length ? setI(i + 1) : onDone())}
    >
      <View style={styles.letterTop}>
        <Text style={styles.missionTitle} testID="dialogue-mission-title">{title.toUpperCase()}</Text>
      </View>
      <Animated.View key={i} entering={FadeInDown.duration(220)} style={styles.dialogue}>
        <Text style={styles.speaker} testID="dialogue-speaker">{line?.speaker}</Text>
        <Text style={styles.dialogueText} testID="dialogue-text">{line?.text}</Text>
        <Text style={styles.tap}>Tap to continue  ({i + 1}/{lines.length})</Text>
      </Animated.View>
    </Pressable>
  );
}

export function PassedBanner({ title, reward }: { title: string; reward: number }) {
  const styles = useStyles();
  return (
    <Animated.View entering={FadeIn.duration(300)} exiting={FadeOut.duration(400)} style={styles.passed} pointerEvents="none" testID="mission-passed-banner">
      <Text style={styles.passedTitle}>MISSION PASSED</Text>
      <Text style={styles.passedSub}>{title} · +₹{reward}</Text>
    </Animated.View>
  );
}

export function WastedOverlay({ onRespawn }: { onRespawn: () => void }) {
  const styles = useStyles();
  return (
    <Animated.View entering={FadeIn.duration(800)} style={styles.wasted} testID="wasted-overlay">
      <Text style={styles.wastedText}>WASTED</Text>
      <Text style={styles.wastedSub}>Hospital bill: -₹100</Text>
      <Pressable testID="respawn-button" style={styles.primaryBtn} onPress={onRespawn}>
        <Text style={styles.primaryText}>RESPAWN</Text>
      </Pressable>
    </Animated.View>
  );
}

export function PauseMenu({ onResume, onQuit, onRestartMission, soundOn, onToggleSound }: { onResume: () => void; onQuit: () => void; onRestartMission: () => void; soundOn: boolean; onToggleSound: () => void }) {
  const styles = useStyles();
  return (
    <Animated.View entering={FadeIn.duration(150)} style={styles.scrimCenter} testID="pause-menu">
      <Text style={styles.pauseTitle}>PAUSED</Text>
      <Pressable testID="pause-resume-button" style={styles.primaryBtn} onPress={onResume}>
        <Text style={styles.primaryText}>RESUME</Text>
      </Pressable>
      <Pressable testID="pause-sound-button" style={styles.secondaryBtn} onPress={onToggleSound}>
        <Text style={styles.secondaryText}>SOUND: {soundOn ? "ON" : "OFF"}</Text>
      </Pressable>
      <Pressable testID="pause-respawn-button" style={styles.secondaryBtn} onPress={onRestartMission}>
        <Text style={styles.secondaryText}>RETURN TO SPAWN</Text>
      </Pressable>
      <Pressable testID="pause-quit-button" style={styles.secondaryBtn} onPress={onQuit}>
        <Text style={styles.secondaryText}>SAVE & QUIT</Text>
      </Pressable>
    </Animated.View>
  );
}

const MAP_W = 2200;
const MAP_H = 1500;

export function FullMap({ hud, buildings, onClose }: { hud: HudSnapshot; buildings: MapBuilding[]; onClose: () => void }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const { width, height } = useLandscape();
  const s = Math.min((width - 130) / MAP_W, (height - 30) / MAP_H);
  const ox = -(HALF - MAP_W / 2) * s;
  const oz = -(HALF - MAP_H / 2) * s;
  const P = (v: number) => (v + HALF) * s;
  return (
    <Animated.View entering={FadeIn.duration(150)} style={styles.scrimCenter} testID="full-map">
      <View style={[styles.mapFrame, { width: MAP_W * s, height: MAP_H * s }]}>
        <View style={{ position: "absolute", left: ox, top: oz }}>
          <MapLayer s={s} buildings={buildings} />
          <View style={{ position: "absolute", left: 0, top: 0 }}>
            <Blips hud={hud} s={s} size={8} />
          </View>
          {LANDMARKS.map((l, i) => (
            <Text key={i} style={[styles.mapLabel, l.big && styles.mapLabelBig, { left: P(l.x) - 50, top: P(l.z) - 6, width: 100, textAlign: "center" }]}>
              {l.name}
            </Text>
          ))}
          <View style={{ position: "absolute", left: P(hud.px) - 10, top: P(hud.pz) - 10, transform: [{ rotate: `${-hud.camYaw}rad` }] }}>
            <MaterialDesignIcons name="navigation" size={20} color={colors.warning} />
          </View>
        </View>
        <Text style={styles.mapTitle}>AURORA ISLAND</Text>
      </View>
      <Pressable testID="full-map-close" style={styles.closeBtn} onPress={onClose}>
        <MaterialDesignIcons name="close" size={24} color={colors.onHud} />
      </Pressable>
    </Animated.View>
  );
}

export function Journal({ hud, missionIdx, onClose }: { hud: HudSnapshot | null; missionIdx: number; onClose: () => void }) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <Animated.View entering={FadeIn.duration(150)} style={styles.scrimCenter} testID="journal-panel">
      <View style={styles.journal}>
        <View style={styles.journalHead}>
          <MaterialDesignIcons name="book-open-variant" size={22} color={colors.brandPrimary} />
          <Text style={styles.journalTitle}>{"Keshav's Journal"}</Text>
          <Pressable testID="journal-close" onPress={onClose} hitSlop={10}>
            <MaterialDesignIcons name="close" size={22} color={colors.onHud} />
          </Pressable>
        </View>
        <Text style={styles.journalObj} testID="journal-objective">Current: {hud?.objective}</Text>
        <ScrollView style={{ maxHeight: 200 }}>
          {MISSIONS.map((m, i) => {
            const done = i < missionIdx;
            const cur = i === missionIdx;
            return (
              <View key={m.id} style={styles.mRow} testID={`journal-mission-${m.id}`}>
                <MaterialDesignIcons
                  name={done ? "check-circle" : cur ? "map-marker-star" : "lock"}
                  size={18}
                  color={done ? colors.success : cur ? colors.warning : colors.muted}
                />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.mTitle, !done && !cur && { color: colors.muted }]}>
                    {i + 1}. {done || cur ? m.title : "???"}
                  </Text>
                  {done || cur ? <Text style={styles.mDesc}>{m.objective} · ₹{m.reward}</Text> : null}
                </View>
              </View>
            );
          })}
        </ScrollView>
      </View>
    </Animated.View>
  );
}

const useStyles = makeStyles((c) => ({
  dialogueScrim: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, justifyContent: "space-between" },
  letterTop: { height: 44, backgroundColor: "rgba(0,0,0,0.75)", alignItems: "center", justifyContent: "center" },
  missionTitle: { color: c.warning, fontWeight: "900", letterSpacing: 3, fontSize: 14 },
  dialogue: {
    marginHorizontal: "15%",
    marginBottom: 24,
    padding: 16,
    borderRadius: 14,
    backgroundColor: c.hudStrong,
    borderLeftWidth: 4,
    borderLeftColor: c.brandPrimary,
  },
  speaker: { color: c.brandPrimary, fontWeight: "900", fontSize: 14, marginBottom: 4 },
  dialogueText: { color: c.onHud, fontSize: 16, lineHeight: 22 },
  tap: { color: c.muted, fontSize: 11, marginTop: 8, textAlign: "right" },
  passed: { position: "absolute", top: "30%", left: 0, right: 0, alignItems: "center" },
  passedTitle: { color: c.warning, fontSize: 36, fontWeight: "900", letterSpacing: 2, textShadowColor: "#000", textShadowRadius: 8 },
  passedSub: { color: c.onHud, fontSize: 16, fontWeight: "700", textShadowColor: "#000", textShadowRadius: 6 },
  wasted: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(60,0,0,0.55)", alignItems: "center", justifyContent: "center" },
  wastedText: { color: c.error, fontSize: 56, fontWeight: "900", letterSpacing: 4, textShadowColor: "#000", textShadowRadius: 10 },
  wastedSub: { color: c.onHud, fontSize: 14, marginBottom: 16 },
  scrimCenter: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: c.scrim, alignItems: "center", justifyContent: "center", gap: 12 },
  pauseTitle: { color: c.onHud, fontSize: 32, fontWeight: "900", letterSpacing: 4, marginBottom: 8 },
  primaryBtn: { minWidth: 220, paddingVertical: 12, borderRadius: 24, backgroundColor: c.brandPrimary, alignItems: "center" },
  primaryText: { color: c.onBrandPrimary, fontWeight: "900", letterSpacing: 2 },
  secondaryBtn: { minWidth: 220, paddingVertical: 12, borderRadius: 24, borderWidth: 1.5, borderColor: c.borderStrong, alignItems: "center" },
  secondaryText: { color: c.onHud, fontWeight: "800", letterSpacing: 2 },
  mapFrame: { backgroundColor: c.mapWater, borderRadius: 12, overflow: "hidden", borderWidth: 2, borderColor: c.borderStrong },
  mapLabelBig: { fontSize: 11, color: "#ffd23f" },
  mapTitle: { position: "absolute", left: 10, top: 8, color: "#ffffff", fontWeight: "900", letterSpacing: 3, fontSize: 12 },
  mapLabel: { position: "absolute", color: c.onHud, fontSize: 10, fontWeight: "900", letterSpacing: 1, textShadowColor: "#000", textShadowRadius: 4 },
  closeBtn: { position: "absolute", top: 16, right: 24, width: 44, height: 44, borderRadius: 22, backgroundColor: c.hudStrong, alignItems: "center", justifyContent: "center" },
  journal: { width: 420, maxWidth: "80%", padding: 16, borderRadius: 16, backgroundColor: c.surfaceSecondary, borderWidth: 1, borderColor: c.border },
  journalHead: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 8 },
  journalTitle: { flex: 1, color: c.onSurface, fontSize: 18, fontWeight: "900" },
  journalObj: { color: c.warning, fontSize: 13, fontWeight: "700", marginBottom: 8 },
  mRow: { flexDirection: "row", gap: 10, paddingVertical: 8, borderTopWidth: 1, borderTopColor: c.divider },
  mTitle: { color: c.onSurface, fontWeight: "800", fontSize: 14 },
  mDesc: { color: c.onSurfaceTertiary, fontSize: 12, marginTop: 2 },
}));
