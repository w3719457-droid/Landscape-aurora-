import MaterialDesignIcons from "@react-native-vector-icons/material-design-icons";
import { GLView } from "expo-gl";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import Animated, { FadeIn, FadeOut } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ActionButtons } from "@/src/components/game/ActionButtons";
import { Joystick } from "@/src/components/game/Joystick";
import { LookPad } from "@/src/components/game/LookPad";
import { Minimap } from "@/src/components/game/Minimap";
import { DialogueBox, FullMap, Journal, PassedBanner, PauseMenu, WastedOverlay } from "@/src/components/game/Overlays";
import { WeaponWheel } from "@/src/components/game/WeaponWheel";
import { Game, GameEvent, HudSnapshot, SaveData } from "@/src/game/engine";
import { loadRigs } from "@/src/game/models";
import { clearSave, loadSave, writeSave } from "@/src/game/save";
import { sound } from "@/src/game/sound";
import { Line } from "@/src/game/story";
import { heightAt, PLACES } from "@/src/game/world";
import { makeStyles, useTheme } from "@/src/theme";

type Modal = "wheel" | "pause" | "map" | "journal" | null;

export default function GameScreen() {
  const styles = useStyles();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { mode } = useLocalSearchParams<{ mode?: string }>();
  const gameRef = useRef<Game | null>(null);
  const saveRef = useRef<SaveData | null>(null);
  const [ready, setReady] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [dialogue, setDialogue] = useState<{ lines: Line[]; title: string; key: number } | null>(null);
  const [passed, setPassed] = useState<{ title: string; reward: number } | null>(null);
  const [gain, setGain] = useState<{ amount: number; key: number } | null>(null);
  const [wasted, setWasted] = useState(false);
  const [hurt, setHurt] = useState(false);
  const [modal, setModalState] = useState<Modal>(null);
  const [, setTick] = useState(0);
  const dialogueRef = useRef(false);
  const [toast, setToast] = useState<{ text: string; key: number } | null>(null);
  const [soundOn, setSoundOn] = useState(sound.enabled);

  useEffect(() => {
    (async () => {
      if (mode === "new") await clearSave();
      else saveRef.current = await loadSave();
      await loadRigs();
      setReady(true);
    })();
  }, [mode]);

  const onEvent = useCallback((e: GameEvent) => {
    if (e.type === "dialogue") {
      dialogueRef.current = true;
      setDialogue({ lines: e.lines, title: e.title, key: Date.now() });
    } else if (e.type === "money") {
      setGain({ amount: e.amount, key: Date.now() });
      setTimeout(() => setGain(null), 2200);
    } else if (e.type === "passed") {
      setPassed({ title: e.title, reward: e.reward });
      sound.play("passed");
      setTimeout(() => setPassed(null), 3000);
      const g = gameRef.current;
      if (g) writeSave({ ...g.getSave(), missionIdx: g.missionIdx + 1 });
    } else if (e.type === "wasted") {
      sound.play("wasted");
      setTimeout(() => setWasted(true), 900);
    } else if (e.type === "sfx") {
      sound.play(e.id);
    } else if (e.type === "toast") {
      setToast({ text: e.text, key: Date.now() });
      setTimeout(() => setToast(null), 2200);
    } else if (e.type === "hurt") {
      sound.play("hurt");
      setHurt(true);
      setTimeout(() => setHurt(false), 160);
    }
  }, []);

  const save = useCallback(async () => {
    const g = gameRef.current;
    if (g && !g.dead) await writeSave(g.getSave());
  }, []);

  useEffect(() => {
    const id = setInterval(save, 12000);
    return () => {
      clearInterval(id);
      save();
      gameRef.current?.stop();
      sound.stopAll();
    };
  }, [save]);

  const setModal = (m: Modal) => {
    const g = gameRef.current;
    setModalState(m);
    if (!g) return;
    g.timeScale = m === "wheel" ? 0.15 : 1;
    g.paused = dialogueRef.current || (m !== null && m !== "wheel");
  };

  const onContextCreate = (gl: any) => {
    sound.init();
    sound.startMusic();
    const g = new Game(gl, saveRef.current, onEvent, (h) => {
      setHud(h);
      sound.setEngine(!!h.driving && !!g.driving?.engineOn && !g.paused, Math.min(1, h.kmh / 120));
      sound.setSiren(g.paused ? 999 : h.sirenNear);
    });
    gameRef.current = g;
    if (__DEV__) (globalThis as any).__game = g;
    g.start();
    setLoaded(true);
  };

  const finishDialogue = () => {
    dialogueRef.current = false;
    setDialogue(null);
    gameRef.current?.dialogueDone();
  };

  const g = gameRef.current;
  const dist = hud?.marker ? Math.round(Math.hypot(hud.marker.x - hud.px, hud.marker.z - hud.pz)) : null;

  return (
    <View style={styles.root} testID="game-screen">
      {ready ? <GLView style={styles.gl} onContextCreate={onContextCreate} testID="game-canvas" /> : null}
      <LookPad game={gameRef} />

      {hud?.aiming && !modal && !dialogue ? (
        <View style={styles.crosshairWrap} pointerEvents="none" testID="crosshair">
          <View style={styles.crossH} />
          <View style={styles.crossV} />
          <View style={styles.crossDot} />
        </View>
      ) : null}

      {hurt ? <View style={styles.hurt} pointerEvents="none" /> : null}

      {hud && !dialogue ? (
        <>
          {/* top-left: menu + minimap + money */}
          <View style={[styles.topLeft, { left: insets.left + 12, top: insets.top + 10 }]} pointerEvents="box-none">
            <View style={styles.sideCol}>
              <Pressable testID="pause-button" style={styles.smallBtn} onPress={() => setModal("pause")}>
                <MaterialDesignIcons name="pause" size={20} color={colors.onHud} />
              </Pressable>
              <Pressable testID="map-button" style={styles.smallBtn} onPress={() => setModal("map")}>
                <MaterialDesignIcons name="map" size={20} color={colors.onHud} />
              </Pressable>
            </View>
            <View>
              <Minimap hud={hud} buildings={g?.world.mapBuildings ?? []} onPress={() => setModal("map")} />
              <View style={styles.moneyBox}>
                {hud.wanted > 0 ? (
                  <View style={styles.stars} testID="wanted-stars">
                    {[1, 2, 3, 4, 5].map((k) => (
                      <MaterialDesignIcons key={k} name={k <= hud.wanted ? "star" : "star-outline"} size={15} color={k <= hud.wanted ? colors.warning : colors.muted} />
                    ))}
                  </View>
                ) : null}
                <Text style={styles.money} testID="money-display">₹{hud.money.toLocaleString("en-IN")}</Text>
                {gain ? (
                  <Animated.View key={gain.key} entering={FadeIn} exiting={FadeOut} style={styles.gainPill}>
                    <Text style={styles.gainText} testID="money-gain">+₹{gain.amount}</Text>
                  </Animated.View>
                ) : null}
              </View>
            </View>
          </View>

          {/* top-center objective */}
          <View style={[styles.objective, { top: insets.top + 10 }]} pointerEvents="none">
            <Text style={styles.objTitle} testID="mission-title">{hud.missionTitle.toUpperCase()}</Text>
            <Text style={styles.objText} testID="mission-objective">
              {hud.objective}
              {dist !== null ? `  ·  ${dist}m` : ""}
            </Text>
            <Text style={styles.zone} testID="zone-name">{hud.zone}</Text>
          </View>

          <View style={[styles.joystick, { left: insets.left + 6, bottom: insets.bottom + 4 }]}>
            <Joystick game={gameRef} />
          </View>

          <View style={[styles.actions, { right: insets.right }]} pointerEvents="box-none">
            <ActionButtons
              game={gameRef}
              hud={hud}
              onOpenWheel={() => setModal("wheel")}
              onOpenJournal={() => setModal("journal")}
              onToggle={() => setTick((t) => t + 1)}
            />
          </View>
        </>
      ) : null}

      {hud && !modal && !dialogue ? (
        <View style={styles.vitals} pointerEvents="none" testID="player-vitals">
          <Text style={styles.vitalsText}>HP {Math.round(hud.health)}  ·  ARM {Math.round(hud.armor)}  ·  STA {Math.round(hud.stamina)}</Text>
          {hud.interaction ? <Text style={styles.interactionText}>{hud.interaction}</Text> : null}
        </View>
      ) : null}
      {hud?.driving && !modal && !dialogue ? (
        <View style={styles.speedo} pointerEvents="none" testID="speedometer">
          <Text style={styles.speedNum}>{hud.kmh}</Text>
          <Text style={styles.speedUnit}>KM/H</Text>
        </View>
      ) : null}
      {toast ? (
        <Animated.View key={toast.key} entering={FadeIn} exiting={FadeOut} style={styles.toast} pointerEvents="none" testID="game-toast">
          <MaterialDesignIcons name="pistol" size={16} color={colors.brandSecondary} />
          <Text style={styles.toastText}>{toast.text}</Text>
        </Animated.View>
      ) : null}

      {passed ? <PassedBanner title={passed.title} reward={passed.reward} /> : null}

      {dialogue ? <DialogueBox key={dialogue.key} lines={dialogue.lines} title={dialogue.title} onDone={finishDialogue} /> : null}

      {modal === "wheel" && g ? (
        <WeaponWheel
          current={g.weaponIdx}
          ammo={g.ammo}
          owned={[...g.owned]}
          onSelect={(i) => {
            g.setWeapon(i);
            setModal(null);
          }}
          onClose={() => setModal(null)}
        />
      ) : null}
      {modal === "pause" ? (
        <PauseMenu
          onResume={() => setModal(null)}
          soundOn={soundOn}
          onToggleSound={() => setSoundOn(sound.toggle())}
          onRestartMission={() => {
            if (g) g.pos.set(PLACES.spawn.x, heightAt(PLACES.spawn.x, PLACES.spawn.z), PLACES.spawn.z);
            setModal(null);
          }}
          onQuit={async () => {
            await save();
            router.replace("/");
          }}
        />
      ) : null}
      {modal === "map" && hud ? <FullMap hud={hud} buildings={g?.world.mapBuildings ?? []} onClose={() => setModal(null)} /> : null}
      {modal === "journal" ? <Journal hud={hud} missionIdx={g?.missionIdx ?? 0} onClose={() => setModal(null)} /> : null}

      {wasted ? (
        <WastedOverlay
          onRespawn={() => {
            gameRef.current?.respawn();
            setWasted(false);
          }}
        />
      ) : null}

      {!loaded ? (
        <View style={styles.loading} testID="game-loading">
          <ActivityIndicator color={colors.brandPrimary} size="large" />
          <Text style={styles.loadingText}>Building the Aurora Universe...</Text>
        </View>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.surface },
  gl: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0 },
  crosshairWrap: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, alignItems: "center", justifyContent: "center" },
  crossH: { position: "absolute", width: 22, height: 2, backgroundColor: "rgba(255,255,255,0.9)" },
  crossV: { position: "absolute", width: 2, height: 22, backgroundColor: "rgba(255,255,255,0.9)" },
  crossDot: { width: 4, height: 4, borderRadius: 2, backgroundColor: c.error },
  hurt: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, borderWidth: 40, borderColor: "rgba(229,56,59,0.35)" },
  topLeft: { position: "absolute", flexDirection: "row", gap: 8 },
  sideCol: { gap: 8 },
  smallBtn: { width: 44, height: 44, borderRadius: 12, backgroundColor: c.hud, borderWidth: 1, borderColor: c.border, alignItems: "center", justifyContent: "center" },
  stars: { flexDirection: "row", gap: 1, marginBottom: 2 },
  moneyBox: { alignItems: "center", marginTop: 4 },
  money: { color: c.onHud, fontSize: 18, fontWeight: "900", textShadowColor: "#000", textShadowRadius: 4 },
  gainPill: { backgroundColor: c.success, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 1, marginTop: 2 },
  gainText: { color: c.onSuccess, fontWeight: "900", fontSize: 12 },
  objective: { position: "absolute", left: "30%", right: "30%", alignItems: "center", backgroundColor: c.hud, borderRadius: 12, paddingVertical: 6, paddingHorizontal: 12 },
  objTitle: { color: c.warning, fontSize: 11, fontWeight: "900", letterSpacing: 2 },
  objText: { color: c.onHud, fontSize: 13, fontWeight: "700", textAlign: "center" },
  zone: { color: c.muted, fontSize: 10, fontWeight: "700", marginTop: 1 },
  joystick: { position: "absolute" },
  actions: { position: "absolute", bottom: 0, top: 0, width: 320 },
  vitals: { position: "absolute", bottom: 16, left: "38%", alignItems: "center", backgroundColor: c.hud, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 5, borderWidth: 1, borderColor: c.border },
  vitalsText: { color: c.onHud, fontSize: 11, fontWeight: "900" },
  interactionText: { color: c.warning, fontSize: 10, fontWeight: "900", marginTop: 2 },
  speedo: { position: "absolute", bottom: 48, left: 0, right: 0, alignItems: "center" },
  speedNum: { color: c.onHud, fontSize: 34, fontWeight: "900", textShadowColor: "#000", textShadowRadius: 6 },
  speedUnit: { color: c.warning, fontSize: 11, fontWeight: "900", letterSpacing: 2 },
  toast: { position: "absolute", top: 86, alignSelf: "center", flexDirection: "row", gap: 6, alignItems: "center", backgroundColor: c.hudStrong, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 6, borderWidth: 1, borderColor: c.brandSecondary },
  toastText: { color: c.onHud, fontWeight: "800", fontSize: 13 },
  loading: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: c.surface, alignItems: "center", justifyContent: "center", gap: 12 },
  loadingText: { color: c.onSurface, fontWeight: "800", letterSpacing: 1 },
}));
