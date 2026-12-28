import MaterialDesignIcons from "@react-native-vector-icons/material-design-icons";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import Animated, { FadeIn, FadeOut, ZoomIn } from "react-native-reanimated";

import type { Ammo, WeaponId } from "@/src/game/weapons";
import { WEAPONS } from "@/src/game/weapons";
import { useLandscape } from "@/src/components/Landscape";
import { makeStyles, useTheme } from "@/src/theme";

function angleFor(i: number) {
  return 90 + (i * 360) / WEAPONS.length;
}

type Props = { current: number; ammo: Ammo; owned: WeaponId[]; onSelect: (i: number) => void; onClose: () => void };

export function WeaponWheel({ current, ammo, owned, onSelect, onClose }: Props) {
  const styles = useStyles();
  const { colors } = useTheme();
  const { height } = useLandscape();
  const D = Math.min(height - 24, 340);
  const slot = D * 0.17;
  const [hover, setHover] = useState(current);
  const w = WEAPONS[hover];

  return (
    <Animated.View entering={FadeIn.duration(120)} exiting={FadeOut.duration(120)} style={styles.scrim} testID="weapon-wheel">
      <Pressable style={styles.fill} onPress={onClose} testID="weapon-wheel-close" />
      <Animated.View entering={ZoomIn.duration(160)} style={[styles.ring, { width: D, height: D, borderRadius: D / 2, borderWidth: slot * 0.95 }]}>
        <View style={styles.center}>
          <Text style={styles.name} testID="weapon-wheel-name">{w.name}</Text>
          <View style={styles.nav}>
            <Pressable testID="weapon-wheel-prev" hitSlop={10} onPress={() => setHover((hover + WEAPONS.length - 1) % WEAPONS.length)}>
              <MaterialDesignIcons name="chevron-left" size={26} color={colors.brandSecondary} />
            </Pressable>
            <Text style={styles.count}>{hover + 1} / {WEAPONS.length}</Text>
            <Pressable testID="weapon-wheel-next" hitSlop={10} onPress={() => setHover((hover + 1) % WEAPONS.length)}>
              <MaterialDesignIcons name="chevron-right" size={26} color={colors.brandSecondary} />
            </Pressable>
          </View>
          <Pressable testID="weapon-equip-button" style={[styles.equip, !owned.includes(w.id) && { opacity: 0.4 }]} disabled={!owned.includes(w.id)} onPress={() => onSelect(hover)}>
            <Text style={styles.equipText}>{owned.includes(w.id) ? "EQUIP" : "FIND IN WORLD"}</Text>
          </Pressable>
        </View>
      </Animated.View>
      {WEAPONS.map((wp, i) => {
        const a = (angleFor(i) * Math.PI) / 180;
        const r = D / 2 - slot * 0.48;
        const am = ammo[wp.id];
        const sel = i === current;
        return (
          <Pressable
            key={wp.id}
            testID={`weapon-slot-${wp.id}`}
            onPress={() => (owned.includes(wp.id) ? onSelect(i) : setHover(i))}
            onHoverIn={() => setHover(i)}
            style={[
              styles.slot,
              {
                width: slot,
                height: slot,
                borderRadius: slot / 2,
                transform: [{ translateX: Math.cos(a) * r }, { translateY: Math.sin(a) * r }],
                borderColor: sel ? colors.brandSecondary : "transparent",
                backgroundColor: sel ? "rgba(47,214,255,0.25)" : "rgba(255,255,255,0.08)",
              },
            ]}
          >
            <MaterialDesignIcons name={(owned.includes(wp.id) ? wp.icon : "lock-outline") as any} size={slot * 0.42} color={owned.includes(wp.id) ? colors.onHud : colors.muted} />
            <Text style={styles.slotAmmo}>
              {!owned.includes(wp.id) || wp.melee ? "" : wp.id === "grenade" ? `${am.clip + am.reserve}` : `${am.reserve}/${am.clip}`}
            </Text>
          </Pressable>
        );
      })}
    </Animated.View>
  );
}

const useStyles = makeStyles((c) => ({
  scrim: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: c.scrim, alignItems: "center", justifyContent: "center" },
  fill: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0 },
  ring: { borderColor: "rgba(120,128,140,0.55)", alignItems: "center", justifyContent: "center", position: "absolute" },
  center: { alignItems: "center", justifyContent: "center" },
  name: { color: c.onHud, fontSize: 16, fontWeight: "800", letterSpacing: 0.5 },
  nav: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 4, backgroundColor: c.hudStrong, borderRadius: 8, paddingHorizontal: 6 },
  count: { color: c.onHud, fontSize: 14, fontWeight: "700" },
  equip: { marginTop: 8, paddingHorizontal: 16, paddingVertical: 6, borderRadius: 14, backgroundColor: c.brandSecondary },
  equipText: { color: c.onBrandSecondary, fontWeight: "900", fontSize: 12, letterSpacing: 1 },
  slot: { position: "absolute", alignItems: "center", justifyContent: "center", borderWidth: 2 },
  slotAmmo: { color: c.onHud, fontSize: 10, fontWeight: "700", marginTop: 2 },
}));
