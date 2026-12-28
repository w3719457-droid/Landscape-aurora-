import MaterialDesignIcons from "@react-native-vector-icons/material-design-icons";
import { memo } from "react";
import { Pressable, Text, View } from "react-native";

import type { HudSnapshot } from "@/src/game/engine";
import { CITIES, cityHalf, DESERTS, Ellipse, FORESTS, HALF, HIGHWAYS, LAKES, LAND, NORTH, PITCH, Pt, RING, RIVERS, THUNDER, WORLD_SIZE } from "@/src/game/layout";
import type { MapBuilding } from "@/src/game/world";
import { makeStyles, useTheme } from "@/src/theme";

const P = (v: number, s: number) => (v + HALF) * s;

function Oval({ e, s, color, k = 1 }: { e: Ellipse; s: number; color: string; k?: number }) {
  const rx = e.rx * k * s;
  const rz = e.rz * k * s;
  return (
    <View
      style={{
        position: "absolute",
        left: P(e.x, s) - rx,
        top: P(e.z, s) - rx,
        width: rx * 2,
        height: rx * 2,
        borderRadius: rx,
        backgroundColor: color,
        transform: [{ scaleY: rz / rx }],
      }}
    />
  );
}

function Line({ pts, s, color, w }: { pts: Pt[]; s: number; color: string; w: number }) {
  return (
    <>
      {pts.slice(0, -1).map((a, i) => {
        const b = pts[i + 1];
        const len = Math.hypot(b[0] - a[0], b[1] - a[1]) * s;
        const mx = P((a[0] + b[0]) / 2, s);
        const mz = P((a[1] + b[1]) / 2, s);
        const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
        return (
          <View
            key={i}
            style={{ position: "absolute", left: mx - len / 2, top: mz - w / 2, width: len + w, height: w, borderRadius: w / 2, backgroundColor: color, transform: [{ rotate: `${ang}rad` }] }}
          />
        );
      })}
    </>
  );
}

export const MapLayer = memo(function MapLayer({ s, buildings }: { s: number; buildings: MapBuilding[] }) {
  const { colors } = useTheme();
  const roadW = Math.max(1.2, 12 * s);
  return (
    <View style={{ width: WORLD_SIZE * s, height: WORLD_SIZE * s }} pointerEvents="none">
      {LAND.map((e, i) => (
        <Oval key={`l${i}`} e={e} s={s} color={colors.mapLand} k={0.97} />
      ))}
      {FORESTS.map((e, i) => (
        <Oval key={`f${i}`} e={e} s={s} color={colors.mapForest} k={0.95} />
      ))}
      {DESERTS.map((e, i) => (
        <Oval key={`d${i}`} e={e} s={s} color={e.color} k={0.95} />
      ))}
      <Oval e={NORTH} s={s} color={colors.mapMountain} k={0.75} />
      <Oval e={THUNDER} s={s} color={colors.mapMountain} k={0.7} />
      <Oval e={{ x: -45, z: -560, rx: 260, rz: 90 }} s={s} color="#eef2f5" />
      <View
        style={{
          position: "absolute",
          left: P(RING.x - RING.r, s),
          top: P(RING.z - RING.r, s),
          width: RING.r * 2 * s,
          height: RING.r * 2 * s,
          borderRadius: RING.r * s,
          borderWidth: Math.max(1.5, RING.hw * 2 * s),
          borderColor: colors.mapWater,
        }}
      />
      {RIVERS.map((r, i) => (
        <Line key={`r${i}`} pts={r} s={s} color={colors.mapWater} w={Math.max(1.5, 18 * s)} />
      ))}
      {LAKES.map((l) => (
        <Oval key={l.name} e={{ x: l.x, z: l.z, rx: l.r, rz: l.r }} s={s} color={l.high ? "#7fd0e8" : colors.mapWater} />
      ))}
      {HIGHWAYS.map((h, i) => (
        <Line key={`h${i}`} pts={h} s={s} color="#e9d27a" w={roadW} />
      ))}
      {CITIES.map((c) => {
        const half = cityHalf(c);
        const len = (half * 2 + 12) * s;
        return (
          <View key={c.id} style={{ position: "absolute", left: P(c.x - half - 6, s), top: P(c.z - half - 6, s), width: len, height: len }}>
            <View style={{ position: "absolute", left: 0, top: 0, width: len, height: len, backgroundColor: colors.mapCity, borderRadius: 2 }} />
            {Array.from({ length: c.n + 1 }).map((_, k) => (
              <View key={`x${k}`} style={{ position: "absolute", left: 0, top: k * PITCH * s, width: len, height: roadW, backgroundColor: colors.mapRoad }} />
            ))}
            {Array.from({ length: c.n + 1 }).map((_, k) => (
              <View key={`z${k}`} style={{ position: "absolute", top: 0, left: k * PITCH * s, height: len, width: roadW, backgroundColor: colors.mapRoad }} />
            ))}
            <View style={{ position: "absolute", left: 0, top: 0, width: len, height: len, borderWidth: 1.5, borderColor: c.color, borderRadius: 2 }} />
          </View>
        );
      })}
      {buildings.map((b, i) => (
        <View key={i} style={{ position: "absolute", left: P(b.minX, s), top: P(b.minZ, s), width: (b.maxX - b.minX) * s, height: (b.maxZ - b.minZ) * s, backgroundColor: b.color }} />
      ))}
    </View>
  );
});

export function Blips({ hud, s, size }: { hud: HudSnapshot; s: number; size: number }) {
  const { colors } = useTheme();
  const dot = (x: number, z: number, c: string, d: number, key: string) => (
    <View key={key} style={{ position: "absolute", left: P(x, s) - d / 2, top: P(z, s) - d / 2, width: d, height: d, borderRadius: d / 2, backgroundColor: c, borderWidth: 1, borderColor: "#000" }} />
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
  const s = hud.driving ? 0.32 : 0.55;
  const left = D / 2 - P(hud.px, s);
  const top = D / 2 - P(hud.pz, s);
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
