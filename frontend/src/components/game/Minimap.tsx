import MaterialDesignIcons from "@react-native-vector-icons/material-design-icons";
import { memo } from "react";
import { Pressable, Text, View, Image } from "react-native";

import type { HudSnapshot } from "@/src/game/engine";
import { ORIGIN, WORLD_D, WORLD_W } from "@/src/game/bigIsland";
import type { MapBuilding } from "@/src/game/bigIsland";
import { makeStyles, useTheme } from "@/src/theme";

export const PX = (x: number, s: number) => (x + ORIGIN.x) * s;
export const PZ = (z: number, s: number) => (z + ORIGIN.z) * s;

export const MapLayer = memo(function MapLayer({ s }: { s: number; buildings?: MapBuilding[] }) {
  return (
    <View style={{ width: WORLD_W * s, height: WORLD_D * s }} pointerEvents="none">
      <Image source={require("../../../assets/map/island.jpg")} style={{ width: WORLD_W * s, height: WORLD_D * s }} resizeMode="stretch" resizeMethod="scale" />
    </View>
  );
});

export function Blips({ hud, s, size }: { hud: HudSnapshot; s: number; size: number }) {
  const { colors } = useTheme();
  const dot = (x: number, z: number, c: string, d: number, key: string) => (
    <View key={key} style={{ position: "absolute", left: PX(x, s) - d / 2, top: PZ(z, s) - d / 2, width: d, height: d, borderRadius: d / 2, backgroundColor: c, borderWidth: 1, borderColor: "#000" }} />
  );
  return (
    <>
      {hud.pickups.map((p, i) => dot(p.x, p.z, colors.success, size, `p${i}`))}
      {hud.enemies.map((p, i) => dot(p.x, p.z, colors.error, size, `e${i}`))}
      {hud.police.map((p, i) => dot(p.x, p.z, i % 2 ? "#2b6bff" : "#ff2b2b", size, `c${i}`))}
      {hud.marker ? dot(hud.marker.x, hud.marker.z, colors.warning, size * 1.8, "m") : null}
    </>
  );
}

export function Minimap({ hud, buildings, onPress }: { hud: HudSnapshot; buildings: MapBuilding[]; onPress: () => void }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const D = 118;
  const s = hud.driving ? 0.05 : 0.09;
  const left = D / 2 - PX(hud.px, s);
  const top = D / 2 - PZ(hud.pz, s);
  const nx = Math.sin(hud.camYaw) * (D / 2 - 9);
  const ny = -Math.cos(hud.camYaw) * (D / 2 - 9);
  const hp = Math.max(0, hud.health) / 100;
  return (
    <Pressable testID="minimap" onPress={onPress} style={styles.wrap}>
      <View style={[styles.circle, { width: D, height: D, borderRadius: D / 2 }]}>
        <View style={{ position: "absolute", width: D, height: D, transform: [{ rotate: `${hud.camYaw}rad` }] }}>
          <View style={{ position: "absolute", left, top }}>
            <MapLayer s={s} buildings={buildings} />
            <View style={{ position: "absolute", left: 0, top: 0 }}>
              <Blips hud={hud} s={s} size={7} />
            </View>
          </View>
        </View>
        <View style={styles.player}>
          <MaterialDesignIcons name="navigation" size={18} color={colors.warning} />
        </View>
      </View>
      <View style={[styles.north, { left: D / 2 + nx - 8, top: D / 2 + ny - 8 }]}>
        <Text style={styles.nText}>N</Text>
      </View>
      <View style={[styles.hpBar, { width: D }]} testID="health-bar">
        <View style={{ width: D * hp, height: "100%", backgroundColor: hp > 0.35 ? colors.success : colors.error, borderRadius: 3 }} />
      </View>
    </Pressable>
  );
}

const useStyles = makeStyles((c) => ({
  wrap: { alignItems: "center" },
  circle: { overflow: "hidden", backgroundColor: c.mapWater, borderWidth: 3, borderColor: c.error },
  player: { position: "absolute", left: 0, right: 0, top: 0, bottom: 0, alignItems: "center", justifyContent: "center" },
  north: { position: "absolute", width: 16, height: 16, borderRadius: 8, backgroundColor: c.hudStrong, alignItems: "center", justifyContent: "center" },
  nText: { color: c.onHud, fontSize: 9, fontWeight: "900" },
  hpBar: { height: 6, borderRadius: 3, backgroundColor: c.hudStrong, marginTop: 6, overflow: "hidden" },
}));
